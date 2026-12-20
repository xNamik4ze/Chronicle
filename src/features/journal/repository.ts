import { apiFetch } from '../../core/api'
import type { DateKey } from '../../core/dateKey'
import { notifyDataChanged } from '../../core/query'
import type { JournalEntry, LibrarySong, SaveRequest, Song, Task } from './types'

function cleanSongs(songs: Song[]): Song[] {
  return songs
    .map((song) => ({ title: song.title.trim(), artist: song.artist.trim() }))
    .filter((song) => song.title.length > 0)
}

function cleanTasks(tasks: Task[]): Task[] {
  return tasks.map((task) => ({ text: task.text.trim(), status: task.status })).filter((task) => task.text.length > 0)
}

/**
 * All journal reads and writes from the UI go through here; this is the only place that knows
 * the data lives on the server. Components never call `fetch` directly.
 */
export const journalRepo = {
  /** `null` means that day has no entry. */
  get(date: DateKey): Promise<JournalEntry | null> {
    return apiFetch<JournalEntry | null>(`/api/journal/${date}`)
  },

  /** Entries in [from, to], inclusive, in date order. */
  listRange(from: DateKey, to: DateKey): Promise<JournalEntry[]> {
    return apiFetch<JournalEntry[]>(`/api/journal?from=${from}&to=${to}`)
  },

  /** Create or overwrite a day's entry. The server keeps `createdAt` if the day already exists. */
  async save(date: DateKey, draft: SaveRequest): Promise<JournalEntry> {
    const entry = await apiFetch<JournalEntry>(`/api/journal/${date}`, {
      method: 'PUT',
      body: JSON.stringify({
        text: draft.text,
        mood: draft.mood,
        songs: cleanSongs(draft.songs),
        tasks: cleanTasks(draft.tasks),
        checks: draft.checks,
      }),
    })
    notifyDataChanged()
    return entry
  },

  /** Previously chosen songs, most recently used first. */
  songLibrary(): Promise<LibrarySong[]> {
    return apiFetch<LibrarySong[]>('/api/songs')
  },

  /** Forget a song from suggestions. Old entries keep it. */
  async forgetSong(id: number): Promise<void> {
    await apiFetch<void>(`/api/songs/${id}`, { method: 'DELETE' })
    notifyDataChanged()
  },

  async remove(date: DateKey): Promise<void> {
    await apiFetch<void>(`/api/journal/${date}`, { method: 'DELETE' })
    notifyDataChanged()
  },
}
