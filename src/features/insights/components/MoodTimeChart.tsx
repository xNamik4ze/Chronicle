import { formatLongDate } from '../../../core/dateKey'
import { formatDuration } from '../../daily/stats'
import { hoursCeiling } from '../format'
import type { DayPoint } from '../stats'

const W = 900
const H = 270
const PAD = { left: 40, right: 44, top: 14, bottom: 26 }

/** Bars = hours on routines (right axis), glowing line = mood score (left axis). */
export function MoodTimeChart({ points }: { points: readonly DayPoint[] }) {
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const slot = innerW / Math.max(points.length, 1)
  const maxHours = hoursCeiling(points)
  const x = (index: number) => PAD.left + slot * index + slot / 2
  const yHours = (hours: number) => PAD.top + innerH * (1 - hours / maxHours)
  const yMood = (score: number) => PAD.top + innerH * (1 - score / 10)
  const barWidth = Math.min(22, slot * 0.62)

  // The line breaks where a day has no entry.
  const segments: string[] = []
  let run: string[] = []
  points.forEach((point, index) => {
    if (point.score === null) {
      if (run.length > 0) segments.push(run.join(' '))
      run = []
    } else {
      run.push(`${run.length === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${yMood(point.score).toFixed(1)}`)
    }
  })
  if (run.length > 0) segments.push(run.join(' '))

  const labelEvery = Math.max(1, Math.ceil(points.length / 12))

  return (
    <svg className="mtchart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Mood score and hours logged per day">
      <defs>
        <linearGradient id="ins-bar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8d92d8" stopOpacity="0.7" />
          <stop offset="1" stopColor="#5a5fa8" stopOpacity="0.2" />
        </linearGradient>
        <filter id="ins-glow" x="-5%" y="-20%" width="110%" height="140%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      {[0, 1, 2, 3, 4].map((tick) => {
        const y = PAD.top + (innerH * tick) / 4
        return (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} className="mtchart__grid" />
            <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="mtchart__axis">
              {10 - tick * 2.5}
            </text>
            <text x={W - PAD.right + 8} y={y + 4} className="mtchart__axis">
              {`${(maxHours * (4 - tick)) / 4}h`}
            </text>
          </g>
        )
      })}
      {points.map((point, index) => (
        <g key={point.date}>
          <title>{`${formatLongDate(point.date)}${point.span > 1 ? ` (+${point.span - 1} days)` : ''} · mood ${point.score === null ? '–' : point.score.toFixed(1).replace(/\.0$/, '')} · ${point.hours > 0 ? formatDuration(Math.round(point.hours * 3600)) : 'no time'}`}</title>
          <rect x={x(index) - slot / 2} y={PAD.top} width={slot} height={innerH} fill="transparent" />
          {point.hours > 0 && <rect className="mtchart__bar" style={{ ['--i' as string]: index }} x={x(index) - barWidth / 2} y={yHours(point.hours)} width={barWidth} height={Math.max(2, PAD.top + innerH - yHours(point.hours))} rx={3} fill="url(#ins-bar)" />}
          {index % labelEvery === 0 && (
            <text x={x(index)} y={H - 6} textAnchor="middle" className="mtchart__axis">
              {Number(point.date.slice(8, 10))}
            </text>
          )}
        </g>
      ))}
      {segments.map((d) => (
        <g key={d}>
          <path d={d} pathLength={1} className="mtchart__glow" filter="url(#ins-glow)" />
          <path d={d} pathLength={1} className="mtchart__line" />
        </g>
      ))}
      {points.map((point, index) => point.score !== null && <circle key={point.date} cx={x(index)} cy={yMood(point.score)} r={3} className="mtchart__dot" style={{ ['--i' as string]: index }} />)}
    </svg>
  )
}
