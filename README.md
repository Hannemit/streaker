# 🚀 Streaker

A space-themed streak tracker. Keep your habits in orbit — "no screens after 9pm",
"play piano", "run", whatever you're building.

No accounts, no server, no build step. It's a single static page and all your data
lives in your browser's `localStorage`.

## Run it

Just open `index.html` in a browser:

```sh
xdg-open index.html      # Linux
```

Or serve it (nicer for phones on your network):

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Features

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
- **Import / export** your data as JSON to back up or move between devices.
- **Animated starfield** background with twinkling stars and shooting stars.
- Streaks survive midnight rollover automatically.

## Notes

Data is stored per-browser under the key `streaker.v1`. Clearing site data wipes it,
so use **☄️ Data → Export** to keep a backup. Two demo streaks are seeded on first
visit — edit or delete them freely.
