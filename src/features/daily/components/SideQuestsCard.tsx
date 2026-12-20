import { parseDateKey, type DateKey } from '../../../core/dateKey'
import { MAX_QUEST_TEXT, MAX_QUESTS_PER_DAY } from '../schema'
import type { SideQuest } from '../types'
import { AddLine } from './AddLine'
import { InlineText } from './InlineText'

interface SideQuestsCardProps {
  date: DateKey
  quests: SideQuest[]
  onAdd: (text: string) => Promise<void>
  onChange: (id: string, text: string) => void
  onRemove: (quest: SideQuest) => void
}

/** Things done outside routines on the viewed day. Log only; does not affect stats. */
export function SideQuestsCard({ date, quests, onAdd, onChange, onRemove }: SideQuestsCardProps) {
  const dateLabel = parseDateKey(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return (
    <section className="tasks daily__quests" aria-labelledby="quests-title">
      <header className="tasks__head">
        <h2 id="quests-title" className="tasks__title">
          Extra wins
        </h2>
        <p className="tasks__sub">{dateLabel} · outside your routines</p>
      </header>

      {quests.length === 0 ? (
        <p className="tasks__empty">Nothing extra recorded for this day.</p>
      ) : (
        <ul className="tasks__list daily__list">
          {quests.map((quest) => (
            <li key={quest.id} className="quest">
              <span className="quest__star" aria-hidden="true">
                ✦
              </span>
              <InlineText key={quest.text} value={quest.text} maxLength={MAX_QUEST_TEXT} label="side quest" onSave={(next) => onChange(quest.id, next)} />
              <button type="button" className="chip__remove quest__remove" aria-label={`Delete ${quest.text}`} title="Delete" onClick={() => onRemove(quest)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <AddLine placeholder="Something meaningful you did…" label="side quest" maxLength={MAX_QUEST_TEXT} disabled={quests.length >= MAX_QUESTS_PER_DAY} onAdd={onAdd} />
    </section>
  )
}
