# 🛰️ Streaker sync setup (~5 minutes)

Streaker now stores streaks in the cloud (Supabase) so they sync across all your
devices, and anyone can sign up and get their own private streaks. This is a
one-time setup. You only need a free Supabase account.

Your live site: **https://hannemit.github.io/streaker/**

---

## 1. Create a Supabase project

1. Go to <https://supabase.com> → **Start your project** → sign in (GitHub login works).
2. **New project.** Pick any name (e.g. `streaker`), set a database password (you
   won't need it for this app — just save it somewhere), choose a region near you.
3. Wait ~1 minute for it to provision.

## 2. Create the database table

1. In the project, open **SQL Editor** (left sidebar) → **New query**.
2. Open the `schema.sql` file from this repo, copy **all** of it, paste it in, and
   click **Run**. You should see "Success".
   - This creates the `streaks` table and the security rules that keep each user's
     data private.

## 3. Turn on email + password login

1. Left sidebar → **Authentication** → **Providers** → **Email** → make sure it's
   enabled (it is by default).
2. **Important — turn OFF "Confirm email"** (same Email provider panel). This makes
   sign-up instant and sends **no emails at all**, so you never hit email rate
   limits. With it on, every new account has to click a confirmation email first.
3. Left sidebar → **Authentication** → **URL Configuration** → set
   **Site URL:** `https://hannemit.github.io/streaker/` and Save.
   (No redirect URLs needed for password login.)

## 4. Paste your keys into the app

1. Left sidebar → **Project Settings** (gear) → **API** (or **Data API**).
2. Copy these two values:
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - **Project API keys → `anon` `public`** (a long string)
3. Open `config.js` in this repo and replace the placeholders:
   ```js
   export const SUPABASE_URL = "https://abcdefgh.supabase.co";
   export const SUPABASE_ANON_KEY = "eyJhbGciOi...your-anon-key...";
   ```
   > The anon key is **meant** to be public and shipped in the browser — your data
   > is protected by the security rules from step 2, not by hiding this key. So it's
   > fine to commit it.
4. Commit and push `config.js` so the live site picks it up.

## 5. Done — try it

1. Open <https://hannemit.github.io/streaker/> (hard-refresh if it was open).
2. Enter your email + a password → **Create account** → you're in instantly.
3. Add a streak on your laptop, then **Log in** on your phone with the same email +
   password — your streaks are there. 🎉

Friends can do the same with their own email and get their own separate streaks.

---

## Notes & gotchas

- **With "Confirm email" off, no emails are sent**, so there are no rate limits to
  hit — sign-up and login are instant. (Password *resets* would still use email, but
  this app doesn't wire those up yet.)
- **Forgot a password?** Since there's no reset flow in the app, an admin can set a
  new one from the Supabase dashboard: **Authentication → Users → (the user) → …**,
  or just delete the user and have them create the account again.
- **You must open the app over http(s), not as a `file://` double-click** — browsers
  block JavaScript modules on `file://`. Use the live GitHub Pages URL, or for local
  testing run `python3 -m http.server 8000` and visit `http://localhost:8000`.
- **Migrating old local streaks:** the first time you sign in, if your account is
  empty and this browser has streaks saved from before sync, the app offers to
  upload them.
- **Free tier limits** are generous (plenty for personal use); a project that gets
  no traffic for a week may be paused and just needs a click to resume.
