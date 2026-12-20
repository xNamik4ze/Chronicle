import { addDays, parseDateKey, type DateKey } from '../../core/dateKey'
import { completionRate, isActiveOn, weekOf } from '../daily/stats'
import type { Routine, RoutineLog } from '../daily/types'
import { currentEmoji, MOODS } from '../journal/mood'
import type { JournalEntry } from '../journal/types'
import type { ShelfItem } from '../shelf/types'

/** Time window of the Insights page. */
export type Period = 'week' | 'month' | 'all'

/** Days on which at least this many hours were logged count as "busy" in the mood comparison. */
export const BUSY_HOURS = 3
/** Minimum number of days on each side before a comparison is shown. */
export const MIN_SIDE_DAYS = 3
/** All-time charts with more days than this are grouped by week. */
export const MAX_BARS = 62

/** Inclusive date range of a period. `firstDate` is the earliest recorded day (used by "all"). */
export function rangeOf(period: Period, today: DateKey, firstDate: DateKey | null): { from: DateKey; to: DateKey } {
  if (period === 'week') {
    const days = weekOf(today)
    return { from: days[0], to: days[6] }
  }
  if (period === 'month') {
    const date = parseDateKey(today)
    const year = date.getFullYear()
    const month = date.getMonth()
    const pad = (value: number) => String(value).padStart(2, '0')
    const last = new Date(year, month + 1, 0).getDate()
    return { from: `${year}-${pad(month + 1)}-01`, to: `${year}-${pad(month + 1)}-${pad(last)}` }
  }
  return { from: firstDate && firstDate < today ? firstDate : today, to: today }
}

/** Every day from `from` to `to`, inclusive. */
export function daysBetween(from: DateKey, to: DateKey): DateKey[] {
  const days: DateKey[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

/** Mood score (null when no entry) and hours logged for one day or one week bin. */
export interface DayPoint {
  date: DateKey
  score: number | null
  hours: number
  /** Number of days this point covers (1, or up to 7 for a weekly bin). */
  span: number
}

/** One point per day: the day's mood score and the hours logged across all routines. */
export function dayPoints(entries: readonly JournalEntry[], logs: readonly RoutineLog[], days: readonly DateKey[]): DayPoint[] {
  const score = new Map(entries.map((entry) => [entry.date, entry.mood.score]))
  const seconds = new Map<DateKey, number>()
  for (const log of logs) seconds.set(log.date, (seconds.get(log.date) ?? 0) + log.seconds)
  return days.map((date) => ({ date, score: score.get(date) ?? null, hours: (seconds.get(date) ?? 0) / 3600, span: 1 }))
}

/** Groups points into weeks (average score, average hours per day) when there are too many to draw. */
export function binPoints(points: readonly DayPoint[], maxBars = MAX_BARS): DayPoint[] {
  if (points.length <= maxBars) return [...points]
  const bins: DayPoint[] = []
  for (let start = 0; start < points.length; start += 7) {
    const chunk = points.slice(start, start + 7)
    const scored = chunk.filter((point) => point.score !== null)
    bins.push({
      date: chunk[0].date,
      score: scored.length > 0 ? scored.reduce((sum, point) => sum + (point.score ?? 0), 0) / scored.length : null,
      hours: chunk.reduce((sum, point) => sum + point.hours, 0) / chunk.length,
      span: chunk.length,
    })
  }
  return bins
}

/** Average mood on busy days vs lighter days; `null` unless both sides have enough days with a mood. */
export function splitByHours(
  points: readonly DayPoint[],
  threshold = BUSY_HOURS,
  minDays = MIN_SIDE_DAYS,
): { busy: number; light: number; busyDays: number; lightDays: number } | null {
  const scored = points.filter((point) => point.score !== null)
  const busy = scored.filter((point) => point.hours >= threshold)
  const light = scored.filter((point) => point.hours < threshold)
  if (busy.length < minDays || light.length < minDays) return null
  const mean = (list: readonly DayPoint[]) => list.reduce((sum, point) => sum + (point.score ?? 0), 0) / list.length
  return { busy: mean(busy), light: mean(light), busyDays: busy.length, lightDays: light.length }
}

/** How often each emote was picked, most frequent first (old emojis map to the current set). */
export function emotionMix(entries: readonly JournalEntry[]): { emoji: string; label: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    const emoji = currentEmoji(entry.mood.emoji)
    counts.set(emoji, (counts.get(emoji) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([emoji, count]) => ({ emoji, label: MOODS.find((mood) => mood.emoji === emoji)?.label ?? '', count }))
    .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji))
}

/** Average mood score for Monday to Sunday (`null` for a weekday with no entries). */
export function weekdayMood(entries: readonly JournalEntry[]): (number | null)[] {
  const sums = Array<number>(7).fill(0)
  const counts = Array<number>(7).fill(0)
  for (const entry of entries) {
    const index = (parseDateKey(entry.date).getDay() + 6) % 7
    sums[index] += entry.mood.score
    counts[index]++
  }
  return sums.map((sum, index) => (counts[index] > 0 ? sum / counts[index] : null))
}

/** Share of days each routine was done, over the days it was active in [from, min(to, today)]. Best first. */
export function habitRates(
  routines: readonly Routine[],
  logs: readonly RoutineLog[],
  from: DateKey,
  to: DateKey,
  today: DateKey,
): { id: string; name: string; rate: number }[] {
  const end = to < today ? to : today
  if (end < from) return []
  const days = daysBetween(from, end)
  const done = new Set(logs.map((log) => `${log.routineId}|${log.date}`))
  const rates: { id: string; name: string; rate: number }[] = []
  for (const routine of routines) {
    const active = days.filter((day) => isActiveOn(routine, day))
    if (active.length === 0) continue
    rates.push({ id: routine.id, name: routine.name, rate: active.filter((day) => done.has(`${routine.id}|${day}`)).length / active.length })
  }
  return rates.sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name))
}

/** Average daily completion rate over the days that had routines to count (up to today); `null` when none. */
export function overallRate(routines: readonly Routine[], logs: readonly RoutineLog[], from: DateKey, to: DateKey, today: DateKey): number | null {
  const end = to < today ? to : today
  if (end < from) return null
  const rates = daysBetween(from, end)
    .map((day) => completionRate(routines, logs, day))
    .filter((rate): rate is number => rate !== null)
  return rates.length > 0 ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length : null
}

/** Songs chosen most often, with the emote most often used on those days. */
export function topSongs(entries: readonly JournalEntry[], limit = 4): { title: string; artist: string; count: number; emoji: string }[] {
  const songs = new Map<string, { title: string; artist: string; count: number; emotes: Map<string, number> }>()
  for (const entry of entries) {
    const emoji = currentEmoji(entry.mood.emoji)
    for (const song of entry.songs) {
      const key = `${song.title.trim().toLowerCase()}|${song.artist.trim().toLowerCase()}`
      const item = songs.get(key) ?? { title: song.title, artist: song.artist, count: 0, emotes: new Map() }
      item.count++
      item.emotes.set(emoji, (item.emotes.get(emoji) ?? 0) + 1)
      songs.set(key, item)
    }
  }
  return [...songs.values()]
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, limit)
    .map((item) => ({
      title: item.title,
      artist: item.artist,
      count: item.count,
      emoji: [...item.emotes.entries()].sort((a, b) => b[1] - a[1])[0][0],
    }))
}

/** What was finished on the shelf in a period, plus what is being read now. */
export interface ShelfSummary {
  books: number
  films: number
  /** Average star rating of finished, rated items; `null` when none are rated. */
  rating: number | null
  finished: ShelfItem[]
  best: ShelfItem | null
  current: ShelfItem | null
}

/** Shelf items finished in [from, to] (by finish date). */
export function shelfSummary(items: readonly ShelfItem[], from: DateKey, to: DateKey): ShelfSummary {
  const finished = items.filter((item) => item.status === 'done' && item.finishedOn !== null && item.finishedOn >= from && item.finishedOn <= to)
  const rated = finished.filter((item) => item.rating > 0)
  const best = rated.length > 0 ? rated.reduce((top, item) => (item.rating > top.rating ? item : top)) : null
  return {
    books: finished.filter((item) => item.kind === 'book').length,
    films: finished.filter((item) => item.kind === 'film').length,
    rating: rated.length > 0 ? rated.reduce((sum, item) => sum + item.rating, 0) / rated.length : null,
    finished,
    best,
    current: items.find((item) => item.status === 'active') ?? null,
  }
}
