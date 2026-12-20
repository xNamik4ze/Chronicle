import { useMemo, type CSSProperties } from 'react'
import { WEEKDAY_SHORT, formatLongDate, monthGrid, monthTitle, type DateKey } from '../../../core/dateKey'
import { SCORE_MAX } from '../mood'
import type { JournalEntry } from '../types'
import { MoodRing } from './MoodRing'

interface CalendarProps {
  year: number
  /** Zero-based, like `Date`. */
  month: number
  today: DateKey
  selected: DateKey
  /** Entries in the visible month. */
  entries: JournalEntry[]
  onSelect: (date: DateKey) => void
  onMonthChange: (delta: number) => void
  onToday: () => void
}

function summarize(entries: JournalEntry[]): string {
  if (entries.length === 0) return 'No entries this month yet. Pick a day to start writing.'
  const average = entries.reduce((sum, entry) => sum + entry.mood.score, 0) / entries.length
  const formatted = average.toLocaleString('en-US', { maximumFractionDigits: 1 })
  return `${entries.length} ${entries.length === 1 ? 'day' : 'days'} written, average mood ${formatted}.`
}

/** Month grid showing a mood ring per written day, with month navigation. */
export function Calendar({ year, month, today, selected, entries, onSelect, onMonthChange, onToday }: CalendarProps) {
  // Always 6 rows (42 cells) so the page height stays constant across months.
  const cells = useMemo(() => {
    const days: (DateKey | null)[] = monthGrid(year, month).flat()
    while (days.length < 42) days.push(null)
    return days
  }, [year, month])
  const byDate = useMemo(() => new Map(entries.map((entry) => [entry.date, entry])), [entries])

  return (
    <section className="cal" aria-label="Journal calendar">
      <header className="cal__head">
        <h2 className="cal__title">{monthTitle(year, month)}</h2>
        <button type="button" className="btn cal__nav" aria-label="Previous month" onClick={() => onMonthChange(-1)}>
          ‹
        </button>
        <button type="button" className="btn cal__nav" aria-label="Next month" onClick={() => onMonthChange(1)}>
          ›
        </button>
      </header>

      <div className="cal__grid">
        {WEEKDAY_SHORT.map((name) => (
          <span key={name} className="cal__dow">
            {name}
          </span>
        ))}

        {cells.map((key, index) => {
          if (key === null) return <span key={`blank-${index}`} className="day day--blank" aria-hidden="true" />

          const entry = byDate.get(key)
          const classes = ['day']
          if (key === today) classes.push('day--today')
          const label = entry
            ? `${formatLongDate(key)}, mood ${entry.mood.score} out of ${SCORE_MAX}`
            : `${formatLongDate(key)}, no entry`

          return (
            <button
              key={key}
              type="button"
              className={classes.join(' ')}
              style={{ '--i': index } as CSSProperties}
              aria-pressed={key === selected}
              aria-label={label}
              aria-current={key === today ? 'date' : undefined}
              onClick={() => onSelect(key)}
            >
              {entry ? (
                <MoodRing emoji={entry.mood.emoji} score={entry.mood.score} size={30} />
              ) : (
                <span className="day__empty" />
              )}
              <span className="day__num">{Number(key.slice(8))}</span>
            </button>
          )
        })}
      </div>

      <p className="cal__summary">{summarize(entries)}</p>
      <button type="button" className="btn btn--quiet btn--small cal__today" onClick={onToday}>
        Today
      </button>
    </section>
  )
}
