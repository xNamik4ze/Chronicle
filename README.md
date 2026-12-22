# Chronicle

A personal, local-first desktop web app (runs on your own machine, no accounts, no cloud).
Start it with `npm start`, then open http://localhost:3001. Data lives in a single SQLite file, `data/superapp.db`.

## Getting started

```
git clone <repo-url>
cd <repo>
npm install
npm start
```

The repository ships `data/superapp.db`, an empty database with the full schema (migrations run automatically on start),
so a fresh clone works immediately and everything you enter is written straight into that file.

To keep your own entries out of commits, either run `git update-index --skip-worktree data/superapp.db`,
or point the app at a private file: create a `.env` containing `SUPERAPP_DB=data/personal.db` (both `.env` and
`data/backups/` are git-ignored).

## Tabs

- **Journal**: one diary entry per day in an old red-leather book. Mood emote plus a 1-10 score ring,
  "Melody of the Day" (songs with a searchable library of past picks), Tasks (yesterday's wishes to tick off)
  and Wishes (tomorrow's list), month calendar with the mood of each day.
- **Daily**: routines you log by time, with start/end dates and streaks; month heat-map calendar,
  weekly completion chart, Goals (on going / success / failed), Extra wins (meaningful things done outside routines),
  and productivity insights.
- **Shelf**: books (novel, light novel, manga) and films (movie, TV series, anime) on a star-chart wheel that fits one screen (no vertical scroll):
  nine slim brass arcs around an open book at the bottom centre. Outer ring: six shelves of 60° (Anime, Light novel & Manga, Novel, Movies & TV, Archive = finished in earlier years, and a spare "Unnamed shelf"). Inner ring: three shelves of 120° (Reading now, Want to read, Favorites = 5 stars). Turn the whole wheel by dragging the background, with the mouse wheel over empty space or with the round arrows beside the book; shelves sinking under the horizon fade out and hidden ones rise. Each arc shows a fixed window of spines (the collector's-edition CSS designs, standing radially) with one "+" slot at the end of the row; when a shelf is longer than its arc, slide it with the mouse wheel over it or with the slider under its engraved name.
  Pressing the open book (NOW OPEN) lifts a board over the middle of the wheel with the selected item's cover, title, creator, progress, stars and dates. Two glass cards in the top corners (hidden on small windows): library totals with a bar per finished shelf on the left, and the note of the selected item on the right, written in place (Enter saves). Searching (Mood, title or series) or selecting a spine lights related ones (same series or creator) and joins them with a constellation of dashed curves across the rings. Notes, status, progress, edit and remove also live in a slide-over drawer ("Open details"). Star rating, page/volume/episode progress, series linking.
- **Insights**: read-only dashboard over Journal, Daily and Shelf for the week, month or all time: mood vs hours on routines (chart plus a busy-vs-light-days comparison), emotion mix, mood by weekday, habits (streak, completion, best routines), most chosen songs, and what was finished on the shelf. Code in `src/features/insights/` (`stats.ts` holds the tested calculations).
- **Data**: JSON backup export/import, an automatic daily backup (SQLite copies in `data/backups/`, newest 14 kept, plus a "Back up now" button), and the motion-effects switch.
- **Stars**: a jar of paper stars, each holding one reason to keep going (up to 140 characters). Click a star to read it on the scroll, "Fold a star" to write a new one, "Draw at random" to read a random one. Stars are part of the JSON backup. The jar is drawn in 3D with three.js and cannon-es (`src/features/stars/jar3d/`, loaded on demand when the tab first opens); browsers without WebGL fall back to the flat 2D jar.

## Code map

- `src/core/`: shared pieces (API client, date helpers, backup format, sidebar, music player, motion).
- `src/features/journal|daily|shelf/`: one folder per tab (pages, components, schema, types, repository).
- `server/`: Hono API (`app.ts`), SQLite stores (`journalStore`, `dailyStore`, `shelfStore`), migrations (`db.ts`).
- Tests: `npm test` (Vitest). Checks: `npm run lint`, `npm run build`.

## Stack

React 19, TypeScript (strict), Vite, zod, Hono, Node `node:sqlite`. Needs Node 22.13+.
