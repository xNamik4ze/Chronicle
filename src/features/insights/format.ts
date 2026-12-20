import type { DayPoint } from './stats'

/** One decimal, without a trailing ".0". */
export function oneDecimal(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '')
}

/** Hours axis maximum: next even number above the largest value, at least 4. */
export function hoursCeiling(points: readonly DayPoint[]): number {
  const max = points.reduce((top, point) => Math.max(top, point.hours), 0)
  return Math.max(4, Math.ceil(max / 2) * 2)
}

