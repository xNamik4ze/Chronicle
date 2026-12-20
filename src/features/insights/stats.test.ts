import { describe, expect, it } from 'vitest'
import type { Routine, RoutineLog } from '../daily/types'
import type { JournalEntry } from '../journal/types'
import type { ShelfItem } from '../shelf/types'
import { binPoints, dayPoints, daysBetween, emotionMix, habitRates, overallRate, rangeOf, shelfSummary, splitByHours, topSongs, weekdayMood } from './stats'

function entry(date: string, score: number, emoji = '😐', songs: { title: string; artist: string }[] = []): JournalEntry {
  return { date, text: '', mood: { emoji, score }, songs, tasks: [], createdAt: '', updatedAt: '' }
}
const log = (routineId: string, date: string, seconds: number): RoutineLog => ({ routineId, date, seconds })
const routine = (id: string, name: string, startOn = '2026-01-01', endOn: string | null = null): Routine => ({ id, name, position: 0, startOn, endOn })

describe('rangeOf', () => {
  it('week runs Monday to Sunday, month covers the calendar month', () => {
    expect(rangeOf('week', '2026-12-10', null)).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(rangeOf('month', '2026-02-10', null)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })
  it('all time runs from the first record to today', () => {
    expect(rangeOf('all', '2026-12-10', '2026-10-01')).toEqual({ from: '2026-10-01', to: '2026-12-10' })
    expect(rangeOf('all', '2026-12-10', null)).toEqual({ from: '2026-12-10', to: '2026-12-10' })
  })
})

describe('mood and time', () => {
  it('builds a point per day with summed hours and the mood score', () => {
    const days = daysBetween('2026-12-01', '2026-12-03')
    const points = dayPoints([entry('2026-12-02', 7)], [log('a', '2026-12-02', 3600), log('b', '2026-12-02', 1800)], days)
    expect(points.map((point) => point.score)).toEqual([null, 7, null])
    expect(points[1].hours).toBeCloseTo(1.5)
  })

  it('groups into weeks when there are too many days', () => {
    const days = daysBetween('2026-01-01', '2026-03-31')
    const bins = binPoints(dayPoints([entry('2026-01-02', 4), entry('2026-01-03', 8)], [], days))
    expect(bins).toHaveLength(13)
    expect(bins[0].score).toBe(6)
    expect(bins[0].span).toBe(7)
    expect(binPoints(dayPoints([], [], days.slice(0, 10)))).toHaveLength(10)
  })

  it('compares busy and light days only with enough days on both sides', () => {
    const days = daysBetween('2026-12-01', '2026-12-06')
    const entries = days.map((date, index) => entry(date, index < 3 ? 8 : 4))
    const logs = days.slice(0, 3).map((date) => log('a', date, 4 * 3600))
    const split = splitByHours(dayPoints(entries, logs, days))
    expect(split).toMatchObject({ busy: 8, light: 4, busyDays: 3, lightDays: 3 })
    expect(splitByHours(dayPoints(entries.slice(0, 4), logs, days))).toBeNull()
  })
})

describe('journal summaries', () => {
  it('counts emotes, mapping old emojis to the current set', () => {
    const mix = emotionMix([entry('2026-12-01', 5, '😆'), entry('2026-12-02', 5, '😄'), entry('2026-12-03', 5, '😐')])
    expect(mix[0]).toEqual({ emoji: '😆', label: 'Happy', count: 2 })
    expect(mix).toHaveLength(2)
  })

  it('averages mood by weekday, Monday first', () => {
    const average = weekdayMood([entry('2026-12-07', 4), entry('2026-12-14', 6), entry('2026-12-13', 9)])
    expect(average[0]).toBe(5)
    expect(average[6]).toBe(9)
    expect(average[2]).toBeNull()
  })

  it('ranks songs, ignoring case, with the most common emote', () => {
    const songs = topSongs([
      entry('2026-12-01', 5, '😆', [{ title: 'Lemon', artist: 'Yonezu' }]),
      entry('2026-12-02', 5, '😆', [{ title: 'lemon', artist: 'yonezu' }, { title: 'Suzume', artist: 'RADWIMPS' }]),
      entry('2026-12-03', 5, '😐', [{ title: 'Lemon', artist: 'Yonezu' }]),
    ])
    expect(songs[0]).toMatchObject({ count: 3, emoji: '😆' })
    expect(songs[1].title).toBe('Suzume')
  })
})

describe('habits', () => {
  it('rates each routine over the days it was active, up to today', () => {
    const rates = habitRates(
      [routine('a', 'Read'), routine('b', 'Run', '2026-12-03')],
      [log('a', '2026-12-01', 60), log('a', '2026-12-02', 60), log('b', '2026-12-03', 60)],
      '2026-12-01',
      '2026-12-31',
      '2026-12-04',
    )
    expect(rates).toEqual([
      { id: 'a', name: 'Read', rate: 0.5 },
      { id: 'b', name: 'Run', rate: 0.5 },
    ])
    expect(habitRates([routine('a', 'Read')], [], '2026-12-10', '2026-12-31', '2026-12-04')).toEqual([])
  })

  it('averages the daily completion rate, null without routines', () => {
    expect(overallRate([routine('a', 'A'), routine('b', 'B')], [log('a', '2026-12-01', 60)], '2026-12-01', '2026-12-02', '2026-12-02')).toBe(0.25)
    expect(overallRate([], [], '2026-12-01', '2026-12-02', '2026-12-02')).toBeNull()
  })
})

describe('shelf summary', () => {
  const base = { creator: '', originalTitle: '', series: '', note: '', current: 0, total: 0, paperback: false, startedOn: null, position: 0 }
  const item = (id: string, kind: 'book' | 'film', status: 'want' | 'active' | 'done', rating: number, finishedOn: string | null): ShelfItem =>
    ({ ...base, id, kind, format: kind === 'book' ? 'novel' : 'movie', title: id, status, rating, finishedOn }) as ShelfItem

  it('counts items finished inside the range', () => {
    const summary = shelfSummary(
      [item('A', 'book', 'done', 5, '2026-12-02'), item('B', 'film', 'done', 3, '2026-12-05'), item('C', 'book', 'done', 4, '2026-11-20'), item('D', 'book', 'active', 0, null), item('E', 'film', 'done', 0, '2026-12-06')],
      '2026-12-01',
      '2026-12-31',
    )
    expect(summary).toMatchObject({ books: 1, films: 2, rating: 4 })
    expect(summary.best?.title).toBe('A')
    expect(summary.current?.title).toBe('D')
  })
})
