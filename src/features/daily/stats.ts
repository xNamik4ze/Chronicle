import { addDays, parseDateKey, type DateKey } from '../../core/dateKey'
import { MAX_SECONDS } from './schema'
import type { Routine, RoutineLog } from './types'

/** Pure calculations over raw data: hours, completion rate, streaks, heatmap intensity. */

/** Total seconds per day. */
export function totalsByDate(logs: readonly RoutineLog[]): Map<DateKey, number> {
  const totals = new Map<DateKey, number>()
  for (const log of logs) totals.set(log.date, (totals.get(log.date) ?? 0) + log.seconds)
  return totals
}

/** Total seconds for days in [from, to]. Dates are YYYY-MM-DD, so string comparison is correct. */
export function totalSecondsBetween(logs: readonly RoutineLog[], from: DateKey, to: DateKey): number {
  return logs.reduce((sum, log) => (log.date >= from && log.date <= to ? sum + log.seconds : sum), 0)
}

/** Whether a routine is active on this day: start to end inclusive, or open-ended. */
export function isActiveOn(routine: Routine, date: DateKey): boolean {
  return routine.startOn <= date && (routine.endOn === null || date <= routine.endOn)
}

/**
 * Routines counted for a day: those active, plus any outside their period
 * that still have time logged that day (so entered data is not hidden).
 */
export function routinesCountedOn(routines: readonly Routine[], logs: readonly RoutineLog[], date: DateKey): Routine[] {
  const done = new Set(logs.filter((log) => log.date === date).map((log) => log.routineId))
  return routines.filter((routine) => isActiveOn(routine, date) || done.has(routine.id))
}

/**
 * Share of routines done in a day, 0 to 1, over `routinesCountedOn`.
 * `null` means no routine to count, so no rate.
 */
export function completionRate(routines: readonly Routine[], logs: readonly RoutineLog[], date: DateKey): number | null {
  const done = new Set(logs.filter((log) => log.date === date).map((log) => log.routineId))
  const counted = routinesCountedOn(routines, logs, date)
  if (counted.length === 0) return null
  return counted.filter((routine) => done.has(routine.id)).length / counted.length
}

/** Consecutive days with activity, counting back from `today`. If today is not done yet, count from yesterday (today is still open). */
export function streakFrom(doneDates: ReadonlySet<DateKey>, today: DateKey): number {
  let day = doneDates.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (doneDates.has(day)) {
    streak++
    day = addDays(day, -1)
  }
  return streak
}

/** Streak of one routine. */
export function routineStreak(logs: readonly RoutineLog[], routineId: string, today: DateKey): number {
  return streakFrom(new Set(logs.filter((log) => log.routineId === routineId).map((log) => log.date)), today)
}

/** Overall streak: consecutive days with at least one routine done. */
export function overallStreak(logs: readonly RoutineLog[], today: DateKey): number {
  return streakFrom(new Set(logs.map((log) => log.date)), today)
}

/** The seven days Monday to Sunday of the week containing `date`. */
export function weekOf(date: DateKey): DateKey[] {
  const sinceMonday = (parseDateKey(date).getDay() + 6) % 7
  const monday = addDays(date, -sinceMonday)
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

/** Below this, even the busiest day is not shaded fully: a few minutes should not look like a full day. */
export const HEAT_FLOOR_SECONDS = 3600

/**
 * Heatmap intensity, 0 (nothing) to 1. Any day with time gets a minimum so it stays visible.
 * `maxSeconds` is the busiest day of the viewed month.
 */
export function heatLevel(seconds: number, maxSeconds: number): number {
  if (seconds <= 0) return 0
  const ratio = Math.min(1, seconds / Math.max(maxSeconds, HEAT_FLOOR_SECONDS))
  return 0.15 + 0.85 * ratio
}

/** Time split into hours, minutes and seconds. */
export interface Duration {
  hours: number
  minutes: number
  seconds: number
}

/** Split a number of seconds into hours, minutes and seconds. */
export function splitDuration(totalSeconds: number): Duration {
  const total = Math.max(0, Math.floor(totalSeconds))
  return { hours: Math.floor(total / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 }
}

/**
 * Parse hour, minute, second fields into seconds. Empty is 0. Minutes or seconds over 59 carry over
 * (e.g. 90 minutes is 1h 30m). `null` if a field is not a non-negative integer, or the total exceeds 24 hours.
 */
export function parseDuration(hours: string, minutes: string, seconds: string): number | null {
  const parts = [hours, minutes, seconds].map((part) => part.trim())
  if (parts.some((part) => part !== '' && !/^\d{1,6}$/.test(part))) return null
  const [h, m, s] = parts.map((part) => (part === '' ? 0 : Number(part)))
  const total = h * 3600 + m * 60 + s
  return total > MAX_SECONDS ? null : total
}

/** "1h 25m", "45m", "30s", "0m". For short labels; large hours stay compact. */
export function formatDuration(totalSeconds: number): string {
  const { hours, minutes, seconds } = splitDuration(totalSeconds)
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
  if (minutes > 0) return `${minutes}m`
  return seconds > 0 ? `${seconds}s` : '0m'
}

/** Monthly totals for one routine. */
export interface RoutineMonthStat {
  routine: Routine
  /** Total seconds of the routine in the range. */
  seconds: number
  /** Number of days done (completion count). */
  days: number
}

/** Time and days done per routine in [from, to]. Keeps only routines with activity, most time first. */
export function monthBreakdown(
  routines: readonly Routine[],
  logs: readonly RoutineLog[],
  from: DateKey,
  to: DateKey,
): RoutineMonthStat[] {
  const stats = new Map<string, RoutineMonthStat>()
  const byId = new Map(routines.map((routine) => [routine.id, routine]))
  for (const log of logs) {
    if (log.date < from || log.date > to) continue
    const routine = byId.get(log.routineId)
    if (!routine) continue
    const stat = stats.get(routine.id) ?? { routine, seconds: 0, days: 0 }
    stat.seconds += log.seconds
    stat.days += 1
    stats.set(routine.id, stat)
  }
  return [...stats.values()].sort((a, b) => b.seconds - a.seconds || a.routine.name.localeCompare(b.routine.name))
}

/** Longest consecutive run of days of one routine within [from, to]. */
export function longestStreakIn(logs: readonly RoutineLog[], routineId: string, from: DateKey, to: DateKey): number {
  const done = new Set(logs.filter((log) => log.routineId === routineId).map((log) => log.date))
  let best = 0
  let run = 0
  for (let day = from; day <= to; day = addDays(day, 1)) {
    run = done.has(day) ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** One slice of the time-share chart. */
export interface Slice {
  /** Routine name, or "Other" for the merged slice. */
  label: string
  seconds: number
  /** Percentage of the total, 0 to 100. */
  percent: number
  days: number
  /** Whether this is the merged slice of small routines. */
  other: boolean
}

/** Split into at most `maxSlices` for a pie chart: largest routines separately, the rest merged into "Other". */
export function toSlices(stats: readonly RoutineMonthStat[], maxSlices = 6): Slice[] {
  const total = stats.reduce((sum, stat) => sum + stat.seconds, 0)
  if (total === 0) return []
  const make = (label: string, seconds: number, days: number, other: boolean): Slice => ({
    label,
    seconds,
    days,
    other,
    percent: (seconds / total) * 100,
  })
  if (stats.length <= maxSlices) return stats.map((stat) => make(stat.routine.name, stat.seconds, stat.days, false))
  const head = stats.slice(0, maxSlices - 1).map((stat) => make(stat.routine.name, stat.seconds, stat.days, false))
  const rest = stats.slice(maxSlices - 1)
  return [...head, make('Other', rest.reduce((s, x) => s + x.seconds, 0), rest.reduce((s, x) => s + x.days, 0), true)]
}
