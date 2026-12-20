import { useState, type CSSProperties } from 'react'
import { parseDateKey, type DateKey } from '../../../core/dateKey'
import { completionRate, formatDuration, totalsByDate, weekOf } from '../stats'
import type { Routine, RoutineLog } from '../types'

/** Flame icon for streaks. */
function FlameIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    </svg>
  )
}

/** Short day label such as "Nov 5". */
function shortDate(key: DateKey): string {
  return parseDateKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

interface SummaryProps {
  streak: number
  /** Label of the month being viewed, e.g. "Nov 2026". */
  monthLabel: string
  monthSeconds: number
}

/** Two number tiles: current streak and total time for the viewed month. */
export function SummaryCards({ streak, monthLabel, monthSeconds }: SummaryProps) {
  return (
    <section className="stats" aria-label="Statistics">
      <div className="stat">
        <p className="tasks__title">Streak</p>
        <p className="stat__value">
          <span className="stat__icon">
            <FlameIcon />
          </span>
          {streak} {streak === 1 ? 'day' : 'days'}
        </p>
      </div>
      <div className="stat">
        <p className="tasks__title">Month total</p>
        <p className="stat__value">{formatDuration(monthSeconds)}</p>
        <p className="tasks__sub stat__sub">{monthLabel}</p>
      </div>
    </section>
  )
}

interface WeekChartProps {
  routines: Routine[]
  logs: RoutineLog[]
  today: DateKey
  selected: DateKey
  onSelect: (date: DateKey) => void
  /** Week navigation: -1 previous week, 1 next week. */
  onWeekChange: (delta: number) => void
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Chart coordinates: seven equal columns, points centered in each; vertical margins keep dots from being clipped.
const PLOT_W = 700
const PLOT_H = 200
const PLOT_PAD = 16
const xOf = (index: number) => ((index + 0.5) / 7) * PLOT_W
const yOf = (rate: number) => PLOT_PAD + (1 - rate) * (PLOT_H - 2 * PLOT_PAD)

/** Smooth curve through the points: each segment is a bezier with horizontal tangents, so it never overshoots the values. */
function smoothPath(points: { x: number; y: number }[]): string {
  let path = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]
    const next = points[i]
    const mid = (prev.x + next.x) / 2
    path += ` C ${mid} ${prev.y}, ${mid} ${next.y}, ${next.x} ${next.y}`
  }
  return path
}

type WeekMode = 'time' | 'rate'

const MODE_KEY = 'chronicle.weekChartMode'

/** Remembered chart mode; falls back to time when storage is unavailable. */
function readMode(): WeekMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'rate' ? 'rate' : 'time'
  } catch {
    return 'time'
  }
}

/** A day's height never reaches the top unless it is the busiest day of the week; at least this much is shown as full scale. */
const MIN_SCALE_SECONDS = 3600

/** Week chart for the viewed date: time logged per day (days compared with each other) or completion rate. */
export function WeekChart({ routines, logs, today, selected, onSelect, onWeekChange }: WeekChartProps) {
  const [mode, setMode] = useState<WeekMode>(readMode)
  const days = weekOf(selected)
  const totals = totalsByDate(logs)
  const seconds = days.map((day) => (day > today ? null : (totals.get(day) ?? 0)))
  const maxSeconds = Math.max(MIN_SCALE_SECONDS, ...seconds.map((value) => value ?? 0))
  const rawRates = days.map((day) => (day > today ? null : completionRate(routines, logs, day)))
  // Heights as 0..1 of the plot, plus the text shown for each day, depending on the mode.
  const rates = mode === 'time' ? seconds.map((value) => (value === null ? null : value / maxSeconds)) : rawRates
  const texts = days.map((_, index) =>
    mode === 'time'
      ? seconds[index] === null ? '' : seconds[index] === 0 ? '0' : formatDuration(seconds[index])
      : rawRates[index] === null ? '' : `${Math.round(rawRates[index] * 100)}%`,
  )
  const known = rawRates.filter((rate): rate is number => rate !== null)
  const average = known.length > 0 ? Math.round((known.reduce((sum, rate) => sum + rate, 0) / known.length) * 100) : null
  const weekSeconds = seconds.reduce<number>((sum, value) => sum + (value ?? 0), 0)

  function chooseMode(next: WeekMode) {
    setMode(next)
    try {
      localStorage.setItem(MODE_KEY, next)
    } catch {
      // Storage unavailable: the choice just lasts for this visit.
    }
  }

  const points = rates.flatMap((rate, index) => (rate === null ? [] : [{ x: xOf(index), y: yOf(rate) }]))
  const linePath = points.length >= 2 ? smoothPath(points) : null
  const areaPath = linePath ? `${linePath} L ${points[points.length - 1].x} ${PLOT_H - PLOT_PAD} L ${points[0].x} ${PLOT_H - PLOT_PAD} Z` : null

  return (
    <section className="tasks week" aria-labelledby="week-title">
      <header className="week__head">
        <div>
          <h2 id="week-title" className="tasks__title">
            {mode === 'time' ? 'Weekly time' : 'Weekly completion'}
          </h2>
          <p className="tasks__sub">
            {shortDate(days[0])} – {shortDate(days[6])}
            {mode === 'time' ? ` · total ${formatDuration(weekSeconds)}` : average !== null && ` · average ${average}%`}
          </p>
        </div>
        <span className="week__nav">
          <span className="week__mode" role="group" aria-label="Chart shows">
            <button type="button" aria-pressed={mode === 'time'} onClick={() => chooseMode('time')}>
              Time
            </button>
            <button type="button" aria-pressed={mode === 'rate'} onClick={() => chooseMode('rate')}>
              %
            </button>
          </span>
          <button type="button" className="btn cal__nav" aria-label="Previous week" onClick={() => onWeekChange(-1)}>
            ‹
          </button>
          <button type="button" className="btn cal__nav" aria-label="Next week" onClick={() => onWeekChange(1)}>
            ›
          </button>
        </span>
      </header>

      <div className="week__plot">
        <svg className="week__svg" viewBox={`0 0 ${PLOT_W} ${PLOT_H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="week-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f0d58f" stopOpacity="0.5" />
              <stop offset="55%" stopColor="#e6c77f" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#e6c77f" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((level) => (
            <line key={level} className="week__grid" x1="0" x2={PLOT_W} y1={yOf(level)} y2={yOf(level)} vectorEffect="non-scaling-stroke" />
          ))}
          {areaPath && <path d={areaPath} className="week__area" fill="url(#week-fill)" />}
          {linePath && <path d={linePath} className="week__line" pathLength={1} fill="none" vectorEffect="non-scaling-stroke" />}
        </svg>
        {days.map((day, index) => {
          const rate = rates[index]
          if (rate === null) return null
          const label = texts[index]
          return (
            <button
              key={day}
              type="button"
              className="pt"
              data-rate={Math.round(rate * 100)}
              aria-pressed={day === selected}
              aria-label={`${DAY_NAMES[index]} ${shortDate(day)}: ${label}`}
              title={`${DAY_NAMES[index]} ${shortDate(day)}: ${label}`}
              style={{ left: `${(xOf(index) / PLOT_W) * 100}%`, top: `${(yOf(rate) / PLOT_H) * 100}%`, '--i': index } as CSSProperties}
              onClick={() => onSelect(day)}
            />
          )
        })}
      </div>

      <div className="week__labels">
        {days.map((day, index) => {
          return (
            <button
              key={day}
              type="button"
              className="wk"
              aria-pressed={day === selected}
              aria-label={`Select ${DAY_NAMES[index]} ${shortDate(day)}`}
              onClick={() => onSelect(day)}
            >
              <span className="wk__day">{DAY_NAMES[index]}</span>
              <span className="wk__pct">{texts[index]}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
