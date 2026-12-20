/** Storage for the journal: daily entries with their songs and next-day tasks, plus the song suggestion library. */
import type { DatabaseSync } from 'node:sqlite'
import { addDays, isValidDateKey, type DateKey } from '../src/core/dateKey'
import { moodSchema } from '../src/features/journal/schema'
import type { ImportResult, JournalEntry, SaveRequest, Song, Task, TaskStatus } from '../src/features/journal/types'
import { transaction } from './db'

/** Raw `journal_entry` table row. */
interface EntryRow {
  date: string
  text: string
  mood_emoji: string
  mood_score: number
  created_at: string
  updated_at: string
}

/** Raw `journal_song` table row. */
interface SongRow {
  entry_date: string
  title: string
  artist: string
}

/** Raw `journal_task` table row. */
interface TaskRow {
  entry_date: string
  text: string
  status: TaskStatus
}

/** The submitted checklist does not match the tasks stored for the previous day (e.g. changed elsewhere). */
export class ChecklistMismatchError extends Error {
  constructor() {
    super('The checklist changed since it was loaded.')
    this.name = 'ChecklistMismatchError'
  }
}

const ENTRY_COLUMNS = 'date, text, mood_emoji, mood_score, created_at, updated_at'
const SONG_COLUMNS = 'entry_date, title, artist'

/** Trims songs and drops those without a title. */
function cleanSongs(songs: Song[]): Song[] {
  return songs
    .map((song) => ({ title: song.title.trim(), artist: song.artist.trim() }))
    .filter((song) => song.title.length > 0)
}

/** Trims tasks and drops empty ones. */
function cleanTasks(tasks: Task[]): Task[] {
  return tasks.map((task) => ({ text: task.text.trim(), status: task.status })).filter((task) => task.text.length > 0)
}

/** Groups task rows by entry date. */
function groupTasks(rows: TaskRow[]): Map<string, Task[]> {
  const byDate = new Map<string, Task[]>()
  for (const row of rows) {
    const list = byDate.get(row.entry_date) ?? []
    list.push({ text: row.text, status: row.status })
    byDate.set(row.entry_date, list)
  }
  return byDate
}

/** Groups song rows by entry date. */
function groupSongs(rows: SongRow[]): Map<string, Song[]> {
  const byDate = new Map<string, Song[]>()
  for (const row of rows) {
    const list = byDate.get(row.entry_date) ?? []
    list.push({ title: row.title, artist: row.artist })
    byDate.set(row.entry_date, list)
  }
  return byDate
}

/** Maps a DB row plus its songs and tasks to a JournalEntry. */
function toEntry(row: EntryRow, songs: Song[], tasks: Task[]): JournalEntry {
  return {
    date: row.date,
    text: row.text,
    mood: { emoji: row.mood_emoji, score: row.mood_score },
    songs,
    tasks,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/** A song in the suggestion library. */
export interface LibrarySong {
  id: number
  title: string
  artist: string
}

/** Dedup key for the song library. Lowercases ASCII only, to match SQLite's `lower()` in the migration. */
export function songKey(song: Song): string {
  const lower = (text: string) => text.trim().replace(/[A-Z]/g, (c) => c.toLowerCase())
  return `${lower(song.title)}\n${lower(song.artist)}`
}

/** Throws if the date key is not a valid date. */
function assertDate(date: DateKey): void {
  if (!isValidDateKey(date)) throw new Error(`Invalid date: ${date}`)
}

/** All journal table access lives here. Synchronous because `node:sqlite` is, and one local user needs no async. */
export function createJournalStore(db: DatabaseSync) {
  const selectEntry = db.prepare(`SELECT ${ENTRY_COLUMNS} FROM journal_entry WHERE date = ?`)
  const selectSongs = db.prepare(`SELECT ${SONG_COLUMNS} FROM journal_song WHERE entry_date = ? ORDER BY position`)
  const selectEntriesBetween = db.prepare(
    `SELECT ${ENTRY_COLUMNS} FROM journal_entry WHERE date BETWEEN ? AND ? ORDER BY date`,
  )
  const selectSongsBetween = db.prepare(
    `SELECT ${SONG_COLUMNS} FROM journal_song WHERE entry_date BETWEEN ? AND ? ORDER BY entry_date, position`,
  )
  const selectTasks = db.prepare('SELECT entry_date, text, status FROM journal_task WHERE entry_date = ? ORDER BY position')
  const selectTasksBetween = db.prepare(
    'SELECT entry_date, text, status FROM journal_task WHERE entry_date BETWEEN ? AND ? ORDER BY entry_date, position',
  )
  const selectAllTasks = db.prepare('SELECT entry_date, text, status FROM journal_task ORDER BY entry_date, position')
  const insertTask = db.prepare('INSERT INTO journal_task (entry_date, position, text, status) VALUES (?, ?, ?, ?)')
  const updateTaskStatus = db.prepare('UPDATE journal_task SET status = ? WHERE entry_date = ? AND position = ?')
  const selectAllEntries = db.prepare(`SELECT ${ENTRY_COLUMNS} FROM journal_entry ORDER BY date`)
  const selectAllSongs = db.prepare(`SELECT ${SONG_COLUMNS} FROM journal_song ORDER BY entry_date, position`)
  const countEntries = db.prepare('SELECT COUNT(*) AS n FROM journal_entry')
  const deleteEntry = db.prepare('DELETE FROM journal_entry WHERE date = ?')
  const insertEntry = db.prepare(
    `INSERT INTO journal_entry (${ENTRY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?)`,
  )
  const insertSong = db.prepare('INSERT INTO journal_song (entry_date, position, title, artist) VALUES (?, ?, ?, ?)')

  const upsertLibrary = db.prepare(
    `INSERT INTO song_library (key, title, artist, last_used_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET last_used_at = excluded.last_used_at`,
  )
  const selectLibrary = db.prepare('SELECT id, title, artist FROM song_library ORDER BY last_used_at DESC, id DESC')
  const deleteLibrary = db.prepare('DELETE FROM song_library WHERE id = ?')

  /** Adds songs to the library, or bumps them to the top if present. Call inside a transaction. */
  function remember(songs: Song[], usedAt: string): void {
    for (const song of songs) upsertLibrary.run(songKey(song), song.title, song.artist, usedAt)
  }

  /** Overwrites a whole day (entry, songs, tasks). Call inside a transaction. */
  function writeEntry(entry: JournalEntry): void {
    deleteEntry.run(entry.date) // old songs and tasks go too (ON DELETE CASCADE)
    insertEntry.run(entry.date, entry.text, entry.mood.emoji, entry.mood.score, entry.createdAt, entry.updatedAt)
    entry.songs.forEach((song, position) => insertSong.run(entry.date, position, song.title, song.artist))
    entry.tasks.forEach((task, position) => insertTask.run(entry.date, position, task.text, task.status))
  }

  /** Assembles entries from separately fetched entry, song and task rows. */
  function rowsToEntries(entryRows: EntryRow[], songRows: SongRow[], taskRows: TaskRow[]): JournalEntry[] {
    const songsByDate = groupSongs(songRows)
    const tasksByDate = groupTasks(taskRows)
    return entryRows.map((row) => toEntry(row, songsByDate.get(row.date) ?? [], tasksByDate.get(row.date) ?? []))
  }

  return {
    /** `null` means no entry for that day. */
    get(date: DateKey): JournalEntry | null {
      assertDate(date)
      const row = selectEntry.get(date) as unknown as EntryRow | undefined
      if (!row) return null
      return toEntry(
        row,
        groupSongs(selectSongs.all(date) as unknown as SongRow[]).get(date) ?? [],
        groupTasks(selectTasks.all(date) as unknown as TaskRow[]).get(date) ?? [],
      )
    },

    /** Entries in [from, to], inclusive, in date order. */
    listRange(from: DateKey, to: DateKey): JournalEntry[] {
      assertDate(from)
      assertDate(to)
      return rowsToEntries(
        selectEntriesBetween.all(from, to) as unknown as EntryRow[],
        selectSongsBetween.all(from, to) as unknown as SongRow[],
        selectTasksBetween.all(from, to) as unknown as TaskRow[],
      )
    },

    /** All entries in date order. */
    listAll(): JournalEntry[] {
      return rowsToEntries(
        selectAllEntries.all() as unknown as EntryRow[],
        selectAllSongs.all() as unknown as SongRow[],
        selectAllTasks.all() as unknown as TaskRow[],
      )
    },

    /** Number of entries. */
    count(): number {
      return (countEntries.get() as unknown as { n: number }).n
    },

    /** Creates or overwrites a day's entry, keeping `created_at` if it exists. */
    save(date: DateKey, draft: SaveRequest, now: Date = new Date()): JournalEntry {
      assertDate(date)
      const mood = moodSchema.parse(draft.mood)

      return transaction(db, () => {
        // Mark yesterday's tasks (today's checklist) first, so a mismatch aborts the whole save.
        if (draft.checks) {
          const previousDate = addDays(date, -1)
          const previous = selectTasks.all(previousDate) as unknown as TaskRow[]
          if (previous.length !== draft.checks.length) throw new ChecklistMismatchError()
          draft.checks.forEach((status, position) => updateTaskStatus.run(status, previousDate, position))
        }

        const existing = selectEntry.get(date) as unknown as EntryRow | undefined
        const timestamp = now.toISOString()
        const entry: JournalEntry = {
          date,
          text: draft.text,
          mood,
          songs: cleanSongs(draft.songs),
          tasks: cleanTasks(draft.tasks),
          createdAt: existing?.created_at ?? timestamp,
          updatedAt: timestamp,
        }
        // Only songs new to this day enter the library, so re-saving an old day does not resurrect deleted library songs.
        const before = new Set((selectSongs.all(date) as unknown as SongRow[]).map((row) => songKey({ title: row.title, artist: row.artist })))
        writeEntry(entry)
        remember(entry.songs.filter((song) => !before.has(songKey(song))), timestamp)
        return entry
      })
    },

    /** Previously used songs, most recent first. */
    listSongLibrary(): LibrarySong[] {
      return selectLibrary.all() as unknown as LibrarySong[]
    },

    /** Removes a song from the suggestion library; entries that use it are untouched. Returns `false` if absent. */
    forgetSong(id: number): boolean {
      return Number(deleteLibrary.run(id).changes) > 0
    },

    /** Deletes a day's entry. */
    remove(date: DateKey): void {
      assertDate(date)
      deleteEntry.run(date)
    },

    /**
     * Merges imported entries: new days are added, existing days keep the most recently edited version.
     * Never deletes existing entries. All-or-nothing.
     */
    importEntries(entries: JournalEntry[]): ImportResult {
      const result: ImportResult = { added: 0, updated: 0, skipped: 0 }
      transaction(db, () => {
        for (const incoming of entries) {
          const existing = selectEntry.get(incoming.date) as unknown as EntryRow | undefined
          if (!existing) {
            const entry = { ...incoming, songs: cleanSongs(incoming.songs), tasks: cleanTasks(incoming.tasks) }
            writeEntry(entry)
            remember(entry.songs, entry.updatedAt)
            result.added++
          } else if (Date.parse(incoming.updatedAt) > Date.parse(existing.updated_at)) {
            const entry = { ...incoming, songs: cleanSongs(incoming.songs), tasks: cleanTasks(incoming.tasks) }
            writeEntry(entry)
            remember(entry.songs, entry.updatedAt)
            result.updated++
          } else {
            result.skipped++
          }
        }
      })
      return result
    },
  }
}

/** Type of the object returned by `createJournalStore`. */
export type JournalStore = ReturnType<typeof createJournalStore>
