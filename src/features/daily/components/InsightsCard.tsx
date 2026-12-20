import { useMemo, type CSSProperties, type ReactNode } from 'react'
import type { DateKey } from '../../../core/dateKey'
import { formatDuration, monthBreakdown } from '../stats'
import type { Routine, RoutineLog } from '../types'
import { SummaryCards } from './StatsColumn'

interface InsightsCardProps {
  monthLabel: string
  from: DateKey
  to: DateKey
  routines: Routine[]
  logs: RoutineLog[]
  streak: number
  monthSeconds: number
  /** Box placed next to the two number tiles (Goals). */
  children?: ReactNode
}

/** Bar colors: same warm family as the heatmap, one per routine. */
// Gold, amber and copper match the night/gold theme; a few crystal-purple and mist-blue hues keep routines distinguishable.
const COLORS = ['#e6c77f', '#d98f55', '#b99be0', '#8fb8d9', '#c9a46a', '#a67a8f', '#7f9bd9', '#d9b8a0']

/** Habit insights for the viewed month: streak, total hours and each routine's share of time, largest first. */
export function InsightsCard({ monthLabel, from, to, routines, logs, streak, monthSeconds, children }: InsightsCardProps) {
  const rows = useMemo(() => {
    const stats = monthBreakdown(routines, logs, from, to)
    const total = stats.reduce((sum, stat) => sum + stat.seconds, 0)
    return stats.map((stat, index) => ({
      id: stat.routine.id,
      name: stat.routine.name,
      seconds: stat.seconds,
      percent: total === 0 ? 0 : (stat.seconds / total) * 100,
      color: COLORS[index % COLORS.length],
    }))
  }, [routines, logs, from, to])

  return (
    <section className="tasks daily__insights" aria-labelledby="insights-title">
      <header className="tasks__head">
        <h2 id="insights-title" className="tasks__title">
          Productivity insights
        </h2>
        <p className="tasks__sub">{monthLabel}</p>
      </header>

      <div className="insights">
        <SummaryCards streak={streak} monthLabel={monthLabel} monthSeconds={monthSeconds} />
        {children}
        {rows.length === 0 ? (
          <p className="tasks__empty insights__empty">No time recorded this month yet.</p>
        ) : (
          <ul className="share" aria-label="Share of the month by routine">
            {rows.map((row, index) => (
              <li key={row.id} className="share__row" style={{ '--i': index } as CSSProperties}>
                <span className="share__name" title={row.name}>
                  {row.name}
                </span>
                <span className="share__track" role="img" aria-label={`${row.name}: ${Math.round(row.percent)} percent`}>
                  <span className="share__fill" style={{ width: `${row.percent}%`, background: row.color }} />
                </span>
                <span className="share__pct">{Math.round(row.percent)}%</span>
                <span className="share__time">{formatDuration(row.seconds)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
