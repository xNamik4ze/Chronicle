/** Storage for the Stars tab: short reasons to keep going, shown as paper stars. */
import { randomInt, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { toDateKey } from '../src/core/dateKey'
import { MAX_STARS, PAPER_KINDS } from '../src/features/stars/schema'
import type { NewStar, Star, StarImportResult } from '../src/features/stars/types'
import { transaction } from './db'
import { LimitError } from './dailyStore'

/** Raw `star` table row. */
interface Row {
  id: string
  text: string
  created_on: string
  paper: number
  tilt: number
  size: number
  opened: number
}

const COLUMNS = 'id, text, created_on, paper, tilt, size, opened'

function toStar(row: Row): Star {
  return { id: row.id, text: row.text, createdOn: row.created_on, paper: row.paper, tilt: row.tilt, size: row.size, opened: row.opened }
}

/** Storage for the Stars tab: reasons to keep going, folded as paper stars. */
export function createStarStore(db: DatabaseSync) {
  const selectAll = db.prepare(`SELECT ${COLUMNS} FROM star ORDER BY created_on, rowid`)
  const selectOne = db.prepare(`SELECT ${COLUMNS} FROM star WHERE id = ?`)
  const countAll = db.prepare('SELECT COUNT(*) AS n FROM star')
  const insert = db.prepare(`INSERT INTO star (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`)
  const bump = db.prepare('UPDATE star SET opened = opened + 1 WHERE id = ?')
  const remove = db.prepare('DELETE FROM star WHERE id = ?')

  const total = (): number => (countAll.get() as unknown as { n: number }).n

  return {
    /** All stars, oldest first. */
    list(): Star[] {
      return (selectAll.all() as unknown as Row[]).map(toStar)
    },

    /** Folds a new star; paper, tilt and size are chosen at random. */
    add(star: NewStar, now: Date = new Date()): Star {
      return transaction(db, () => {
        if (total() >= MAX_STARS) throw new LimitError(`Your jar can hold at most ${MAX_STARS} stars.`)
        const id = randomUUID()
        insert.run(id, star.text.trim(), toDateKey(now), randomInt(PAPER_KINDS), randomInt(360), randomInt(101), 0)
        return toStar(selectOne.get(id) as unknown as Row)
      })
    },

    /** Counts one reading; `null` if the star does not exist. */
    open(id: string): Star | null {
      return transaction(db, () => {
        if (bump.run(id).changes === 0) return null
        return toStar(selectOne.get(id) as unknown as Row)
      })
    },

    /** Deletes a star; `false` if it does not exist. */
    delete(id: string): boolean {
      return remove.run(id).changes > 0
    },

    /** Merges from a backup: known ids are kept, only missing stars are added. */
    importStars(stars: Star[]): StarImportResult {
      let starsAdded = 0
      transaction(db, () => {
        for (const star of stars) {
          if (selectOne.get(star.id)) continue
          if (total() >= MAX_STARS) throw new LimitError(`Your jar can hold at most ${MAX_STARS} stars.`)
          insert.run(star.id, star.text, star.createdOn, star.paper, star.tilt, star.size, star.opened)
          starsAdded++
        }
      })
      return { starsAdded }
    },
  }
}

/** Type of the object returned by `createStarStore`. */
export type StarStore = ReturnType<typeof createStarStore>
