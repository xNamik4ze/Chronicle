import type { DateKey } from '../../core/dateKey'
import type { ShelfFormat, ShelfItem, ShelfItemChanges, ShelfKind, ShelfStatus } from './types'

/**
 * Shape of an item on the shelf. Each has its own spine and cover:
 * novel (leather spine), paperback, manga (volume), movie (Blu-ray case),
 * TV series (gray disc case with season tag), anime (colored glass case), anime movie (like anime with film holes).
 */
export type Shape = 'novel' | 'paperback' | 'lightnovel' | 'manga' | 'movie' | 'series' | 'anime'

/** Derive the visual shape from an item kind, format and paperback flag. */
export function shapeOf(item: Pick<ShelfItem, 'kind' | 'format' | 'paperback'>): Shape {
  if (item.kind === 'book') {
    if (item.format === 'manga' || item.format === 'lightnovel') return item.format
    return item.paperback ? 'paperback' : 'novel'
  }
  if (item.format === 'tv') return 'series'
  if (item.format === 'anime') return 'anime'
  return 'movie'
}

/** Singular label per kind. */
export const KIND_LABEL: Record<ShelfKind, string> = { book: 'Book', film: 'Film' }
/** Plural label per kind. */
export const KIND_PLURAL: Record<ShelfKind, string> = { book: 'Books', film: 'Films' }
/** Formats selectable in the form for each kind. */
export const FORMAT_CHOICES: Record<ShelfKind, readonly { value: ShelfFormat; label: string }[]> = {
  book: [
    { value: 'novel', label: 'Novel' },
    { value: 'lightnovel', label: 'Light novel' },
    { value: 'manga', label: 'Manga' },
  ],
  film: [
    { value: 'movie', label: 'Movie' },
    { value: 'tv', label: 'TV series' },
    { value: 'anime', label: 'Anime' },
  ],
}
/** Display label per shape. */
export const SHAPE_LABEL: Record<Shape, string> = {
  novel: 'Novel',
  paperback: 'Novel · paperback',
  lightnovel: 'Light novel',
  manga: 'Manga',
  movie: 'Movie',
  series: 'TV series',
  anime: 'Anime',
}
/** Label of the creator field per kind. */
export const CREATOR_LABEL: Record<ShelfKind, string> = { book: 'Author', film: 'Director / studio' }

/** Progress by shape; movies have none. */
export function progressOf(shape: Shape): { label: string; total: string } | null {
  if (shape === 'novel' || shape === 'paperback') return { label: 'Page', total: 'Pages' }
  if (shape === 'manga' || shape === 'lightnovel') return { label: 'Volume', total: 'Volumes' }
  if (shape === 'series' || shape === 'anime') return { label: 'Episode', total: 'Episodes' }
  return null
}

/** Status wording per kind. */
export const STATUS_LABELS: Record<ShelfKind, Record<ShelfStatus, string>> = {
  book: { want: 'Want', active: 'Reading', done: 'Done' },
  film: { want: 'Want', active: 'Watching', done: 'Done' },
}

/** One shelf board. Finished items are split by format; the first format is preselected when pressing + on that shelf. */
export interface ShelfSpec {
  id: string
  status: ShelfStatus
  title: string
  count: (n: number) => string
  /** Only items of these formats stand here (omit to take every format). */
  formats?: readonly ShelfFormat[]
  /** Kind of the formats above, used to hide the shelf under the Books / Films filter. */
  kind?: ShelfKind
}

/** The shelves in display order: two for what is open or waiting, then one per kind of finished item. */
export const SHELVES: readonly ShelfSpec[] = [
  { id: 'active', status: 'active', title: 'Reading now', count: (n) => `${n} open` },
  { id: 'want', status: 'want', title: 'Want to read / watch', count: (n) => `${n} waiting` },
  { id: 'done-anime', status: 'done', title: 'Anime', count: (n) => `${n} done`, formats: ['anime'], kind: 'film' },
  { id: 'done-ln-manga', status: 'done', title: 'Light novel & Manga', count: (n) => `${n} done`, formats: ['lightnovel', 'manga'], kind: 'book' },
  { id: 'done-novel', status: 'done', title: 'Novel', count: (n) => `${n} done`, formats: ['novel'], kind: 'book' },
  { id: 'done-movie', status: 'done', title: 'Movies & TV', count: (n) => `${n} done`, formats: ['movie', 'tv'], kind: 'film' },
]

/** Leather spine colors: wine, navy, moss, purple, copper, teal, russet, indigo. */
const SPINE_COLORS = ['#7b2c3b', '#2f4a6b', '#3d5a3a', '#5a3d6b', '#8a5a1d', '#2b5a5a', '#6b2f2f', '#34406b']
/** Color band at the head of the film case / volume / season tag. */
const ACCENT_COLORS = ['#4d8fd9', '#e87aa0', '#e6c77f', '#6fb0e0', '#9ec3e8', '#4f8a6b', '#d9503f', '#e6a93c']
/** Jewel linen colors of light-novel spines: [cloth, shade]. */
const LN_COLORS: readonly [string, string][] = [['#2f7f78', '#1c5550'], ['#9a3f68', '#6a2547'], ['#3d62a8', '#243f7a'], ['#b0792f', '#7c501a'], ['#5d7f3a', '#3a5522']]
/** Seal colors of manga volumes (vermilion, indigo, jade, violet). */
const MANGA_COLORS = ['#c8352b', '#2f4aa0', '#1f8a66', '#7a3fa8']
/** Gunmetal tints of TV cases. */
const TV_TINTS = ['#2b3442', '#3a2f3c', '#27403c', '#35332b']
/** Matte tints of movie cases. */
const MOVIE_TINTS = ['#191a20', '#241a1a', '#15201f', '#1c1a2a']
/** Satin lacquer colors of anime spines: [deep, bright]. */
const ANIME_COLORS: readonly [string, string][] = [['#1b2a6b', '#3b3aa0'], ['#5a1f66', '#9a3a8a'], ['#0f4a5c', '#2a8aa0'], ['#6a1f3a', '#b0405a']]

/** Stable hash of the item id, so each item keeps the same color and height across reloads. */
export function hashId(id: string): number {
  let hash = 2166136261
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** Leather color of an item spine. */
export function spineColor(item: ShelfItem): string {
  return SPINE_COLORS[hashId(item.id) % SPINE_COLORS.length]
}

/** Accent band color of an item. */
export function accentColor(item: ShelfItem): string {
  return ACCENT_COLORS[(hashId(item.id) >>> 3) % ACCENT_COLORS.length]
}

/** Cloth and shade colors of a light-novel spine. */
export function lightNovelColors(item: ShelfItem): readonly [string, string] {
  return LN_COLORS[(hashId(item.id) >>> 2) % LN_COLORS.length]
}

/** Seal color of a manga volume. */
export function mangaColor(item: ShelfItem): string {
  return MANGA_COLORS[(hashId(item.id) >>> 4) % MANGA_COLORS.length]
}

/** Gunmetal tint of a TV case. */
export function tvTint(item: ShelfItem): string {
  return TV_TINTS[(hashId(item.id) >>> 6) % TV_TINTS.length]
}

/** Matte tint of a movie case. */
export function movieTint(item: ShelfItem): string {
  return MOVIE_TINTS[(hashId(item.id) >>> 7) % MOVIE_TINTS.length]
}

/** Lacquer colors of an anime spine: deep and bright. */
export function animeColors(item: ShelfItem): readonly [string, string] {
  return ANIME_COLORS[(hashId(item.id) >>> 5) % ANIME_COLORS.length]
}

/** Gradient background of an anime case (detail cover). */
export function animeGradient(item: ShelfItem): string {
  const [deep, bright] = animeColors(item)
  return `linear-gradient(160deg, ${bright}, ${deep})`
}

/** Spine dimensions in pixels. */
export interface SpineSize {
  height: number
  width: number
}

/** Spine size for an item, varied per item and shape. */
export function spineSize(item: ShelfItem): SpineSize {
  const hash = hashId(item.id)
  switch (shapeOf(item)) {
    case 'movie':
      return { height: 140 + (hash % 18), width: 34 }
    case 'series':
      return { height: 146 + (hash % 14), width: 40 }
    case 'anime':
      return { height: 148 + (hash % 14), width: 36 }
    case 'manga':
      return { height: 144 + (hash % 12), width: 36 }
    case 'lightnovel':
      return { height: 146 + (hash % 14), width: 38 }
    case 'paperback':
      return { height: 126 + (hash % 36), width: 30 + ((hash >>> 4) % 8) }
    default:
      return { height: 130 + (hash % 40), width: 36 + ((hash >>> 4) % 12) }
  }
}

/** Anime spines prefer the original title (usually Japanese) when present. */
export function spineTitle(item: ShelfItem): string {
  return item.originalTitle && item.format !== 'novel' && item.format !== 'movie' && item.format !== 'tv' ? item.originalTitle : item.title
}

/** Fields to change when moving an item to another status (start / done dates). */
export function statusChanges(item: ShelfItem, status: ShelfStatus, today: DateKey): ShelfItemChanges {
  if (status === 'want') return { status, startedOn: null, finishedOn: null }
  if (status === 'active') return { status, startedOn: item.startedOn ?? today, finishedOn: null }
  return {
    status,
    startedOn: item.startedOn ?? today,
    finishedOn: today,
    ...(item.total > 0 ? { current: item.total } : {}),
  }
}

/** Short date label; the year is shown only if not the current one. */
export function shortDate(key: DateKey): string {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const sameYear = year === new Date().getFullYear()
  return date.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Average of the rated items, or null if none are rated. */
export function averageRating(items: readonly ShelfItem[]): number | null {
  const rated = items.filter((item) => item.rating > 0)
  if (rated.length === 0) return null
  return rated.reduce((sum, item) => sum + item.rating, 0) / rated.length
}

/** Group items of the same series side by side (keeps the order of the first item in the series). */
export function groupBySeries(items: readonly ShelfItem[]): ShelfItem[][] {
  const groups: ShelfItem[][] = []
  const bySeries = new Map<string, ShelfItem[]>()
  for (const item of items) {
    const key = item.series.trim().toLowerCase()
    const existing = key ? bySeries.get(key) : undefined
    if (existing) {
      existing.push(item)
      continue
    }
    const group = [item]
    groups.push(group)
    if (key) bySeries.set(key, group)
  }
  return groups
}
