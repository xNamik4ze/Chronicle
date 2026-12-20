import { BookHardware } from '../components/BookHardware'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react'
import { errorMessage } from '../../../core/api'
import { addDays, formatChineseDate, formatLongDate, monthRange, toDateKey, type DateKey } from '../../../core/dateKey'
import { PageHeader } from '../../../core/PageHeader'
import { notifyDataChanged, useQuery } from '../../../core/query'
import { DeleteDay } from '../components/DeleteDay'
import { Calendar } from '../components/Calendar'
import { MoodPanel } from '../components/MoodPanel'
import { Paper } from '../components/Paper'
import { PaperLeaf } from '../components/PaperLeaf'
import { SongBar } from '../components/SongBar'
import { ChecklistCard, PlansCard } from '../components/TaskCards'
import { journalRepo } from '../repository'
import type { JournalEntry } from '../types'
import { useEntryDraft } from '../useEntryDraft'

const DISCARD_MESSAGE = 'You have unsaved changes. Switch days and discard them?'

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

/** Day currently on screen. Differs from `selected` while loading and during a page turn. */
interface View {
  date: DateKey
  entry: JournalEntry | null
  /** Previous day's entry: its tasks are this day's checklist. */
  previous: JournalEntry | null
  resetKey: number
}

/** Data needed to render a day. */
interface DayData {
  entry: JournalEntry | null
  previous: JournalEntry | null
}

async function loadDay(date: DateKey): Promise<DayData> {
  const [entry, previous] = await Promise.all([journalRepo.get(date), journalRepo.get(addDays(date, -1))])
  return { entry, previous }
}

/** A page turn in progress. */
interface Flip {
  direction: 'forward' | 'back'
  /** Text on the turning leaf. */
  text: string
  /** For a backward turn: the new day is applied only after the leaf has landed. */
  next: View | null
}

interface JournalPageProps {
  title: string
  tagline: string
  /** Bumped when data is replaced externally (file import) so the form is rebuilt from the new data. */
  reloadToken: number
}

/** Journal tab: calendar, paper page with page-turn animation, mood, songs and tasks. */
export function JournalPage({ title, tagline, reloadToken }: JournalPageProps) {
  const [today, setToday] = useState<DateKey>(() => toDateKey())
  const [selected, setSelected] = useState<DateKey>(today)
  const [monthView, setMonthView] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })

  // So an app left open past midnight picks up the right "today" when returning to the tab.
  useEffect(() => {
    const refresh = () => setToday(toDateKey())
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const { from, to } = monthRange(monthView.year, monthView.month)

  // `reloadToken` is in deps: after an import the form is rebuilt from freshly read data,
  // never from pre-import data.
  const day = useQuery(() => loadDay(selected), [selected, reloadToken])
  const month = useQuery(() => journalRepo.listRange(from, to), [from, to])
  const library = useQuery(() => journalRepo.songLibrary(), [reloadToken])

  // The current page stays until the new day has loaded, so switching days never flickers
  // or goes blank. Once ready, the page turns (see the "render" block below).
  const [view, setView] = useState<View | null>(null)
  const [flip, setFlip] = useState<Flip | null>(null)

  const dayReady = day.status === 'ready'
  const fresh = view !== null && dayReady && selected === view.date
  const entry = view === null ? null : fresh ? day.value.entry : view.entry
  const previous = view === null ? null : fresh ? day.value.previous : view.previous
  const editor = useEntryDraft({
    date: view?.date ?? selected,
    resetKey: view?.resetKey ?? reloadToken,
    ready: view !== null,
    entry,
    previous,
  })

  // Setting state during render (guarded against loops) is the React-recommended way to derive state from new data.
  if (dayReady && !flip) {
    const next: View = { date: selected, entry: day.value.entry, previous: day.value.previous, resetKey: reloadToken }
    if (view === null) {
      setView(next)
    } else if (selected !== view.date) {
      if (selected > view.date) {
        // Going forward: the old leaf (with old text) turns away, revealing the new day beneath.
        setFlip({ direction: 'forward', text: editor.draft.text, next: null })
        setView(next)
      } else {
        // Going back: that day's leaf turns back over the old page, then replaces it.
        setFlip({ direction: 'back', text: day.value.entry?.text ?? '', next })
      }
    } else if (reloadToken !== view.resetKey) {
      setView(next) // After an import: rebuild immediately, no turn.
    }
  }

  function finishFlip() {
    if (flip?.next) setView(flip.next)
    setFlip(null)
  }

  // Warn before closing the tab with unsaved changes.
  const dirtyRef = useRef(false)
  useEffect(() => {
    dirtyRef.current = editor.dirty
  }, [editor.dirty])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const confirmDiscard = useCallback(() => !editor.dirty || window.confirm(DISCARD_MESSAGE), [editor.dirty])

  function selectDate(date: DateKey) {
    if (flip || date === selected || !confirmDiscard()) return
    setSelected(date)
  }

  function changeMonth(delta: number) {
    setMonthView((current) => {
      const next = new Date(current.year, current.month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  function goToToday() {
    const now = toDateKey()
    setToday(now)
    const date = new Date()
    setMonthView({ year: date.getFullYear(), month: date.getMonth() })
    selectDate(now)
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    void editor.save()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      void editor.save()
    }
  }

  let status = 'No entry for this day yet'
  if (editor.dirty) status = 'Unsaved changes'
  else if (entry) status = `Saved at ${formatTime(entry.updatedAt)}`

  const ready = view !== null && day.status !== 'error'

  return (
    <form className="journal" onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
      {/* Filter that tears the paper edge for the Checklist and Goals cards; fixed seed keeps the tear stable across loads. */}
      <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
        <filter id="paper-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="9" />
        </filter>
      </svg>
      <PageHeader title={title} tagline={tagline}>
        <div className="datestamp">
          <p className="datestamp__en">{formatLongDate(selected)}</p>
          <p className="datestamp__zh" lang="zh-Hans">
            {formatChineseDate(selected)}
          </p>
        </div>
      </PageHeader>

      {ready && <MoodPanel value={editor.draft.mood} onChange={editor.setMood} />}

      <Calendar
        year={monthView.year}
        month={monthView.month}
        today={today}
        selected={selected}
        entries={month.status === 'ready' ? month.value : []}
        onSelect={selectDate}
        onMonthChange={changeMonth}
        onToday={goToToday}
      />

      {ready && (
        <div className="book">
          <div className="book__pages">
            <div className="book__stage">
              <Paper value={editor.draft.text} onChange={editor.setText} />
              {flip && <PaperLeaf text={flip.text} direction={flip.direction} onDone={finishFlip} />}
            </div>
          </div>
          <span className="book__ribbon" aria-hidden="true" />
          <BookHardware />
        </div>
      )}
      {day.status === 'error' && (
        <div className="notice" role="alert">
          <p>{errorMessage(day.error, 'Could not open this day. Please try again.')}</p>
          <button type="button" className="btn" onClick={notifyDataChanged}>
            Retry
          </button>
        </div>
      )}
      {view === null && day.status === 'loading' && <p className="loading">Opening your journal…</p>}

      {ready && view && (
        <aside className="side" aria-label="Tasks">
          <ChecklistCard
            tasks={editor.checklist}
            checks={editor.checks}
            onCheck={editor.setCheck}
            sourceDate={addDays(view.date, -1)}
          />
          <PlansCard
            tasks={editor.draft.tasks}
            pending={editor.pendingTask}
            targetDate={addDays(view.date, 1)}
            onPendingChange={editor.setPendingTask}
            onAdd={editor.addPendingTask}
            onTextChange={editor.setTaskText}
            onRemove={editor.removeTask}
          />
        </aside>
      )}

      {ready && (
        <SongBar
          songs={editor.draft.songs}
          pending={editor.pending}
          onPendingChange={editor.setPending}
          onAdd={editor.addPendingSong}
          onRemove={editor.removeSong}
          library={library.status === 'ready' ? library.value : []}
          onPick={editor.addSong}
          onForget={(song) => void journalRepo.forgetSong(song.id)}
        />
      )}

      {ready && (
        <div className="save">
          <div className="save__row">
            <button type="submit" className="btn btn--primary" disabled={!editor.dirty || editor.busy}>
              {editor.busy ? 'Saving…' : 'Save'}
            </button>
            <p key={status} className="save__status" data-dirty={editor.dirty}>
              {status}
            </p>
          </div>
          <DeleteDay key={view?.date ?? 'none'} available={Boolean(entry)} onConfirm={() => void editor.remove()} />
          {editor.error && (
            <p className="save__error" role="alert">
              {editor.error}
            </p>
          )}
        </div>
      )}
    </form>
  )
}
