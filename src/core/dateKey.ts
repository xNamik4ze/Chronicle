/**
 * A local calendar date as 'YYYY-MM-DD'.
 * Journal days follow the writer's local calendar, not UTC: at UTC+7,
 * `toISOString().slice(0, 10)` returns the previous day between 00:00 and 07:00.
 */
export type DateKey = string

const KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
// Simplified Chinese weekday characters: 日 (Sunday), 一 ... 六.
const WEEKDAY_ZH = ['日', '一', '二', '三', '四', '五', '六']

/** Calendar column headers, starting on Monday. */
export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Left-pads a number with zeros. */
function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0')
}

/** Builds a date key; `monthIndex` is 0-based like `Date`. */
function makeDateKey(year: number, monthIndex: number, day: number): DateKey {
  return `${pad(year, 4)}-${pad(monthIndex + 1)}-${pad(day)}`
}

/** Date key for a moment, in the machine's time zone. */
export function toDateKey(date: Date = new Date()): DateKey {
  return makeDateKey(date.getFullYear(), date.getMonth(), date.getDate())
}

/** True if well-formatted and a real date (no 2026-02-30). */
export function isValidDateKey(value: string): boolean {
  const match = KEY_PATTERN.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

/** Converts a date key to a local-midnight `Date`. Throws if invalid. */
export function parseDateKey(key: DateKey): Date {
  if (!isValidDateKey(key)) throw new Error(`Invalid date: ${key}`)
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Shifts a date by `delta` days (negative goes back), in the local calendar. */
export function addDays(key: DateKey, delta: number): DateKey {
  const date = parseDateKey(key)
  return toDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta))
}

/** First and last day of a month, for range queries. */
export function monthRange(year: number, monthIndex: number): { from: DateKey; to: DateKey } {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  return { from: makeDateKey(year, monthIndex, 1), to: makeDateKey(year, monthIndex, lastDay) }
}

/** Calendar grid for a month: weeks of 7 cells starting Monday; cells outside the month are `null`. */
export function monthGrid(year: number, monthIndex: number): (DateKey | null)[][] {
  const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const cells: (DateKey | null)[] = Array<null>(offset).fill(null)
  for (let day = 1; day <= daysInMonth; day++) cells.push(makeDateKey(year, monthIndex, day))
  while (cells.length % 7 !== 0) cells.push(null)

  const weeks: (DateKey | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** Month heading such as "November 2026". */
export function monthTitle(year: number, monthIndex: number): string {
  return `${MONTH_LONG[monthIndex]} ${year}`
}

/** E.g. "Sunday, November 8, 2026". */
export function formatLongDate(key: DateKey): string {
  const date = parseDateKey(key)
  return `${WEEKDAY_LONG[date.getDay()]}, ${MONTH_LONG[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
}

/** E.g. "2026年11月8日 星期日" (Simplified Chinese). */
export function formatChineseDate(key: DateKey): string {
  const date = parseDateKey(key)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 星期${WEEKDAY_ZH[date.getDay()]}`
}
