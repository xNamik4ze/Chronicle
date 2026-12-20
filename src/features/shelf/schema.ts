import { z } from 'zod'
import { isValidDateKey } from '../../core/dateKey'

/** Limits for shelf items. */
export const MAX_SHELF_ITEMS = 500
export const MAX_TITLE = 120
export const MAX_CREATOR = 80
export const MAX_NOTE = 200
export const MAX_PROGRESS = 99_999

const dateKey = z.string().refine(isValidDateKey, 'Date must be a real date in YYYY-MM-DD format')
const title = z.string().trim().min(1, 'Title cannot be empty').max(MAX_TITLE, 'Title is too long')
const creator = z.string().trim().max(MAX_CREATOR, 'Name is too long')
const note = z.string().trim().max(MAX_NOTE, 'Note is too long')
const count = z.number().int().min(0).max(MAX_PROGRESS)

/** Item kind: book or film. */
export const kindSchema = z.enum(['book', 'film'])
/** Book has formats novel / lightnovel / manga; Film has movie / tv (series) / anime. */
export const formatSchema = z.enum(['novel', 'lightnovel', 'manga', 'movie', 'tv', 'anime'])
/** Item status: want, active or done. */
export const statusSchema = z.enum(['want', 'active', 'done'])

const base = {
  kind: kindSchema,
  format: formatSchema,
  title,
  creator,
  originalTitle: creator,
  series: creator,
  status: statusSchema,
  /** 0 means unrated. */
  rating: z.number().int().min(0).max(5),
  note,
  current: count,
  total: count,
  paperback: z.boolean(),
  startedOn: dateKey.nullable(),
  finishedOn: dateKey.nullable(),
}

/** Fields the user does not enter when adding an item take these defaults. */
const fields = {
  ...base,
  creator: base.creator.default(''),
  format: base.format.optional(),
  originalTitle: base.originalTitle.default(''),
  series: base.series.default(''),
  rating: base.rating.default(0),
  note: base.note.default(''),
  current: base.current.default(0),
  total: base.total.default(0),
  paperback: base.paperback.default(false),
  startedOn: base.startedOn.default(null),
  finishedOn: base.finishedOn.default(null),
}

/** A stored shelf item. */
export const shelfItemSchema = z.object({
  id: z.string().min(1).max(64),
  position: z.number().int().min(0),
  ...fields,
})

/** Input for creating a shelf item. */
export const newShelfItemSchema = z.object(fields)

// No `fields`: defaults would override fields an update request does not mention.
export const updateShelfItemSchema = z
  .object(base)
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to change')

/** Kind value type. */
export type ShelfKindValue = z.infer<typeof kindSchema>
export type ShelfFormatValue = z.infer<typeof formatSchema>

/** Valid formats per kind; invalid or missing falls back to the default (book: novel, film: movie). */
export function normalizeFormat(kind: ShelfKindValue, format: string | undefined): ShelfFormatValue {
  if (kind === 'book') return format === 'manga' || format === 'lightnovel' ? format : 'novel'
  return format === 'tv' || format === 'anime' ? format : 'movie'
}

/** Old backups (v36, v37) use kinds film / movie / series / anime; map them to Book and Film. */
export function upgradeLegacyShelfItem(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || !('kind' in raw)) return raw
  const item = raw as { kind: unknown; format?: unknown }
  switch (item.kind) {
    case 'film':
      return { ...item, format: item.format === 'animemovie' ? 'anime' : (item.format ?? 'movie') }
    case 'movie':
      return { ...item, kind: 'film', format: 'movie' }
    case 'series':
      return { ...item, kind: 'film', format: 'tv' }
    case 'anime':
      return { ...item, kind: 'film', format: 'anime' }
    default:
      return raw
  }
}
