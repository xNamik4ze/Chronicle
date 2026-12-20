import type { LibrarySong, Song } from './types'

// Dash with spaces on both sides, so hyphenated titles ("Spider-Man") are not split.
const SEPARATOR = /\s[-–—]\s/

/**
 * Parse a "Title - Artist" line into a song. Without a dash the whole line is the title.
 * Returns `null` for an empty line.
 */
export function parseSong(text: string): Song | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const match = SEPARATOR.exec(trimmed)
  if (!match) return { title: trimmed, artist: '' }
  const title = trimmed.slice(0, match.index).trim()
  const artist = trimmed.slice(match.index + match[0].length).trim()
  // "- Artist" with no title: treat the whole line as the title so no text is lost.
  return title ? { title, artist } : { title: trimmed, artist: '' }
}

/** Display form: "Title — Artist", or just the title if there is no artist. */
export function formatSong(song: Song): string {
  return song.artist ? `${song.title} — ${song.artist}` : song.title
}

/** Normalize for search: strip diacritics and lowercase, so "bao nhieu" finds "Bao Nhiêu". */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

/** Maximum number of suggestions shown. */
export const MAX_SUGGESTIONS = 8

/**
 * Suggestions from the library for the current input. Matches word by word in any order against "title artist".
 * An empty input returns the most recently used songs. Songs already in the day are not suggested again.
 */
export function suggestSongs(library: LibrarySong[], query: string, already: Song[]): LibrarySong[] {
  const taken = new Set(already.map((song) => `${song.title}\n${song.artist}`))
  const words = searchKey(query).split(/\s+/).filter(Boolean)
  const result: LibrarySong[] = []
  for (const song of library) {
    if (taken.has(`${song.title}\n${song.artist}`)) continue
    const haystack = searchKey(`${song.title} ${song.artist}`)
    if (words.every((word) => haystack.includes(word))) result.push(song)
    if (result.length >= MAX_SUGGESTIONS) break
  }
  return result
}
