import { describe, expect, it } from 'vitest'
import { matchesQuery, relatedIds } from './related'
import type { ShelfItem } from './types'

function item(id: string, extra: Partial<ShelfItem> = {}): ShelfItem {
  return { id, kind: 'book', format: 'novel', status: 'done', title: `Title ${id}`, originalTitle: '', creator: '', series: '', rating: 0, note: '', current: 0, total: 0, paperback: false, startedOn: null, finishedOn: null, ...extra } as ShelfItem
}

describe('matchesQuery', () => {
  it('matches title, creator, series and note, every word at once', () => {
    const book = item('a', { title: 'Another', creator: 'Yukito Ayatsuji', series: 'Mystery Club', note: 'creepy and clever' })
    expect(matchesQuery(book, 'another')).toBe(true)
    expect(matchesQuery(book, 'ayatsuji')).toBe(true)
    expect(matchesQuery(book, 'club mystery')).toBe(true)
    expect(matchesQuery(book, 'creepy')).toBe(true)
    expect(matchesQuery(book, 'creepy romance')).toBe(false)
  })

  it('matches nothing for an empty query', () => {
    expect(matchesQuery(item('a'), '   ')).toBe(false)
  })
})

describe('relatedIds', () => {
  it('links items of the same series or creator, ignoring case', () => {
    const items = [item('a', { series: 'Monogatari' }), item('b', { series: 'monogatari' }), item('c', { creator: 'Nisio' }), item('d', { creator: 'NISIO' }), item('e')]
    expect(relatedIds(items, items[0])).toEqual(['a', 'b'])
    expect(relatedIds(items, items[2])).toEqual(['c', 'd'])
    expect(relatedIds(items, items[4])).toEqual(['e'])
  })
})
