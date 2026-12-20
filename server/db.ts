/** SQLite setup: versioned migrations, a transaction helper and the database opener. */
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

/**
 * Ordered schema migrations, each run exactly once. The count applied is stored in
 * `PRAGMA user_version`. Never edit an existing entry; append a new one to change the schema.
 */
export const MIGRATIONS: readonly string[] = [
  // 1: journal entries and songs. The 1-10 mood scale is hard-coded (not read from mood.ts)
  // because a migration must keep its meaning even if later code changes.
  `
  CREATE TABLE journal_entry (
    date        TEXT PRIMARY KEY CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    text        TEXT NOT NULL,
    mood_emoji  TEXT NOT NULL CHECK (length(mood_emoji) > 0),
    mood_score  INTEGER NOT NULL CHECK (mood_score BETWEEN 1 AND 10),
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  ) STRICT;

  CREATE TABLE journal_song (
    entry_date  TEXT NOT NULL REFERENCES journal_entry (date) ON DELETE CASCADE,
    position    INTEGER NOT NULL,
    title       TEXT NOT NULL CHECK (length(title) > 0),
    artist      TEXT NOT NULL,
    PRIMARY KEY (entry_date, position)
  ) STRICT;

  CREATE INDEX journal_entry_updated_at ON journal_entry (updated_at);
  `,
  // 2: tasks planned for tomorrow, written in a day's entry; status is marked the next day.
  `
  CREATE TABLE journal_task (
    entry_date  TEXT NOT NULL REFERENCES journal_entry (date) ON DELETE CASCADE,
    position    INTEGER NOT NULL,
    text        TEXT NOT NULL CHECK (length(text) > 0),
    status      TEXT NOT NULL CHECK (status IN ('open', 'done', 'missed')),
    PRIMARY KEY (entry_date, position)
  ) STRICT;
  `,
  // 3: Daily tab. Each routine has one time-log row per day (no row = not done).
  `
  CREATE TABLE routine (
    id          TEXT PRIMARY KEY CHECK (length(id) > 0),
    name        TEXT NOT NULL CHECK (length(name) > 0),
    position    INTEGER NOT NULL,
    created_on  TEXT NOT NULL CHECK (created_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
  ) STRICT;

  CREATE TABLE routine_log (
    routine_id  TEXT NOT NULL REFERENCES routine (id) ON DELETE CASCADE,
    date        TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    seconds     INTEGER NOT NULL CHECK (seconds BETWEEN 1 AND 86400),
    PRIMARY KEY (routine_id, date)
  ) STRICT;

  CREATE INDEX routine_log_date ON routine_log (date);
  `,
  // 4: routine end date (NULL = open-ended; created_on keeps its old name but is now the start date),
  // long-term goals, and per-day side quests.
  `
  ALTER TABLE routine ADD COLUMN end_on TEXT
    CHECK (end_on IS NULL OR end_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');

  CREATE TABLE goal (
    id        TEXT PRIMARY KEY CHECK (length(id) > 0),
    title     TEXT NOT NULL CHECK (length(title) > 0),
    status    TEXT NOT NULL CHECK (status IN ('ongoing', 'success', 'failed')),
    position  INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE side_quest (
    id        TEXT PRIMARY KEY CHECK (length(id) > 0),
    date      TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    text      TEXT NOT NULL CHECK (length(text) > 0),
    position  INTEGER NOT NULL
  ) STRICT;

  CREATE INDEX side_quest_date ON side_quest (date);
  `,
  // 5: goal close date (success/failed). A closed goal is shown only through that day.
  `
  ALTER TABLE goal ADD COLUMN closed_on TEXT
    CHECK (closed_on IS NULL OR closed_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
  `,
  // 6: Shelf tab. Books, films, anime as want / active / done. rating 0 means unrated.
  `
  CREATE TABLE shelf_item (
    id             TEXT PRIMARY KEY,
    position       INTEGER NOT NULL,
    kind           TEXT NOT NULL CHECK (kind IN ('book', 'film', 'anime')),
    title          TEXT NOT NULL CHECK (length(title) > 0),
    creator        TEXT NOT NULL,
    original_title TEXT NOT NULL,
    status         TEXT NOT NULL CHECK (status IN ('want', 'active', 'done')),
    rating         INTEGER NOT NULL CHECK (rating BETWEEN 0 AND 5),
    note           TEXT NOT NULL,
    current        INTEGER NOT NULL CHECK (current >= 0),
    total          INTEGER NOT NULL CHECK (total >= 0),
    paperback      INTEGER NOT NULL CHECK (paperback IN (0, 1)),
    started_on     TEXT CHECK (started_on IS NULL OR started_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    finished_on    TEXT CHECK (finished_on IS NULL OR finished_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
  ) STRICT;
  `,
  // 7: split films into movie and series; add a format (novel/manga, anime series/movie) and a series name to link related items.
  `
  CREATE TABLE shelf_item_next (
    id             TEXT PRIMARY KEY,
    position       INTEGER NOT NULL,
    kind           TEXT NOT NULL CHECK (kind IN ('book', 'movie', 'series', 'anime')),
    format         TEXT NOT NULL CHECK (format IN ('', 'novel', 'manga', 'tv', 'movie')),
    title          TEXT NOT NULL CHECK (length(title) > 0),
    creator        TEXT NOT NULL,
    original_title TEXT NOT NULL,
    series         TEXT NOT NULL,
    status         TEXT NOT NULL CHECK (status IN ('want', 'active', 'done')),
    rating         INTEGER NOT NULL CHECK (rating BETWEEN 0 AND 5),
    note           TEXT NOT NULL,
    current        INTEGER NOT NULL CHECK (current >= 0),
    total          INTEGER NOT NULL CHECK (total >= 0),
    paperback      INTEGER NOT NULL CHECK (paperback IN (0, 1)),
    started_on     TEXT CHECK (started_on IS NULL OR started_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    finished_on    TEXT CHECK (finished_on IS NULL OR finished_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
  ) STRICT;
  INSERT INTO shelf_item_next
    SELECT id, position, CASE kind WHEN 'film' THEN 'movie' ELSE kind END,
           CASE kind WHEN 'book' THEN 'novel' WHEN 'anime' THEN 'tv' ELSE '' END,
           title, creator, original_title, '', status, rating, note, current, total, paperback, started_on, finished_on
    FROM shelf_item;
  DROP TABLE shelf_item;
  ALTER TABLE shelf_item_next RENAME TO shelf_item;
  `,
  // 8: only two kinds remain, book and film. Book formats: novel / light novel / manga; film formats: movie / tv / anime / anime movie.
  `
  CREATE TABLE shelf_item_next (
    id             TEXT PRIMARY KEY,
    position       INTEGER NOT NULL,
    kind           TEXT NOT NULL CHECK (kind IN ('book', 'film')),
    format         TEXT NOT NULL CHECK (format IN ('novel', 'lightnovel', 'manga', 'movie', 'tv', 'anime', 'animemovie')),
    title          TEXT NOT NULL CHECK (length(title) > 0),
    creator        TEXT NOT NULL,
    original_title TEXT NOT NULL,
    series         TEXT NOT NULL,
    status         TEXT NOT NULL CHECK (status IN ('want', 'active', 'done')),
    rating         INTEGER NOT NULL CHECK (rating BETWEEN 0 AND 5),
    note           TEXT NOT NULL,
    current        INTEGER NOT NULL CHECK (current >= 0),
    total          INTEGER NOT NULL CHECK (total >= 0),
    paperback      INTEGER NOT NULL CHECK (paperback IN (0, 1)),
    started_on     TEXT CHECK (started_on IS NULL OR started_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    finished_on    TEXT CHECK (finished_on IS NULL OR finished_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
  ) STRICT;
  INSERT INTO shelf_item_next
    SELECT id, position,
           CASE kind WHEN 'book' THEN 'book' ELSE 'film' END,
           CASE
             WHEN kind = 'book' THEN CASE format WHEN 'manga' THEN 'manga' ELSE 'novel' END
             WHEN kind = 'movie' THEN 'movie'
             WHEN kind = 'series' THEN 'tv'
             WHEN format = 'movie' THEN 'animemovie'
             ELSE 'anime'
           END,
           title, creator, original_title, series, status, rating, note, current, total, paperback, started_on, finished_on
    FROM shelf_item;
  DROP TABLE shelf_item;
  ALTER TABLE shelf_item_next RENAME TO shelf_item;
  `,
  // 9: library of previously used songs (suggestions in the Melody field). `key` is "title\nartist", trimmed and ASCII-lowercased.
  // Seeded from songs already in the journal; later only new songs are added, and deleting from the library leaves entries untouched.
  `
  CREATE TABLE song_library (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    key           TEXT NOT NULL UNIQUE,
    title         TEXT NOT NULL CHECK (length(title) > 0),
    artist        TEXT NOT NULL,
    last_used_at  TEXT NOT NULL
  ) STRICT;

  INSERT OR IGNORE INTO song_library (key, title, artist, last_used_at)
  SELECT lower(trim(s.title)) || char(10) || lower(trim(s.artist)), trim(s.title), trim(s.artist), max(s.entry_date) || 'T00:00:00.000Z'
  FROM journal_song s
  GROUP BY lower(trim(s.title)) || char(10) || lower(trim(s.artist))
  ORDER BY max(s.entry_date);
  `,
  // 10: anime movies merge into anime (an anime can be a film or a series; episodes are optional).
  `
  CREATE TABLE shelf_item_next (
    id             TEXT PRIMARY KEY,
    position       INTEGER NOT NULL,
    kind           TEXT NOT NULL CHECK (kind IN ('book', 'film')),
    format         TEXT NOT NULL CHECK (format IN ('novel', 'lightnovel', 'manga', 'movie', 'tv', 'anime')),
    title          TEXT NOT NULL CHECK (length(title) > 0),
    creator        TEXT NOT NULL,
    original_title TEXT NOT NULL,
    series         TEXT NOT NULL,
    status         TEXT NOT NULL CHECK (status IN ('want', 'active', 'done')),
    rating         INTEGER NOT NULL CHECK (rating BETWEEN 0 AND 5),
    note           TEXT NOT NULL,
    current        INTEGER NOT NULL CHECK (current >= 0),
    total          INTEGER NOT NULL CHECK (total >= 0),
    paperback      INTEGER NOT NULL CHECK (paperback IN (0, 1)),
    started_on     TEXT CHECK (started_on IS NULL OR started_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    finished_on    TEXT CHECK (finished_on IS NULL OR finished_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
  ) STRICT;
  INSERT INTO shelf_item_next
    SELECT id, position, kind, CASE format WHEN 'animemovie' THEN 'anime' ELSE format END,
           title, creator, original_title, series, status, rating, note, current, total, paperback, started_on, finished_on
    FROM shelf_item;
  DROP TABLE shelf_item;
  ALTER TABLE shelf_item_next RENAME TO shelf_item;
  `,
  // 11: Stars tab: one reason to keep going per paper star. Look (paper, tilt, size) is stored so a star never changes.
  `
  CREATE TABLE star (
    id         TEXT PRIMARY KEY,
    text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 140),
    created_on TEXT NOT NULL CHECK (created_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    paper      INTEGER NOT NULL CHECK (paper BETWEEN 0 AND 4),
    tilt       INTEGER NOT NULL CHECK (tilt BETWEEN 0 AND 359),
    size       INTEGER NOT NULL CHECK (size BETWEEN 0 AND 100),
    opened     INTEGER NOT NULL DEFAULT 0 CHECK (opened >= 0)
  ) STRICT;
  `,
]

/** Runs `run` in a transaction: COMMIT on success, ROLLBACK and rethrow on error. */
export function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

/** Applies any pending migrations; refuses files from a newer app version. */
function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  const current = row.user_version

  if (current > MIGRATIONS.length) {
    throw new Error(
      `This data file was created by a newer version of the app (schema ${current}, this app supports up to ${MIGRATIONS.length}). ` +
        'Update the app before opening it.',
    )
  }

  for (let version = current; version < MIGRATIONS.length; version++) {
    transaction(db, () => {
      db.exec(MIGRATIONS[version])
      db.exec(`PRAGMA user_version = ${version + 1}`)
    })
  }
}

/** Opens (or creates) the SQLite file and migrates it to the latest schema. `':memory:'` is for tests. */
export function openDatabase(file: string): DatabaseSync {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA busy_timeout = 3000')
  migrate(db)
  return db
}
