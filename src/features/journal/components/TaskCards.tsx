import { useRef, type KeyboardEvent } from 'react'
import { parseDateKey, type DateKey } from '../../../core/dateKey'
import { MAX_TASKS, MAX_TASK_LENGTH } from '../schema'
import type { Task, TaskStatus } from '../types'

/** Short date, e.g. "Nov 14". */
function shortDate(key: DateKey): string {
  return parseDateKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

function CrossIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

interface ChecklistCardProps {
  /** Tasks recorded on the previous day. */
  tasks: Task[]
  /** Current state of each task, including unsaved changes. */
  checks: TaskStatus[]
  onCheck: (index: number, status: TaskStatus) => void
  /** Day these tasks were recorded. */
  sourceDate: DateKey
}

/** Today's checklist from yesterday's tasks; each row is marked done (V) or missed (X). */
export function ChecklistCard({ tasks, checks, onCheck, sourceDate }: ChecklistCardProps) {
  const done = checks.filter((status) => status === 'done').length

  return (
    <section className="tasks" aria-labelledby="checklist-title">
      <header className="tasks__head">
        <h2 id="checklist-title" className="tasks__title">
          Tasks
        </h2>
        <p className="tasks__sub">
          {tasks.length > 0 ? `Planned on ${shortDate(sourceDate)} · ${done}/${tasks.length} done` : `From ${shortDate(sourceDate)}`}
        </p>
      </header>

      {tasks.length === 0 ? (
        <p className="tasks__empty">Nothing was planned the day before.</p>
      ) : (
        <ul className="tasks__list">
          {tasks.map((task, index) => {
            const status = checks[index] ?? 'open'
            return (
              <li key={`${index}-${task.text}`} className="check" data-status={status}>
                <span className="check__marks" role="group" aria-label={`Status of ${task.text}`}>
                  {status !== 'missed' && (
                    <button
                      type="button"
                      className="mark mark--done"
                      aria-pressed={status === 'done'}
                      aria-label={status === 'done' ? 'Done (click to undo)' : 'Done'}
                      title={status === 'done' ? 'Done (click to undo)' : 'Done'}
                      onClick={() => onCheck(index, 'done')}
                    >
                      <CheckIcon />
                    </button>
                  )}
                  {status !== 'done' && (
                    <button
                      type="button"
                      className="mark mark--missed"
                      aria-pressed={status === 'missed'}
                      aria-label={status === 'missed' ? 'Not done (click to undo)' : 'Not done'}
                      title={status === 'missed' ? 'Not done (click to undo)' : 'Not done'}
                      onClick={() => onCheck(index, 'missed')}
                    >
                      <CrossIcon />
                    </button>
                  )}
                </span>
                <span className="check__text">{task.text}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

interface PlansCardProps {
  tasks: Task[]
  pending: string
  /** Day these tasks are meant for (the next day). */
  targetDate: DateKey
  onPendingChange: (text: string) => void
  onAdd: () => void
  onTextChange: (index: number, text: string) => void
  onRemove: (index: number) => void
}

/** Editor for tomorrow's tasks; tomorrow they appear as the checklist. */
export function PlansCard({ tasks, pending, targetDate, onPendingChange, onAdd, onTextChange, onRemove }: PlansCardProps) {
  const addRef = useRef<HTMLInputElement>(null)
  const full = tasks.length >= MAX_TASKS

  // Enter would submit the form (Save); here it only moves to the next row. Ignore Enter while an IME is composing.
  function handleRowKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      addRef.current?.focus()
    }
  }

  function handleAddKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      onAdd()
    }
  }

  return (
    <section className="tasks" aria-labelledby="plans-title">
      <header className="tasks__head">
        <h2 id="plans-title" className="tasks__title">
          Wishes
        </h2>
        <p className="tasks__sub">For {shortDate(targetDate)}</p>
      </header>

      <ul className="tasks__list">
        {tasks.map((task, index) => (
          <li key={index} className="plan">
            <span className="plan__dot" aria-hidden="true" />
            <input
              className="plan__input"
              type="text"
              value={task.text}
              maxLength={MAX_TASK_LENGTH}
              aria-label={`Task ${index + 1}`}
              onChange={(event) => onTextChange(index, event.target.value)}
              onKeyDown={handleRowKey}
            />
            <button type="button" className="chip__remove" aria-label={`Remove ${task.text || 'task'}`} onClick={() => onRemove(index)}>
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className="plan plan--new">
        <span className="plan__dot plan__dot--new" aria-hidden="true" />
        <input
          ref={addRef}
          className="plan__input"
          type="text"
          value={pending}
          maxLength={MAX_TASK_LENGTH}
          placeholder={full ? 'Task limit reached' : 'Add a wish…'}
          aria-label="Add a wish for tomorrow"
          disabled={full}
          onChange={(event) => onPendingChange(event.target.value)}
          onKeyDown={handleAddKey}
        />
        <button type="button" className="songs__add" onClick={onAdd} disabled={full} aria-label="Add wish" title="Add wish (Enter)">
          +
        </button>
      </div>
    </section>
  )
}
