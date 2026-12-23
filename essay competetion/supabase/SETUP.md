# Supabase സജ്ജീകരണ ഗൈഡ് (മലയാളം)

നിങ്ങളുടെ പ്രബന്ധ രചന മത്സരത്തിന്റെ വെബ്സൈറ്റ് (`index.html`, `admin.html`, `judge.html`) പൂർണ്ണമായും ഓൺലൈനിൽ സുരക്ഷിതമായി പ്രവർത്തിപ്പിക്കാൻ താഴെ പറയുന്ന **5 ഘട്ടങ്ങൾ** ചെയ്യുക:

---

## ഘട്ടം 1: സൗജന്യ Supabase പ്രോജക്ട് തുടങ്ങുക
1. https://supabase.com തുറന്ന് ലോഗിൻ ചെയ്യുക.
2. **"New Project"** അമർത്തി ഒരു പേര് (ഉദാ: `ssf-essay-2027`), ശക്തമായ Database Password, Region (`Mumbai / ap-south-1` — കേരളത്തിന് വേഗം കൂടും!) എന്നിവ തിരഞ്ഞെടുത്ത് ക്രിയേറ്റ് ചെയ്യുക.

---

## ഘട്ടം 2: ഡാറ്റാബേസും ഫയൽ സ്റ്റോറേജും (500 KB) സജ്ജീകരിക്കുക
1. Supabase Dashboard-ൽ ഇടതുവശത്തെ **SQL Editor** തുറക്കുക.
2. ഈ പ്രോജക്റ്റിലെ [`schema.sql`](./schema.sql) ഫയലിന്റെ ഉള്ളടക്കം മുഴുവൻ കോപ്പി ചെയ്ത് പേസ്റ്റ് ചെയ്ത് **Run** അമർത്തുക.
3. ഇത് താഴെ പറയുന്നവ തനിയെ നിർമ്മിക്കും:
   - `essays` ടേബിൾ (വിദ്യാർത്ഥികൾക്ക് **INSERT മാത്രം** — മറ്റുള്ളവരുടെ പ്രബന്ധം കാണാൻ കഴിയില്ല)
   - `evaluations` ടേബിൾ (ഒന്നിലധികം ജഡ്ജിമാരുടെ മാർക്കുകൾ)
   - `get_blind_essays()` സുരക്ഷിത ഫങ്ക്ഷൻ (ജഡ്ജിമാർക്ക് പേരും സ്ഥാപനവും **ഡാറ്റാബേസ് ലെവലിൽ** തന്നെ മറച്ചുവെക്കും!)
   - `essay-files` Private Storage Bucket (**പരമാവധി 500 KB**, PDF/DOC/DOCX/TXT മാത്രം)

---

## ഘട്ടം 3: Admin & Judge അക്കൗണ്ടുകൾ ഉണ്ടാക്കുക
1. Supabase → **Authentication** → **Users** → **Add User** → **Create new user** തുറക്കുക.
2. ഒരു **Admin ഇമെയിൽ & പാസ്‌വേഡ്** ഉണ്ടാക്കുക (ഉദാ: `admin@markaz.com`). *(Auto Confirm User ✓ ചെയ്യുക)*
3. അതുപോലെ ഓരോ **വിധികർത്താവിനും** (Judge) വെവ്വേറെ ഇമെയിൽ & പാസ്‌വേഡ് ഉണ്ടാക്കുക (ഉദാ: `judge1@markaz.com`, `judge2@markaz.com`).
4. തുടർന്ന് **SQL Editor**-ൽ ഈ SQL Run ചെയ്യുക (ഇമെയിലുകൾ നിങ്ങളുടേതായി മാറ്റുക):

```sql
-- Admin റോൾ നൽകാൻ
insert into public.user_roles (user_id, role, display_name)
select id, 'admin', 'Admin'
from auth.users where email = 'admin@markaz.com'
on conflict (user_id) do update set role = 'admin';

-- Judge 1 റോൾ നൽകാൻ
insert into public.user_roles (user_id, role, display_name)
select id, 'judge', 'ജഡ്ജ് 1'
from auth.users where email = 'judge1@markaz.com'
on conflict (user_id) do update set role = 'judge';

-- Judge 2 റോൾ നൽകാൻ (ആവശ്യമുണ്ടെങ്കിൽ)
insert into public.user_roles (user_id, role, display_name)
select id, 'judge', 'ജഡ്ജ് 2'
from auth.users where email = 'judge2@markaz.com'
on conflict (user_id) do update set role = 'judge';
```

---

## ഘട്ടം 4: `config.js`-ൽ API Key ചേർക്കുക
1. Supabase Dashboard → **Project Settings** → **API** തുറക്കുക.
2. **Project URL** (`https://xxxx.supabase.co`), **anon public key** (`eyJ...`) എന്നിവ കോപ്പി ചെയ്യുക.
3. [`config.js`](../config.js)-ൽ ഇവ പേസ്റ്റ് ചെയ്യുക:

```js
supabaseUrl: "https://xxxx.supabase.co",
supabaseAnonKey: "eyJ...",
```

> **സുരക്ഷ:** `service_role` കീ **ഒരിക്കലും** `config.js`-ലോ വെബ്സൈറ്റിലോ ഇടരുത്! **`anon public` കീ** മാത്രമേ നൽകാവൂ.

---

## ഘട്ടം 5: വെബ്സൈറ്റ് ഹോസ്റ്റ് ചെയ്യുക (സൗജന്യം)
ഈ ഫോൾഡർ മുഴുവൻ **Netlify Drop** (`app.netlify.com/drop`), **Vercel**, അല്ലെങ്കിൽ **GitHub Pages**-ൽ അപ്‌ലോഡ് ചെയ്താൽ മതി — `index.html`, `admin.html`, `judge.html` മൂന്നും ഉടൻ ലൈവ് ആകും!
