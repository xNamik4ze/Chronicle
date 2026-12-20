import { useMemo, type CSSProperties } from 'react'
import { WEEKDAY_SHORT, formatLongDate, monthGrid, monthTitle, type DateKey } from '../../../core/dateKey'
import { formatDuration, heatLevel } from '../stats'

interface HeatCalendarProps {
  year: number
  /** Zero-based, like `Date`. */
  month: number
  today: DateKey
  selected: DateKey
  /** Total seconds per day. */
  totals: Map<DateKey, number>
  onSelect: (date: DateKey) => void
  onMonthChange: (delta: number) => void
  onToday: () => void
}

/** Heatmap month calendar: more time in a day means a darker cell, scaled to the busiest day of the month. */
export function HeatCalendar({ year, month, today, selected, totals, onSelect, onMonthChange, onToday }: HeatCalendarProps) {
  // Always 6 rows (42 cells) like the journal calendar, so changing month does not resize the page.
  const cells = useMemo(() => {
    const days: (DateKey | null)[] = monthGrid(year, month).flat()
    while (days.length < 42) days.push(null)
    return days
  }, [year, month])

  const maxSeconds = useMemo(
    () => cells.reduce((max, key) => (key === null ? max : Math.max(max, totals.get(key) ?? 0)), 0),
    [cells, totals],
  )

  // The Today button lights up when viewing another month or day, as a way back.
  const away = selected !== today || !today.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)

  return (
    <section className="cal" aria-label="Activity calendar">
      <header className="cal__head">
        <h2 className="cal__title">{monthTitle(year, month)}</h2>
        <button type="button" className={`btn btn--quiet btn--small${away ? ' cal__today--away' : ''}`} onClick={onToday} title={away ? 'Back to today' : undefined}>
          Today
        </button>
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

          const seconds = totals.get(key) ?? 0
          const level = heatLevel(seconds, maxSeconds)
          const classes = ['day', 'day--heat']
          if (key === today) classes.push('day--today')

          return (
            <button
              key={key}
              type="button"
              className={classes.join(' ')}
              style={{ '--heat': level, '--i': index } as CSSProperties}
              data-heat={level > 0 ? (level > 0.55 ? 'deep' : 'warm') : 'none'}
              aria-pressed={key === selected}
              aria-label={`${formatLongDate(key)}, ${seconds > 0 ? formatDuration(seconds) : 'nothing recorded'}`}
              aria-current={key === today ? 'date' : undefined}
              onClick={() => onSelect(key)}
            >
              <span className="day__num">{Number(key.slice(8))}</span>
              {seconds > 0 && <span className="day__time">{formatDuration(seconds)}</span>}
            </button>
          )
        })}
      </div>

      <div className="heat-legend" aria-hidden="true">
        <span>Less</span>
        {[0, 0.15, 0.4, 0.7, 1].map((level) => (
          <span key={level} className="heat-legend__swatch" data-heat={level > 0.55 ? 'deep' : level > 0 ? 'warm' : 'none'} style={{ '--heat': level } as CSSProperties} />
        ))}
        <span>More</span>
      </div>
    </section>
  )
}
