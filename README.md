# 🚀 Streaker

A space-themed streak tracker. Keep your habits in orbit — "no screens after 9pm",
"play piano", "run", whatever you're building.

Streaks sync across all your devices via **magic-link login** (no passwords), and
each person gets their own private streaks. The frontend is a single static page
hosted on **GitHub Pages**; accounts + data live in **Supabase**.

**Live site:** https://hannemit.github.io/streaker/

## Setup

Cloud sync needs a free Supabase project (one-time, ~5 min). See **[SETUP.md](SETUP.md)**
for the step-by-step walkthrough, then fill your keys into `config.js`.

## Run / develop locally

Modules don't work from a `file://` double-click, so serve it over HTTP:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Features

- **Magic-link accounts** — sign in with just an email; streaks sync to every
  device you log in on. Each user's data is private (enforced by Postgres Row
  Level Security).
- **Multiple streaks**, each with its own emoji "star" and orbit color.
- **Daily check-in** with a satisfying rocket-launch + confetti celebration.
- **Cosmic ranks** — streaks climb from Stardust → Ignition → Liftoff → Lunar →
  Interplanetary → Deep Space → … → Galactic Legend, with a live progress bar to
  the next rank.
- **Current & all-time-best streak** tracking, plus a GitHub-style **heatmap** of
  the last ~13 weeks.
- **Cadence options** — daily, or weekdays-only (weekends won't break the streak).
- **Overview dashboard** — active streaks, done-today, longest live streak,
  all-time best, total check-ins.
- **Import / export** your data as JSON.
- **Animated starfield** background with twinkling stars and shooting stars.
- Installable to your phone's home screen (PWA manifest).

## Architecture

| Piece | Tech |
|-------|------|
| Frontend | Static HTML/CSS/JS (ES modules), hosted on GitHub Pages |
| Auth | Supabase Auth — email magic link |
| Database | Supabase Postgres, table `streaks`, secured with Row Level Security |

The Supabase JS client is loaded from a CDN and talks to Supabase directly from
the browser — there's no server of our own to run. The `anon` key in `config.js`
is public by design; data safety comes from the RLS policies in `schema.sql`.
