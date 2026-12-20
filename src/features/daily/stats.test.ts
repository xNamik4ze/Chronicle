import { describe, expect, it } from 'vitest'
import {
  completionRate,
  isActiveOn,
  longestStreakIn,
  monthBreakdown,
  routinesCountedOn,
  toSlices,
  formatDuration,
  heatLevel,
  overallStreak,
  parseDuration,
  routineStreak,
  splitDuration,
  totalSecondsBetween,
  totalsByDate,
  weekOf,
} from './stats'
import type { Routine, RoutineLog } from './types'

const routine = (id: string, startOn: string, endOn: string | null = null): Routine => ({ id, name: id, position: 0, startOn, endOn })
const log = (routineId: string, date: string, seconds = 600): RoutineLog => ({ routineId, date, seconds })

describe('parseDuration', () => {
  it('parses hours, minutes, seconds and treats blank as 0', () => {
    expect(parseDuration('1', '25', '40')).toBe(5140)
    expect(parseDuration('', '30', '')).toBe(1800)
    expect(parseDuration('', '', '')).toBe(0)
  })

  it('carries minutes and seconds over 59', () => {
    expect(parseDuration('0', '90', '0')).toBe(5400)
    expect(parseDuration('0', '0', '125')).toBe(125)
  })

  it('rejects text, negatives, decimals and more than 24 hours', () => {
    expect(parseDuration('a', '', '')).toBeNull()
    expect(parseDuration('', '-5', '')).toBeNull()
    expect(parseDuration('', '1.5', '')).toBeNull()
    expect(parseDuration('24', '0', '1')).toBeNull()
    expect(parseDuration('24', '0', '0')).toBe(86_400)
  })
})

describe('splitDuration and formatDuration', () => {
  it('splits and formats', () => {
    expect(splitDuration(5140)).toEqual({ hours: 1, minutes: 25, seconds: 40 })
    expect(formatDuration(5140)).toBe('1h 25m')
    expect(formatDuration(3600)).toBe('1h')
    expect(formatDuration(2700)).toBe('45m')
    expect(formatDuration(30)).toBe('30s')
    expect(formatDuration(0)).toBe('0m')
  })
})

describe('time totals', () => {
  const logs = [log('a', '2026-11-01', 100), log('b', '2026-11-01', 50), log('a', '2026-11-02', 30), log('a', '2026-12-01', 999)]

  it('sums by day', () => {
    expect(totalsByDate(logs).get('2026-11-01')).toBe(150)
  })

  it('sums over a range, inclusive, ignoring days outside it', () => {
    expect(totalSecondsBetween(logs, '2026-11-01', '2026-11-30')).toBe(180)
    expect(totalSecondsBetween(logs, '2026-11-02', '2026-11-02')).toBe(30)
  })
})

describe('completionRate', () => {
  const routines = [routine('a', '2026-11-01'), routine('b', '2026-11-10')]
  const logs = [log('a', '2026-11-05'), log('a', '2026-11-12'), log('b', '2026-11-12')]

  it('only counts routines created on or before that day', () => {
    expect(completionRate(routines, logs, '2026-11-05')).toBe(1)
    expect(completionRate(routines, logs, '2026-11-06')).toBe(0)
    expect(completionRate(routines, logs, '2026-11-12')).toBe(1)
    expect(completionRate(routines, [log('a', '2026-11-12')], '2026-11-12')).toBe(0.5)
  })

  it('a routine created later but with time logged for an older day counts on that day', () => {
    expect(completionRate(routines, [log('b', '2026-11-05')], '2026-11-05')).toBe(0.5)
    expect(completionRate(routines, [log('a', '2026-11-05'), log('b', '2026-11-05')], '2026-11-05')).toBe(1)
  })

  it('no routines means no ratio', () => {
    expect(completionRate(routines, logs, '2026-10-31')).toBeNull()
  })
})

describe('streak', () => {
  const logs = [log('a', '2026-11-12'), log('a', '2026-11-13'), log('a', '2026-11-14'), log('b', '2026-11-14'), log('a', '2026-11-09')]

  it('counts back from today if today is done', () => {
    expect(routineStreak(logs, 'a', '2026-11-14')).toBe(3)
  })

  it('if today is not done, counts from yesterday without breaking the streak', () => {
    expect(routineStreak(logs, 'a', '2026-11-15')).toBe(3)
  })

  it('missing yesterday too resets to 0', () => {
    expect(routineStreak(logs, 'a', '2026-11-16')).toBe(0)
  })

  it('overall streak counts days with at least one routine; each routine has its own streak', () => {
    expect(overallStreak(logs, '2026-11-14')).toBe(3)
    expect(routineStreak(logs, 'b', '2026-11-14')).toBe(1)
  })
})

describe('weekOf', () => {
  it('returns Monday to Sunday of the week containing that day', () => {
    expect(weekOf('2026-11-15')[0]).toBe('2026-11-09')
    expect(weekOf('2026-11-15')[6]).toBe('2026-11-15')
    expect(weekOf('2026-11-09')[0]).toBe('2026-11-09')
    expect(weekOf('2026-11-12')).toHaveLength(7)
  })

  it('crosses a month boundary', () => {
    expect(weekOf('2026-12-01')[0]).toBe('2026-11-30')
  })
})

describe('heatLevel', () => {
  it('a day with no activity has no colour; a day with activity is always visible', () => {
    expect(heatLevel(0, 7200)).toBe(0)
    expect(heatLevel(1, 7200)).toBeGreaterThan(0.15)
  })

  it('the busiest day of the month is darkest, and shade grows with time', () => {
    expect(heatLevel(7200, 7200)).toBe(1)
    expect(heatLevel(3600, 7200)).toBeLessThan(heatLevel(7200, 7200))
    expect(heatLevel(1800, 7200)).toBeLessThan(heatLevel(3600, 7200))
  })

  it('a month with only a few minutes is not shaded at full intensity', () => {
    expect(heatLevel(600, 600)).toBeLessThan(0.4)
  })
})

describe('routine active range', () => {
  const r = routine('a', '2026-11-10', '2026-11-20')

  it('active from the start date to the end date, inclusive', () => {
    expect(isActiveOn(r, '2026-11-09')).toBe(false)
    expect(isActiveOn(r, '2026-11-10')).toBe(true)
    expect(isActiveOn(r, '2026-11-20')).toBe(true)
    expect(isActiveOn(r, '2026-11-21')).toBe(false)
  })

  it('open-ended never expires', () => {
    expect(isActiveOn(routine('b', '2026-11-10'), '2031-01-01')).toBe(true)
  })

  it('outside the range it is hidden and excluded from the ratio, unless the day has logged time', () => {
    const routines = [r, routine('b', '2026-01-01')]
    expect(routinesCountedOn(routines, [], '2026-11-25').map((x) => x.id)).toEqual(['b'])
    expect(completionRate(routines, [log('b', '2026-11-25')], '2026-11-25')).toBe(1)
    expect(routinesCountedOn(routines, [log('a', '2026-11-25')], '2026-11-25').map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('shortening the range does not change the ratio of days still inside it', () => {
    const logs = [log('a', '2026-11-12')]
    const wide = [routine('a', '2026-11-10', '2026-11-30'), routine('b', '2026-11-10')]
    const narrow = [routine('a', '2026-11-10', '2026-11-12'), routine('b', '2026-11-10')]
    expect(completionRate(wide, logs, '2026-11-12')).toBe(0.5)
    expect(completionRate(narrow, logs, '2026-11-12')).toBe(0.5)
    // After the end only routine b is in the denominator, so that day is not dragged down by a stopped routine.
    expect(completionRate(narrow, [log('b', '2026-11-14')], '2026-11-14')).toBe(1)
    expect(completionRate(wide, [log('b', '2026-11-14')], '2026-11-14')).toBe(0.5)
  })
})

describe('monthly summary', () => {
  const routines = [routine('code', '2026-11-01'), routine('gym', '2026-11-01'), routine('lang', '2026-11-01')]
  const logs = [
    log('code', '2026-11-01', 7200), log('code', '2026-11-02', 3600), log('code', '2026-11-03', 3600),
    log('gym', '2026-11-01', 1800), log('gym', '2026-11-05', 1800),
    log('lang', '2026-11-30', 600), log('lang', '2026-12-01', 99999),
  ]

  it('sums time and days per routine in range, most first', () => {
    const stats = monthBreakdown(routines, logs, '2026-11-01', '2026-11-30')
    expect(stats.map((s) => [s.routine.id, s.seconds, s.days])).toEqual([
      ['code', 14400, 3],
      ['gym', 3600, 2],
      ['lang', 600, 1],
    ])
  })

  it('omits routines with no activity in range and rows for routines that no longer exist', () => {
    expect(monthBreakdown(routines, [log('ghost', '2026-11-02')], '2026-11-01', '2026-11-30')).toEqual([])
    expect(monthBreakdown(routines, logs, '2026-12-01', '2026-12-31').map((s) => s.routine.id)).toEqual(['lang'])
  })

  it('the longest run of consecutive days only counts within the range', () => {
    expect(longestStreakIn(logs, 'code', '2026-11-01', '2026-11-30')).toBe(3)
    expect(longestStreakIn(logs, 'gym', '2026-11-01', '2026-11-30')).toBe(1)
    expect(longestStreakIn([log('code', '2026-10-31'), log('code', '2026-11-01')], 'code', '2026-11-01', '2026-11-30')).toBe(1)
    expect(longestStreakIn(logs, 'code', '2026-11-04', '2026-11-30')).toBe(0)
  })

  it('splits slices for the pie chart, merging small ones into "Other", and the total is always 100%', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ routine: routine(`r${i}`, '2026-11-01'), seconds: 1000 - i * 10, days: 1 }))
    const slices = toSlices(many, 6)
    expect(slices).toHaveLength(6)
    expect(slices[5]).toMatchObject({ label: 'Other', other: true, days: 4 })
    expect(slices.reduce((s, x) => s + x.percent, 0)).toBeCloseTo(100)
    expect(toSlices([], 6)).toEqual([])
    expect(toSlices(many.slice(0, 3), 6).map((s) => s.other)).toEqual([false, false, false])
  })
})
