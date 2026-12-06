# Sign-in and saved timetables (Supabase)

The timetable works with no setup — it saves to the browser. Adding Supabase turns
on **Google sign-in**, **cloud saving across devices**, and **read-only share links**.

The site is a static export, so the anon key ships in `public/config.json`. That is
safe: it is a public identifier, and **Row Level Security** in `supabase/schema.sql`
is what actually protects the data. Never put the `service_role` key here.

## 1. Create the project

1. Go to https://supabase.com and create a free project.
2. In **Project Settings → API**, copy:
   - **Project URL** (looks like `https://xxxxxxxx.supabase.co`)
   - **anon public** key

## 2. Create the table and policies

Open **SQL Editor → New query**, paste the whole of `supabase/schema.sql`, and run it.
That creates the `timetables` table, locks each row to its owner with RLS, and adds
the token-scoped read function used by share links.

## 3. Turn on Google sign-in

1. In **Supabase → Authentication → Providers → Google**, enable it.
2. Create a Google OAuth client at https://console.cloud.google.com/apis/credentials:
   - **Application type:** Web application
   - **Authorized redirect URI:** `https://<your-project>.supabase.co/auth/v1/callback`
3. Paste the Google **Client ID** and **Client secret** into the Supabase Google provider.
4. In **Authentication → URL Configuration**, add your site to **Redirect URLs**:
   - `https://jackthegiantslayer96.github.io/timetable/`
   - `http://localhost:3000/timetable/` (for local testing)

## 4. Point the site at the project

Edit `public/config.json`:

```json
{
  "url": "https://<your-project>.supabase.co",
  "anonKey": "<your anon public key>"
}
```

Then commit and push. The same file is served as `/config.json` and read at runtime,
so no rebuild logic is needed.

## How the security works

- **Private by default.** Every row is owned by `auth.uid()`. RLS policies mean a
  signed-in user can only select/insert/update/delete their own row, even if they
  know someone else's id.
- **Share links.** Sharing stores a random 32-character token on your row. Visitors
  read through `get_shared_timetable(token)`, a `SECURITY DEFINER` function that
  returns only the sessions and a display name — never `user_id` or emails — and only
  for an exact token match. Turning sharing off nulls the token, revoking the link.
- **No table exposure.** There is deliberately no public `SELECT` policy on
  `timetables`, so the table cannot be enumerated with the anon key.

## Limits

- The public link shows **one timetable per user** (the model is one row per user).
- Share tokens are unguessable but not expiring; revoke by turning sharing off.
- Anyone with a share link can view it — treat it like a private URL.
