import { describe, expect, it } from 'vitest'
import { addDays, formatChineseDate, formatLongDate, isValidDateKey, monthGrid, monthRange, parseDateKey, toDateKey } from './dateKey'

// Covers: toDateKey.
describe('toDateKey', () => {
  it('uses the local date, even at 00:30', () => {
    // Built from local components, so correct in every timezone.
    // In UTC+7, toISOString().slice(0, 10) for this instant gives '2026-11-07': the bug to avoid.
    expect(toDateKey(new Date(2026, 10, 8, 0, 30))).toBe('2026-11-08')
    expect(toDateKey(new Date(2026, 10, 8, 23, 59))).toBe('2026-11-08')
  })

  it('zero-pads single-digit months and days', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

// Covers: isValidDateKey.
describe('isValidDateKey', () => {
  it('accepts a real date', () => {
    expect(isValidDateKey('2026-11-08')).toBe(true)
    expect(isValidDateKey('2024-02-29')).toBe(true)
  })

  it('rejects a nonexistent date or bad format', () => {
    expect(isValidDateKey('2026-02-30')).toBe(false)
    expect(isValidDateKey('2025-02-29')).toBe(false)
    expect(isValidDateKey('2026-13-01')).toBe(false)
    expect(isValidDateKey('2026-1-1')).toBe(false)
    expect(isValidDateKey('08/11/2026')).toBe(false)
    expect(isValidDateKey('')).toBe(false)
  })
})

// Covers: parseDateKey.
describe('parseDateKey', () => {
  it('returns the correct local date', () => {
    const date = parseDateKey('2026-11-08')
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 10, 8])
  })

  it('throws on an invalid key', () => {
    expect(() => parseDateKey('2026-02-30')).toThrow()
  })
})

// Covers: monthRange.
describe('monthRange', () => {
  it('returns the first and last day of the month', () => {
    expect(monthRange(2026, 10)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(monthRange(2024, 1)).toEqual({ from: '2024-02-01', to: '2024-02-29' })
  })
})

// Covers: monthGrid.
describe('monthGrid', () => {
  it('November 2026 starts on a Sunday, so only the Saturday column of the first week has a day', () => {
    const grid = monthGrid(2026, 10)
    expect(grid.every((week) => week.length === 7)).toBe(true)
    expect(grid[0]).toEqual([null, null, null, null, null, null, '2026-11-01'])
    expect(grid.flat().filter((cell) => cell !== null)).toHaveLength(30)
    expect(grid.flat().filter((cell) => cell !== null).at(-1)).toBe('2026-11-30')
  })

  it('February 2027 starts on a Monday and is exactly 4 weeks', () => {
    const grid = monthGrid(2027, 1)
    expect(grid).toHaveLength(4)
    expect(grid[0][0]).toBe('2027-02-01')
    expect(grid[3][6]).toBe('2027-02-28')
  })
})

// Covers: formatLongDate.
describe('formatLongDate', () => {
  it('formats the date in English', () => {
    expect(formatLongDate('2026-11-08')).toBe('Sunday, November 8, 2026')
    expect(formatLongDate('2026-11-09')).toBe('Monday, November 9, 2026')
  })
})

// Covers: formatChineseDate.
describe('formatChineseDate', () => {
  it('formats the date in Simplified Chinese, with weekday', () => {
    expect(formatChineseDate('2026-11-08')).toBe('2026年11月8日 星期日')
    expect(formatChineseDate('2026-11-14')).toBe('2026年11月14日 星期六')
  })
})

// Covers: addDays.
describe('addDays', () => {
  it('moves to the next and previous day, across month and year boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
  })
})
