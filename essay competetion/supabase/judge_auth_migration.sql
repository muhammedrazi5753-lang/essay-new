-- ============================================================================
-- Judge Username + Password Auth (Admin-managed, bcrypt + session tokens)
-- ============================================================================

-- 1) Judge Accounts Table (no direct client reads/writes; RPC-only!)
create table if not exists public.judge_accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username = lower(trim(username)) and length(username) >= 3),
  display_name text not null,
  password_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.judge_accounts enable row level security;
revoke all on public.judge_accounts from public, anon, authenticated;

-- 2) Judge Sessions Table (no direct client access!)
create table if not exists public.judge_sessions (
  token text primary key,
  judge_id uuid not null references public.judge_accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists judge_sessions_judge_idx on public.judge_sessions (judge_id);
create index if not exists judge_sessions_expires_idx on public.judge_sessions (expires_at);

alter table public.judge_sessions enable row level security;
revoke all on public.judge_sessions from public, anon, authenticated;

-- 3) Update evaluations table to support username-based judges cleanly
alter table public.evaluations alter column judge_id drop not null;
alter table public.evaluations add column if not exists judge_account_id uuid references public.judge_accounts(id) on delete set null;

create unique index if not exists evaluations_essay_judge_acct_uidx
  on public.evaluations (essay_id, judge_account_id)
  where judge_account_id is not null;

-- 4) Helper: resolve active judge session token -> judge_accounts row id
create or replace function public._resolve_judge_session(p_token text)
returns uuid
language sql
stable
security definer
set search_path = public, extensions
as $$
  select s.judge_id
  from public.judge_sessions s
  join public.judge_accounts j on j.id = s.judge_id
  where s.token = p_token
    and s.expires_at > now()
    and j.is_active = true
  limit 1;
$$;

revoke all on function public._resolve_judge_session(text) from public, anon, authenticated;

-- 5) Judge Login RPC
create or replace function public.judge_login(p_username text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_judge public.judge_accounts%rowtype;
  v_token text;
begin
  select * into v_judge
  from public.judge_accounts
  where username = lower(trim(coalesce(p_username, '')))
    and is_active = true
  limit 1;

  if v_judge.id is null then
    return null;
  end if;

  if v_judge.password_hash <> extensions.crypt(coalesce(p_password, ''), v_judge.password_hash) then
    return null;
  end if;

  -- Clean up expired sessions
  delete from public.judge_sessions where expires_at <= now();

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.judge_sessions (token, judge_id, expires_at)
  values (v_token, v_judge.id, now() + interval '7 days');

  return jsonb_build_object(
    'token', v_token,
    'judge_id', v_judge.id,
    'username', v_judge.username,
    'display_name', v_judge.display_name
  );
end;
$$;

revoke all on function public.judge_login(text, text) from public;
grant execute on function public.judge_login(text, text) to anon, authenticated;

-- 6) Judge Verify RPC
create or replace function public.judge_verify(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'judge_id', j.id,
    'username', j.username,
    'display_name', j.display_name
  )
  from public.judge_sessions s
  join public.judge_accounts j on j.id = s.judge_id
  where s.token = p_token
    and s.expires_at > now()
    and j.is_active = true
  limit 1;
$$;

revoke all on function public.judge_verify(text) from public;
grant execute on function public.judge_verify(text) to anon, authenticated;

-- 7) Judge Logout RPC
create or replace function public.judge_logout(p_token text)
returns void
language sql
security definer
set search_path = public, extensions
as $$
  delete from public.judge_sessions where token = p_token;
$$;

revoke all on function public.judge_logout(text) from public;
grant execute on function public.judge_logout(text) to anon, authenticated;

-- 8) Judge Get Blind Essays + Own Evaluations RPC (ZERO student PII!)
create or replace function public.judge_get_essays(p_token text)
returns table (
  id uuid,
  ref_id text,
  essay_title text,
  mode text,
  word_count integer,
  essay_text text,
  file_path text,
  file_name text,
  submitted_at timestamptz,
  eval_clarity numeric,
  eval_originality numeric,
  eval_language numeric,
  eval_structure numeric,
  eval_total numeric,
  eval_status text,
  eval_notes text,
  eval_updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_judge_id uuid;
begin
  v_judge_id := public._resolve_judge_session(p_token);
  if v_judge_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  return query
  select
    e.id,
    e.ref_id,
    e.essay_title,
    e.mode,
    e.word_count,
    e.essay_text,
    e.file_path,
    e.file_name,
    e.submitted_at,
    ev.score_clarity,
    ev.score_originality,
    ev.score_language,
    ev.score_structure,
    ev.total_score,
    ev.status,
    ev.notes,
    ev.updated_at
  from public.essays e
  left join public.evaluations ev
    on ev.essay_id = e.id and ev.judge_account_id = v_judge_id
  order by e.submitted_at asc;
end;
$$;

revoke all on function public.judge_get_essays(text) from public;
grant execute on function public.judge_get_essays(text) to anon, authenticated;

-- 9) Judge Save Evaluation RPC
create or replace function public.judge_save_evaluation(
  p_token text,
  p_essay_id uuid,
  p_clarity numeric,
  p_originality numeric,
  p_language numeric,
  p_structure numeric,
  p_status text,
  p_notes text
)
returns numeric
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_judge public.judge_accounts%rowtype;
  v_judge_id uuid;
  v_total numeric;
begin
  v_judge_id := public._resolve_judge_session(p_token);
  if v_judge_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  select * into v_judge from public.judge_accounts where id = v_judge_id;

  insert into public.evaluations (
    essay_id, judge_account_id, judge_name,
    score_clarity, score_originality, score_language, score_structure,
    status, notes, updated_at
  )
  values (
    p_essay_id,
    v_judge.id,
    v_judge.display_name,
    least(30, greatest(0, coalesce(p_clarity, 0))),
    least(25, greatest(0, coalesce(p_originality, 0))),
    least(25, greatest(0, coalesce(p_language, 0))),
    least(20, greatest(0, coalesce(p_structure, 0))),
    case when p_status in ('reviewed', 'shortlisted', 'rejected') then p_status else 'reviewed' end,
    coalesce(p_notes, ''),
    now()
  )
  on conflict (essay_id, judge_account_id) where judge_account_id is not null
  do update set
    judge_name = excluded.judge_name,
    score_clarity = excluded.score_clarity,
    score_originality = excluded.score_originality,
    score_language = excluded.score_language,
    score_structure = excluded.score_structure,
    status = excluded.status,
    notes = excluded.notes,
    updated_at = now()
  returning total_score into v_total;

  return v_total;
end;
$$;

revoke all on function public.judge_save_evaluation(text, uuid, numeric, numeric, numeric, numeric, text, text) from public;
grant execute on function public.judge_save_evaluation(text, uuid, numeric, numeric, numeric, numeric, text, text) to anon, authenticated;

-- 10) Admin RPCs to Manage Judges (Admin role strictly required!)
create or replace function public.admin_list_judges()
returns table (
  id uuid,
  username text,
  display_name text,
  is_active boolean,
  eval_count bigint,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if not public.has_role('admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return query
  select
    j.id,
    j.username,
    j.display_name,
    j.is_active,
    count(ev.id) as eval_count,
    j.created_at,
    j.updated_at
  from public.judge_accounts j
  left join public.evaluations ev on ev.judge_account_id = j.id
  group by j.id
  order by j.created_at asc;
end;
$$;

revoke all on function public.admin_list_judges() from public, anon;
grant execute on function public.admin_list_judges() to authenticated;

create or replace function public.admin_create_judge(
  p_username text,
  p_display_name text,
  p_password text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user text;
  v_name text;
  v_id uuid;
begin
  if not public.has_role('admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  v_user := lower(trim(coalesce(p_username, '')));
  v_name := trim(coalesce(p_display_name, ''));

  if length(v_user) < 3 then
    raise exception 'യൂസർനെയിം കുറഞ്ഞത് 3 അക്ഷരങ്ങൾ വേണം';
  end if;
  if length(coalesce(p_password, '')) < 4 then
    raise exception 'പാസ്‌വേഡ് കുറഞ്ഞത് 4 അക്ഷരങ്ങൾ വേണം';
  end if;
  if v_name = '' then
    v_name := v_user;
  end if;

  insert into public.judge_accounts (username, display_name, password_hash)
  values (v_user, v_name, extensions.crypt(p_password, extensions.gen_salt('bf')))
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.admin_create_judge(text, text, text) from public, anon;
grant execute on function public.admin_create_judge(text, text, text) to authenticated;

create or replace function public.admin_update_judge(
  p_judge_id uuid,
  p_username text,
  p_display_name text,
  p_new_password text default null,
  p_is_active boolean default true
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user text;
  v_name text;
  v_pwd_changed boolean := false;
begin
  if not public.has_role('admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  v_user := lower(trim(coalesce(p_username, '')));
  v_name := trim(coalesce(p_display_name, ''));

  if length(v_user) < 3 then
    raise exception 'യൂസർനെയിം കുറഞ്ഞത് 3 അക്ഷരങ്ങൾ വേണം';
  end if;
  if v_name = '' then
    v_name := v_user;
  end if;

  if p_new_password is not null and trim(p_new_password) <> '' then
    if length(p_new_password) < 4 then
      raise exception 'പുതിയ പാസ്‌വേഡ് കുറഞ്ഞത് 4 അക്ഷരങ്ങൾ വേണം';
    end if;
    v_pwd_changed := true;
  end if;

  update public.judge_accounts
  set
    username = v_user,
    display_name = v_name,
    password_hash = case
      when v_pwd_changed then extensions.crypt(p_new_password, extensions.gen_salt('bf'))
      else password_hash
    end,
    is_active = coalesce(p_is_active, true),
    updated_at = now()
  where id = p_judge_id;

  -- Update display name on existing evaluations by this judge
  update public.evaluations
  set judge_name = v_name
  where judge_account_id = p_judge_id;

  -- Force logout active sessions if password changed or account deactivated
  if v_pwd_changed or coalesce(p_is_active, true) = false then
    delete from public.judge_sessions where judge_id = p_judge_id;
  end if;
end;
$$;

revoke all on function public.admin_update_judge(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.admin_update_judge(uuid, text, text, text, boolean) to authenticated;

create or replace function public.admin_delete_judge(p_judge_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.has_role('admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  delete from public.judge_sessions where judge_id = p_judge_id;
  delete from public.judge_accounts where id = p_judge_id;
end;
$$;

revoke all on function public.admin_delete_judge(uuid) from public, anon;
grant execute on function public.admin_delete_judge(uuid) to authenticated;

-- 11) Seed one initial judge account if none exist (Admin can change username/password anytime!)
insert into public.judge_accounts (username, display_name, password_hash)
select 'judge1', 'ജഡ്ജ് 1', extensions.crypt('judge2027', extensions.gen_salt('bf'))
where not exists (select 1 from public.judge_accounts);
