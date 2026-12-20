import { SHAPE_LABEL, shapeOf } from './look'
import type { ShelfItem } from './types'

/** True when the item matches a free-text query: title, original title, creator, series, note or format. */
export function matchesQuery(item: ShelfItem, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return false
  const haystack = [item.title, item.originalTitle, item.creator, item.series, item.note, SHAPE_LABEL[shapeOf(item)]].join('\n').toLowerCase()
  return needle.split(/\s+/).every((word) => haystack.includes(word))
}

/** Ids of the items tied to `selected` by the same series or the same creator (the selected one included). */
export function relatedIds(items: readonly ShelfItem[], selected: ShelfItem): string[] {
  const series = selected.series.trim().toLowerCase()
  const creator = selected.creator.trim().toLowerCase()
  return items
    .filter((item) => item.id === selected.id || (series !== '' && item.series.trim().toLowerCase() === series) || (creator !== '' && item.creator.trim().toLowerCase() === creator))
    .map((item) => item.id)
}
