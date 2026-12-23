-- ============================================================================
-- SSF Da'wa Sector • Markaz Malik Deenar Parappalli
-- പ്രബന്ധ രചന മത്സരം ("ഉലമ ആക്ടിവിസം") — Hardened Supabase Schema
-- ============================================================================

create extension if not exists pgcrypto;

-- 1) User Roles Table (admin / judge)
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'judge')),
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;

-- Helper: check if current authenticated user has a specific role
create or replace function public.has_role(target_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = target_role
  );
$$;

-- Helper: get current user's role
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.user_roles where user_id = (select auth.uid()) limit 1;
$$;

revoke all on function public.has_role(text) from public, anon;
grant execute on function public.has_role(text) to authenticated;

revoke all on function public.get_my_role() from public, anon;
grant execute on function public.get_my_role() to authenticated;

grant select on public.user_roles to authenticated;

drop policy if exists "Users can read own role" on public.user_roles;
create policy "Users can read own role"
  on public.user_roles for select
  to authenticated
  using (user_id = (select auth.uid()) or public.has_role('admin'));

-- 2) Essays Table (Student Submissions)
create table if not exists public.essays (
  id uuid primary key default gen_random_uuid(),
  ref_id text not null unique,
  full_name text not null,
  class_or_year text not null,
  phone text not null,
  email text not null,
  institution text not null,
  district text not null,
  topic text not null default 'ഉലമ ആക്ടിവിസം',
  language text not null default 'മലയാളം',
  essay_title text not null,
  mode text not null check (mode in ('write', 'upload')),
  word_count integer,
  essay_text text,
  file_path text,
  file_name text,
  file_size integer,
  status text not null default 'pending' check (status in ('pending', 'reviewed', 'shortlisted', 'rejected')),
  submitted_at timestamptz not null default now(),
  constraint essay_content_present check (
    (mode = 'write' and essay_text is not null and length(trim(essay_text)) > 0 and coalesce(word_count, 0) <= 1000)
    or
    (mode = 'upload' and file_path is not null and coalesce(file_size, 0) <= 512000)
  )
);

create index if not exists essays_submitted_at_idx on public.essays (submitted_at desc);
create index if not exists essays_status_idx on public.essays (status);

alter table public.essays enable row level security;

grant insert on public.essays to anon, authenticated;
grant select, update, delete on public.essays to authenticated;

drop policy if exists "Public can submit essays" on public.essays;
create policy "Public can submit essays"
  on public.essays for insert
  to anon, authenticated
  with check (status = 'pending');

drop policy if exists "Admins can read all essays" on public.essays;
create policy "Admins can read all essays"
  on public.essays for select
  to authenticated
  using (public.has_role('admin'));

drop policy if exists "Admins can update essays" on public.essays;
create policy "Admins can update essays"
  on public.essays for update
  to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));

drop policy if exists "Admins can delete essays" on public.essays;
create policy "Admins can delete essays"
  on public.essays for delete
  to authenticated
  using (public.has_role('admin'));

-- 3) STRICTLY BLIND RPC for Judges (NEVER exposes name, phone, email, institution, or district!)
create or replace function public.get_blind_essays()
returns table (
  id uuid,
  ref_id text,
  essay_title text,
  mode text,
  word_count integer,
  essay_text text,
  file_path text,
  file_name text,
  submitted_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.id,
    e.ref_id,
    e.essay_title,
    e.mode,
    e.word_count,
    e.essay_text,
    e.file_path,
    e.file_name,
    e.submitted_at
  from public.essays e
  where (select auth.uid()) is not null
    and (public.has_role('judge') or public.has_role('admin'))
  order by e.submitted_at asc;
$$;

revoke all on function public.get_blind_essays() from public, anon;
grant execute on function public.get_blind_essays() to authenticated;

-- 4) Multi-Judge Evaluations Table
create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  essay_id uuid not null references public.essays(id) on delete cascade,
  judge_id uuid not null references auth.users(id) on delete cascade,
  judge_name text not null,
  score_clarity numeric(4,1) not null default 0 check (score_clarity >= 0 and score_clarity <= 30),
  score_originality numeric(4,1) not null default 0 check (score_originality >= 0 and score_originality <= 25),
  score_language numeric(4,1) not null default 0 check (score_language >= 0 and score_language <= 25),
  score_structure numeric(4,1) not null default 0 check (score_structure >= 0 and score_structure <= 20),
  total_score numeric(5,1) generated always as (score_clarity + score_originality + score_language + score_structure) stored,
  status text not null default 'reviewed' check (status in ('reviewed', 'shortlisted', 'rejected')),
  notes text default '',
  updated_at timestamptz not null default now(),
  unique (essay_id, judge_id)
);

create index if not exists evaluations_essay_idx on public.evaluations (essay_id);
create index if not exists evaluations_judge_idx on public.evaluations (judge_id);

alter table public.evaluations enable row level security;

grant select, insert, update, delete on public.evaluations to authenticated;

drop policy if exists "Judges select own evaluations" on public.evaluations;
create policy "Judges select own evaluations"
  on public.evaluations for select
  to authenticated
  using (
    (judge_id = (select auth.uid()) and (public.has_role('judge') or public.has_role('admin')))
    or public.has_role('admin')
  );

drop policy if exists "Judges insert own evaluations" on public.evaluations;
create policy "Judges insert own evaluations"
  on public.evaluations for insert
  to authenticated
  with check (
    judge_id = (select auth.uid())
    and (public.has_role('judge') or public.has_role('admin'))
  );

drop policy if exists "Judges update own evaluations" on public.evaluations;
create policy "Judges update own evaluations"
  on public.evaluations for update
  to authenticated
  using (
    judge_id = (select auth.uid())
    and (public.has_role('judge') or public.has_role('admin'))
  )
  with check (
    judge_id = (select auth.uid())
    and (public.has_role('judge') or public.has_role('admin'))
  );

drop policy if exists "Admins delete evaluations" on public.evaluations;
create policy "Admins delete evaluations"
  on public.evaluations for delete
  to authenticated
  using (public.has_role('admin'));

-- 5) Trigger: keep essays.status synced from evaluations
create or replace function public.sync_essay_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_essay uuid;
  new_status text;
  total_cnt integer;
  rej_cnt integer;
  sl_cnt integer;
begin
  target_essay := coalesce(new.essay_id, old.essay_id);

  select
    count(*),
    count(*) filter (where status = 'shortlisted'),
    count(*) filter (where status = 'rejected')
  into total_cnt, sl_cnt, rej_cnt
  from public.evaluations
  where essay_id = target_essay;

  if total_cnt = 0 then
    new_status := 'pending';
  elsif sl_cnt > 0 then
    new_status := 'shortlisted';
  elsif rej_cnt = total_cnt then
    new_status := 'rejected';
  else
    new_status := 'reviewed';
  end if;

  update public.essays set status = new_status where id = target_essay;
  return null;
end;
$$;

revoke all on function public.sync_essay_status() from public, anon, authenticated;

drop trigger if exists trg_sync_essay_status on public.evaluations;
create trigger trg_sync_essay_status
  after insert or update or delete on public.evaluations
  for each row execute function public.sync_essay_status();

-- 6) Private Storage Bucket for Essay Uploads (Max 500 KB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'essay-files',
  'essay-files',
  false,
  512000,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 512000,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can upload essay files" on storage.objects;
create policy "Public can upload essay files"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'essay-files'
    and (storage.foldername(name))[1] = 'submissions'
  );

drop policy if exists "Admins and judges read essay files" on storage.objects;
create policy "Admins and judges read essay files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'essay-files'
    and (public.has_role('admin') or public.has_role('judge'))
  );

drop policy if exists "Admins delete essay files" on storage.objects;
create policy "Admins delete essay files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'essay-files'
    and public.has_role('admin')
  );
