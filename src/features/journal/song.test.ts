import { describe, expect, it } from 'vitest'
import { formatSong, parseSong, searchKey, suggestSongs } from './song'

describe('parseSong', () => {
  it('splits title and artist at the first dash', () => {
    expect(parseSong('Nơi này có anh - Sơn Tùng M-TP')).toEqual({ title: 'Nơi này có anh', artist: 'Sơn Tùng M-TP' })
    expect(parseSong('Song – Artist — Extra')).toEqual({ title: 'Song', artist: 'Artist — Extra' })
  })

  it('does not split a hyphen inside the title', () => {
    expect(parseSong('Spider-Man Theme')).toEqual({ title: 'Spider-Man Theme', artist: '' })
  })

  it('without an artist the whole line is the title; blank lines are skipped', () => {
    expect(parseSong('  Clair de Lune  ')).toEqual({ title: 'Clair de Lune', artist: '' })
    expect(parseSong('   ')).toBeNull()
  })

  it('keeps the whole line when the title is missing', () => {
    expect(parseSong('- Artist')).toEqual({ title: '- Artist', artist: '' })
  })
})

describe('formatSong', () => {
  it('joins title and artist', () => {
    expect(formatSong({ title: 'A', artist: 'B' })).toBe('A — B')
    expect(formatSong({ title: 'A', artist: '' })).toBe('A')
  })
})

describe('suggestSongs', () => {
  const library = [
    { id: 3, title: 'Cớ sao', artist: 'Hà Nhi' },
    { id: 2, title: 'Nơi này có anh', artist: 'Sơn Tùng M-TP' },
    { id: 1, title: 'Clair de Lune', artist: '' },
  ]

  it('an empty input returns the most recent songs in library order', () => {
    expect(suggestSongs(library, '', []).map((song) => song.id)).toEqual([3, 2, 1])
  })

  it('search ignores diacritics and case, matching title and artist', () => {
    expect(suggestSongs(library, 'co sao', []).map((song) => song.id)).toEqual([3])
    expect(suggestSongs(library, 'SON TUNG', []).map((song) => song.id)).toEqual([2])
    expect(suggestSongs(library, 'anh tung', []).map((song) => song.id)).toEqual([2])
  })

  it('does not suggest songs already on the day, and limits the number of suggestions', () => {
    expect(suggestSongs(library, '', [{ title: 'Cớ sao', artist: 'Hà Nhi' }]).map((song) => song.id)).toEqual([2, 1])
    const many = Array.from({ length: 20 }, (_, i) => ({ id: i, title: `Song ${i}`, artist: '' }))
    expect(suggestSongs(many, 'song', [])).toHaveLength(8)
  })

  it('searchKey strips diacritics, including đ', () => {
    expect(searchKey(' Đừng Làm Trái Tim Anh Đau ')).toBe('dung lam trai tim anh dau')
  })
})
