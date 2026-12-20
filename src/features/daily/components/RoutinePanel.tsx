import { useRef, useState, type KeyboardEvent } from 'react'
import { parseDateKey, type DateKey } from '../../../core/dateKey'
import { MAX_ROUTINE_NAME, MAX_ROUTINES } from '../schema'
import { formatDuration, isActiveOn, routineStreak } from '../stats'
import type { Routine, RoutineLog } from '../types'
import { readPeriod, type Period } from '../period'
import { PeriodFields } from './PeriodFields'
import { TimeFields } from './TimeFields'

interface RoutinePanelProps {
  routines: Routine[]
  logs: RoutineLog[]
  /** Viewed day: entered time belongs to this day. */
  date: DateKey
  today: DateKey
  onSetTime: (routineId: string, seconds: number) => void
  onInvalidTime: () => void
  onAdd: (name: string, period: Period) => Promise<void>
  onRename: (id: string, name: string) => Promise<void>
  onChangePeriod: (id: string, period: Period) => Promise<void>
  onRemove: (routine: Routine) => void
}

/** Check mark icon. */
function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

interface NameProps {
  routine: Routine
  onRename: (id: string, name: string) => Promise<void>
}

/** Routine name: click to edit in place. Enter or blur saves, Esc cancels. */
function RoutineName({ routine, onRename }: NameProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(routine.name)
  const cancelled = useRef(false)

  function finish() {
    setEditing(false)
    const next = draft.trim()
    if (!cancelled.current && next && next !== routine.name) void onRename(routine.id, next)
    cancelled.current = false
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') {
      cancelled.current = true
      event.currentTarget.blur()
    }
  }

  if (editing) {
    return (
      <input
        className="routine__rename"
        type="text"
        value={draft}
        maxLength={MAX_ROUTINE_NAME}
        aria-label={`Rename ${routine.name}`}
        autoFocus
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={handleKeyDown}
        onFocus={(event) => event.target.select()}
      />
    )
  }

  return (
    <button
      type="button"
      className="routine__name"
      title="Click to rename"
      onClick={() => {
        setDraft(routine.name)
        setEditing(true)
      }}
    >
      {routine.name}
    </button>
  )
}

/** Show the year only when it differs from today's, to keep the line short. */
function shortDay(key: DateKey, today: DateKey): string {
  const sameYear = key.slice(0, 4) === today.slice(0, 4)
  return parseDateKey(key).toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Text describing a routine period. */
function periodText(routine: Routine, today: DateKey): string {
  return `${shortDay(routine.startOn, today)} → ${routine.endOn ? shortDay(routine.endOn, today) : 'ongoing'}`
}

interface PeriodEditorProps {
  routine: Routine
  today: DateKey
  onChangePeriod: (id: string, period: Period) => Promise<void>
}

/** A routine's active period: click to extend, shorten or make open-ended. */
function PeriodEditor({ routine, today, onChangePeriod }: PeriodEditorProps) {
  const [editing, setEditing] = useState(false)
  const [start, setStart] = useState(routine.startOn)
  const [end, setEnd] = useState(routine.endOn ?? today)
  const [openEnded, setOpenEnded] = useState(routine.endOn === null)
  const [problem, setProblem] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function open() {
    setStart(routine.startOn)
    setEnd(routine.endOn ?? today)
    setOpenEnded(routine.endOn === null)
    setProblem(null)
    setEditing(true)
  }

  async function save() {
    const period = readPeriod(start, end, openEnded)
    if (typeof period === 'string') {
      setProblem(period)
      return
    }
    setPending(true)
    try {
      await onChangePeriod(routine.id, period)
      setEditing(false)
    } finally {
      setPending(false)
    }
  }

  if (!editing) {
    return (
      <button type="button" className="routine__period" title="Change when this routine is active" onClick={open}>
        {periodText(routine, today)}
      </button>
    )
  }

  return (
    <div className="routine__editor">
      <PeriodFields
        start={start}
        end={end}
        openEnded={openEnded}
        label={routine.name}
        onStart={setStart}
        onEnd={setEnd}
        onOpenEnded={setOpenEnded}
      />
      {problem && (
        <p className="routine__problem" role="alert">
          {problem}
        </p>
      )}
      <div className="routine__editor-actions">
        <button type="button" className="mini mini--primary" onClick={() => void save()} disabled={pending}>
          Save
        </button>
        <button type="button" className="mini" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** "Daily actions": routines for the viewed day, each with hour/minute/second fields. */
export function RoutinePanel({ routines, logs, date, today, onSetTime, onInvalidTime, onAdd, onRename, onChangePeriod, onRemove }: RoutinePanelProps) {
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newStart, setNewStart] = useState(today)
  const [newEnd, setNewEnd] = useState('')
  const [newOpen, setNewOpen] = useState(true)
  const [problem, setProblem] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const secondsFor = (routineId: string) => logs.find((log) => log.routineId === routineId && log.date === date)?.seconds ?? 0
  // Hide routines outside their active period unless that day already has logged time.
  const visible = routines.filter((routine) => isActiveOn(routine, date) || secondsFor(routine.id) > 0)
  const hiddenCount = routines.length - visible.length
  const doneCount = visible.filter((routine) => secondsFor(routine.id) > 0).length
  const totalSeconds = visible.reduce((sum, routine) => sum + secondsFor(routine.id), 0)
  const title = date === today ? 'Daily actions' : 'Actions'
  const dateLabel = parseDateKey(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const full = routines.length >= MAX_ROUTINES

  async function submitNew() {
    const name = newName.trim()
    if (!name || pending) return
    const period = readPeriod(newStart, newEnd, newOpen)
    if (typeof period === 'string') {
      setProblem(period)
      return
    }
    setPending(true)
    try {
      await onAdd(name, period)
      setNewName('')
      setNewStart(today)
      setNewEnd('')
      setNewOpen(true)
      setProblem(null)
      setAdding(false)
    } finally {
      setPending(false)
    }
  }

  function handleNewKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      void submitNew()
    } else if (event.key === 'Escape') {
      cancelNew()
    }
  }

  function cancelNew() {
    setNewName('')
    setProblem(null)
    setAdding(false)
  }

  return (
    <section className="tasks daily__actions" aria-labelledby="actions-title">
      <header className="tasks__head">
        <h2 id="actions-title" className="tasks__title">
          {title}
        </h2>
        <p className="tasks__sub">
          {visible.length > 0
            ? `${dateLabel} · ${doneCount}/${visible.length} done · ${formatDuration(totalSeconds)}`
            : dateLabel}
        </p>
      </header>

      {visible.length === 0 ? (
        <p className="tasks__empty">
          {routines.length === 0 ? 'No routines yet. Add your first one below.' : 'No routines are active on this day.'}
        </p>
      ) : (
        <ul className="tasks__list daily__list">
          {visible.map((routine) => {
            const seconds = secondsFor(routine.id)
            const streak = routineStreak(logs, routine.id, today)
            return (
              <li key={routine.id} className="routine" data-done={seconds > 0}>
                <div className="routine__top">
                  <span className="routine__check" aria-hidden="true">
                    {seconds > 0 && <CheckIcon />}
                  </span>
                  <RoutineName key={routine.name} routine={routine} onRename={onRename} />
                  {streak > 0 && (
                    <span className="routine__streak" title={`${streak} ${streak === 1 ? 'day' : 'days'} in a row`}>
                      🔥 {streak}
                    </span>
                  )}
                  <button
                    type="button"
                    className="chip__remove routine__remove"
                    aria-label={`Delete ${routine.name}`}
                    title="Delete routine"
                    onClick={() => onRemove(routine)}
                  >
                    ×
                  </button>
                </div>
                <div className="routine__bottom">
                  <PeriodEditor key={`${routine.startOn}:${routine.endOn}`} routine={routine} today={today} onChangePeriod={onChangePeriod} />
                  <TimeFields
                    key={`${routine.id}:${date}:${seconds}`}
                    seconds={seconds}
                    label={routine.name}
                    onCommit={(next) => onSetTime(routine.id, next)}
                    onInvalid={onInvalidTime}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {hiddenCount > 0 && (
        <p className="daily__hidden">
          {hiddenCount} {hiddenCount === 1 ? 'routine is' : 'routines are'} not active on this day.
        </p>
      )}

      {adding ? (
        <div className="daily__new-box">
          <div className="plan plan--new daily__new">
            <span className="plan__dot plan__dot--new" aria-hidden="true" />
            <input
              className="plan__input"
              type="text"
              value={newName}
              maxLength={MAX_ROUTINE_NAME}
              placeholder="Routine name…"
              aria-label="New routine name"
              autoFocus
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={handleNewKey}
            />
            <button type="button" className="songs__add" onClick={() => void submitNew()} disabled={pending} aria-label="Add routine" title="Add routine (Enter)">
              +
            </button>
            <button type="button" className="chip__remove" onClick={cancelNew} aria-label="Cancel new routine" title="Cancel (Esc)">
              ×
            </button>
          </div>
          <PeriodFields
            start={newStart}
            end={newEnd}
            openEnded={newOpen}
            label="New routine"
            onStart={setNewStart}
            onEnd={setNewEnd}
            onOpenEnded={setNewOpen}
          />
          {problem && (
            <p className="routine__problem" role="alert">
              {problem}
            </p>
          )}
        </div>
      ) : (
        <button type="button" className="daily__add" onClick={() => setAdding(true)} disabled={full}>
          {full ? 'Routine limit reached' : '+ Add routine'}
        </button>
      )}
    </section>
  )
}
