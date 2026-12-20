/** Storage for the Shelf tab: books, films and anime with progress and ratings. */
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { MAX_SHELF_ITEMS, normalizeFormat } from '../src/features/shelf/schema'
import type { NewShelfItem, ShelfFormat, ShelfImportResult, ShelfItem, ShelfItemChanges, ShelfKind, ShelfStatus } from '../src/features/shelf/types'
import { transaction } from './db'
import { LimitError } from './dailyStore'

/** Raw `shelf_item` table row. */
interface Row {
  id: string
  position: number
  kind: ShelfKind
  format: ShelfFormat
  title: string
  creator: string
  original_title: string
  series: string
  status: ShelfStatus
  rating: number
  note: string
  current: number
  total: number
  paperback: number
  started_on: string | null
  finished_on: string | null
}

/** Column list shared by the shelf queries. */
const COLUMNS =
  'id, position, kind, format, title, creator, original_title, series, status, rating, note, current, total, paperback, started_on, finished_on'

/** Maps a DB row to a ShelfItem. */
function toItem(row: Row): ShelfItem {
  return {
    id: row.id,
    position: row.position,
    kind: row.kind,
    format: row.format,
    title: row.title,
    creator: row.creator,
    originalTitle: row.original_title,
    series: row.series,
    status: row.status,
    rating: row.rating,
    note: row.note,
    current: row.current,
    total: row.total,
    paperback: row.paperback === 1,
    startedOn: row.started_on,
    finishedOn: row.finished_on,
  }
}

/** Storage for the Shelf tab: books, films and anime. */
export function createShelfStore(db: DatabaseSync) {
  const selectAll = db.prepare(`SELECT ${COLUMNS} FROM shelf_item ORDER BY position, id`)
  const selectOne = db.prepare(`SELECT ${COLUMNS} FROM shelf_item WHERE id = ?`)
  const countAll = db.prepare('SELECT COUNT(*) AS n FROM shelf_item')
  const maxPosition = db.prepare('SELECT COALESCE(MAX(position), -1) AS p FROM shelf_item')
  const insert = db.prepare(
    `INSERT INTO shelf_item (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const update = db.prepare(
    `UPDATE shelf_item SET position = ?, kind = ?, format = ?, title = ?, creator = ?, original_title = ?, series = ?, status = ?, rating = ?,
       note = ?, current = ?, total = ?, paperback = ?, started_on = ?, finished_on = ? WHERE id = ?`,
  )
  const remove = db.prepare('DELETE FROM shelf_item WHERE id = ?')

  const n = (statement: ReturnType<DatabaseSync['prepare']>): number => (statement.get() as unknown as { n: number }).n

  /** Inserts a normalized item row at the given position. */
  function insertItem(id: string, position: number, item: ShelfItem | (NewShelfItem & Record<string, unknown>)) {
    insert.run(
      id,
      position,
      item.kind,
      normalizeFormat(item.kind, item.format ?? ''),
      item.title.trim(),
      (item.creator ?? '').trim(),
      (item.originalTitle ?? '').trim(),
      (item.series ?? '').trim(),
      item.status,
      item.rating ?? 0,
      (item.note ?? '').trim(),
      item.current ?? 0,
      item.total ?? 0,
      item.paperback && normalizeFormat(item.kind, item.format ?? '') === 'novel' ? 1 : 0,
      item.startedOn ?? null,
      item.status === 'want' ? null : (item.finishedOn ?? null),
    )
  }

  return {
    /** Number of shelf items. */
    count(): number {
      return n(countAll)
    },

    /** All items in shelf order. */
    list(): ShelfItem[] {
      return (selectAll.all() as unknown as Row[]).map(toItem)
    },

    /** Adds an item at the end of the shelf (limit enforced). */
    add(item: NewShelfItem): ShelfItem {
      return transaction(db, () => {
        if (n(countAll) >= MAX_SHELF_ITEMS) throw new LimitError(`Your shelf can hold at most ${MAX_SHELF_ITEMS} items.`)
        const id = randomUUID()
        insertItem(id, (maxPosition.get() as unknown as { p: number }).p + 1, item as NewShelfItem & Record<string, unknown>)
        return toItem(selectOne.get(id) as unknown as Row)
      })
    },

    /** Changing status moves the item to the end of the shelf, so the newest sits on the right. */
    change(id: string, changes: ShelfItemChanges): ShelfItem | null {
      return transaction(db, () => {
        const row = selectOne.get(id) as unknown as Row | undefined
        if (!row) return null
        const current = toItem(row)
        const next = { ...current, ...changes }
        const moved = changes.status !== undefined && changes.status !== current.status
        const position = moved ? (maxPosition.get() as unknown as { p: number }).p + 1 : current.position
        update.run(
          position,
          next.kind,
          normalizeFormat(next.kind, next.format),
          next.title.trim(),
          next.creator.trim(),
          next.originalTitle.trim(),
          next.series.trim(),
          next.status,
          next.rating,
          next.note.trim(),
          next.current,
          next.total,
          next.paperback && normalizeFormat(next.kind, next.format) === 'novel' ? 1 : 0,
          next.startedOn,
          next.status === 'want' ? null : next.finishedOn,
          id,
        )
        return toItem(selectOne.get(id) as unknown as Row)
      })
    },

    /** Deletes an item; `false` if it does not exist. */
    delete(id: string): boolean {
      return remove.run(id).changes > 0
    },

    /** Merges from a backup: known ids are kept, only missing items are added. */
    importItems(items: ShelfItem[]): ShelfImportResult {
      let shelfAdded = 0
      transaction(db, () => {
        for (const item of items) {
          if (selectOne.get(item.id)) continue
          if (n(countAll) >= MAX_SHELF_ITEMS) throw new LimitError(`Your shelf can hold at most ${MAX_SHELF_ITEMS} items.`)
          insertItem(item.id, item.position, item)
          shelfAdded++
        }
      })
      return { shelfAdded }
    },
  }
}

/** Type of the object returned by `createShelfStore`. */
export type ShelfStore = ReturnType<typeof createShelfStore>
