import type { DateKey } from '../../core/dateKey'

/** Re-export of the date key type (`YYYY-MM-DD`). */
export type { DateKey }

/** A song in the suggestion library (previously chosen songs). */
export interface LibrarySong {
  id: number
  title: string
  artist: string
}

/** A song in a day: title and artist, typed by hand. */
export interface Song {
  title: string
  artist: string
}

/**
 * Mood of the day. The icon (center circle) and score (colored ring) are independent.
 * The ring color is derived from the score, so it is not stored.
 */
export interface Mood {
  emoji: string
  score: number
}

/** `open`: unmarked. `done`: finished. `missed`: not done. */
export type TaskStatus = 'open' | 'done' | 'missed'

/**
 * A task meant to be done tomorrow, written in today's entry.
 * The next day it shows in the checklist and is marked done or missed.
 */
export interface Task {
  text: string
  status: TaskStatus
}

/** A saved journal entry for one day. */
export interface JournalEntry {
  /** Primary key: local-timezone date, 'YYYY-MM-DD'. */
  date: DateKey
  text: string
  mood: Mood
  songs: Song[]
  /** Tasks meant to be done the next day. */
  tasks: Task[]
  /** ISO 8601 (UTC). */
  createdAt: string
  updatedAt: string
}

/** User-entered part; the server fills in the remaining fields. */
export type JournalDraft = Pick<JournalEntry, 'text' | 'mood' | 'songs' | 'tasks'>

/**
 * Payload of one Save. `checks` is the new state of the tasks recorded on the PREVIOUS DAY
 * (in order), since today's checklist is the list of tasks written yesterday.
 */
export interface SaveRequest extends JournalDraft {
  checks?: TaskStatus[]
}

/** Result of a file import: days added, updated, and left unchanged. */
export interface ImportResult {
  added: number
  updated: number
  skipped: number
}

/** Result of importing a backup file: journal, plus routine and time from the Daily tab. */
export interface BackupImportResult extends ImportResult {
  shelfAdded: number
  starsAdded: number
  routinesAdded: number
  logsAdded: number
  goalsAdded: number
  questsAdded: number
}
