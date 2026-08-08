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

## 3. Turn on email magic-link login

1. Left sidebar → **Authentication** → **Providers** → make sure **Email** is
   enabled (it is by default). No password provider needed — magic links use email.
2. Left sidebar → **Authentication** → **URL Configuration**:
   - **Site URL:** `https://hannemit.github.io/streaker/`
   - **Redirect URLs → Add URL:** `https://hannemit.github.io/streaker/**`
   - (Optional, for local testing) also add: `http://localhost:8000/**`
   - Save.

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
2. Enter your email → **Send magic link** → open the email → you're in.
3. Add a streak on your laptop, then sign in on your phone with the same email —
   your streaks are there. 🎉

Friends can do the same with their own email and get their own separate streaks.

---

## Notes & gotchas

- **Magic-link emails on the free tier are rate-limited** (a few per hour) and can
  land in **spam** — check there if it doesn't arrive. For heavier use you can plug
  in your own email provider (SMTP) in Supabase settings later.
- **You must open the app over http(s), not as a `file://` double-click** — browsers
  block JavaScript modules on `file://`. Use the live GitHub Pages URL, or for local
  testing run `python3 -m http.server 8000` and visit `http://localhost:8000`.
- **Migrating old local streaks:** the first time you sign in, if your account is
  empty and this browser has streaks saved from before sync, the app offers to
  upload them.
- **Free tier limits** are generous (plenty for personal use); a project that gets
  no traffic for a week may be paused and just needs a click to resume.
