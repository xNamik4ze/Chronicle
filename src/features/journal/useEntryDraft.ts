import { useState } from 'react'
import { errorMessage } from '../../core/api'
import { MAX_TASKS } from './schema'
import { DEFAULT_DRAFT } from './mood'
import { journalRepo } from './repository'
import { parseSong } from './song'
import type { DateKey, JournalDraft, JournalEntry, Mood, Song, TaskStatus } from './types'

function toDraft(entry: JournalEntry | null): JournalDraft {
  return entry ? { text: entry.text, mood: entry.mood, songs: entry.songs, tasks: entry.tasks } : DEFAULT_DRAFT
}

function signature(draft: JournalDraft): string {
  return JSON.stringify([
    draft.text,
    draft.mood.emoji,
    draft.mood.score,
    draft.songs.map((song) => [song.title, song.artist]),
    draft.tasks.map((task) => [task.text, task.status]),
  ])
}

interface DraftState {
  /** Day and load generation this draft belongs to. */
  key: string
  draft: JournalDraft
  /** Song line being typed, not yet added. */
  pending: string
  /** Tomorrow task being typed, not yet added. */
  pendingTask: string
  /** Marked state of the checklist (previous day's tasks). `null` means untouched. */
  checks: TaskStatus[] | null
}

interface UseEntryDraftOptions {
  date: DateKey
  /** Bumped when data is replaced externally (file import) so the draft is rebuilt from the new data. */
  resetKey: number
  /** `false` while this day's entry is still loading. */
  ready: boolean
  /** Saved entry for this day, `null` if none. Only meaningful when `ready`. */
  entry: JournalEntry | null
  /** Previous day's entry: its tasks are this day's checklist. */
  previous: JournalEntry | null
}

/**
 * Draft for the selected day, with save and delete actions.
 * On day change (or file import) the draft is rebuilt from saved data, never mixing in the previous day.
 */
export function useEntryDraft({ date, resetKey, ready, entry, previous }: UseEntryDraftOptions) {
  const key = `${date}:${resetKey}`
  const [state, setState] = useState<DraftState>({ key: '', draft: DEFAULT_DRAFT, pending: '', pendingTask: '', checks: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Rebuild during render when the day changes (React-recommended alternative to useEffect + setState).
  const current = ready && state.key !== key
  if (current) setState({ key, draft: toDraft(entry), pending: '', pendingTask: '', checks: null })

  const checklist = previous?.tasks ?? []
  const savedChecks = checklist.map((task) => task.status)
  // If the task count changed (edited elsewhere), drop old marks since they no longer match row by row.
  const checks = state.checks && state.checks.length === savedChecks.length ? state.checks : savedChecks
  const checksChanged = checks.some((status, index) => status !== savedChecks[index])

  const synced = ready && state.key === key
  const dirty =
    synced &&
    (signature(state.draft) !== signature(toDraft(entry)) ||
      state.pending.trim() !== '' ||
      state.pendingTask.trim() !== '' ||
      checksChanged)

  function update(change: (draft: JournalDraft) => JournalDraft) {
    setState((s) => (s.key === key ? { ...s, draft: change(s.draft) } : s))
  }

  function addPendingSong() {
    const song = parseSong(state.pending)
    if (!song) return
    setState((s) => (s.key === key ? { ...s, draft: { ...s.draft, songs: [...s.draft.songs, song] }, pending: '' } : s))
  }

  /** Add a song picked from the suggestions; skipped if already in the day. */
  function addSong(song: Song) {
    setState((s) => {
      if (s.key !== key) return s
      const same = s.draft.songs.some((x) => x.title === song.title && x.artist === song.artist)
      return { ...s, draft: same ? s.draft : { ...s.draft, songs: [...s.draft.songs, song] }, pending: '' }
    })
  }

  function addPendingTask() {
    const text = state.pendingTask.trim()
    if (!text || state.draft.tasks.length >= MAX_TASKS) return
    setState((s) =>
      s.key === key
        ? { ...s, draft: { ...s.draft, tasks: [...s.draft.tasks, { text, status: 'open' }] }, pendingTask: '' }
        : s,
    )
  }

  /** Clicking the already-selected mark clears it (back to `open`). */
  function setCheck(index: number, status: TaskStatus) {
    setState((s) => {
      if (s.key !== key) return s
      const next = [...checks]
      next[index] = next[index] === status ? 'open' : status
      return { ...s, checks: next }
    })
  }

  async function save() {
    if (busy || !dirty) return
    // Pending song and task text that were not added yet are still saved, so nothing is lost.
    const song = parseSong(state.pending)
    const taskText = state.pendingTask.trim()
    let next: JournalDraft = state.draft
    if (song) next = { ...next, songs: [...next.songs, song] }
    if (taskText && next.tasks.length < MAX_TASKS) next = { ...next, tasks: [...next.tasks, { text: taskText, status: 'open' }] }
    // Blank task rows are dropped, as the server would do.
    next = { ...next, tasks: next.tasks.map((task) => ({ ...task, text: task.text.trim() })).filter((task) => task.text) }
    setBusy(true)
    setError(null)
    try {
      await journalRepo.save(date, { ...next, checks: checklist.length > 0 ? checks : undefined })
      setState((s) => (s.key === key ? { ...s, draft: next, pending: '', pendingTask: '', checks } : s))
    } catch (cause) {
      console.error(cause)
      setError(`Could not save your journal. ${errorMessage(cause, 'Please try again.')}`)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!entry) return
    setError(null)
    try {
      await journalRepo.remove(date)
      setState((s) => (s.key === key ? { ...s, draft: DEFAULT_DRAFT, pending: '', pendingTask: '' } : s))
    } catch (cause) {
      console.error(cause)
      setError(`Could not delete the journal. ${errorMessage(cause, 'Please try again.')}`)
    }
  }

  return {
    draft: state.draft,
    pending: state.pending,
    pendingTask: state.pendingTask,
    checklist,
    checks,
    dirty,
    busy,
    error,
    setText: (text: string) => update((draft) => ({ ...draft, text })),
    setMood: (mood: Mood) => update((draft) => ({ ...draft, mood })),
    setPending: (pending: string) => setState((s) => (s.key === key ? { ...s, pending } : s)),
    addPendingSong,
    addSong,
    removeSong: (index: number) =>
      update((draft) => ({ ...draft, songs: draft.songs.filter((_, i) => i !== index) })),
    setPendingTask: (pendingTask: string) => setState((s) => (s.key === key ? { ...s, pendingTask } : s)),
    addPendingTask,
    setTaskText: (index: number, text: string) =>
      update((draft) => ({ ...draft, tasks: draft.tasks.map((task, i) => (i === index ? { ...task, text } : task)) })),
    removeTask: (index: number) =>
      update((draft) => ({ ...draft, tasks: draft.tasks.filter((_, i) => i !== index) })),
    setCheck,
    save,
    remove,
  }
}
