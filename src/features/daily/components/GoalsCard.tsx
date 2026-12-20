import type { DateKey } from '../../../core/dateKey'
import { MAX_GOAL_TITLE, MAX_GOALS } from '../schema'
import type { Goal, GoalStatus } from '../types'
import { AddLine } from './AddLine'
import { InlineText } from './InlineText'

interface GoalsCardProps {
  goals: Goal[]
  today: DateKey
  onAdd: (title: string) => Promise<void>
  onRename: (id: string, title: string) => void
  onStatus: (id: string, status: GoalStatus) => void
  onRemove: (goal: Goal) => void
}

const STATUSES: { value: GoalStatus; label: string }[] = [
  { value: 'ongoing', label: 'On going' },
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
]

/**
 * Short-term goals: new ones start as On going. Success/Failed ones stay visible until the end of that day
 * (so a mis-click can be undone), then disappear the next day; only On going goals remain.
 */
export function GoalsCard({ goals: allGoals, today, onAdd, onRename, onStatus, onRemove }: GoalsCardProps) {
  const goals = allGoals.filter((goal) => goal.status === 'ongoing' || (goal.closedOn !== null && goal.closedOn >= today))
  const ongoing = goals.filter((goal) => goal.status === 'ongoing').length
  return (
    <section className="tasks daily__goals" aria-labelledby="goals-title">
      <header className="tasks__head">
        <h2 id="goals-title" className="tasks__title">
          Goals
        </h2>
        <p className="tasks__sub">{ongoing === 0 ? 'Nothing on going' : `${ongoing} on going`}</p>
      </header>

      {goals.length === 0 ? (
        <p className="tasks__empty">No goals yet. Add one below.</p>
      ) : (
        <ul className="tasks__list daily__list">
          {goals.map((goal) => (
            <li key={goal.id} className="goal" data-status={goal.status}>
              <InlineText key={goal.title} value={goal.title} maxLength={MAX_GOAL_TITLE} label="goal" onSave={(next) => onRename(goal.id, next)} />
              <div className="goal__controls">
                <div className="seg" role="group" aria-label={`Status of ${goal.title}`}>
                  {STATUSES.map((status) => (
                    <button
                      key={status.value}
                      type="button"
                      className="seg__btn"
                      data-value={status.value}
                      aria-pressed={goal.status === status.value}
                      onClick={() => {
                        if (goal.status !== status.value) onStatus(goal.id, status.value)
                      }}
                    >
                      {status.label}
                    </button>
                  ))}
                </div>
                <button type="button" className="chip__remove goal__remove" aria-label={`Delete goal ${goal.title}`} title="Delete goal" onClick={() => onRemove(goal)}>
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AddLine placeholder="New goal…" label="goal" maxLength={MAX_GOAL_TITLE} disabled={allGoals.length >= MAX_GOALS} onAdd={onAdd} />
    </section>
  )
}
