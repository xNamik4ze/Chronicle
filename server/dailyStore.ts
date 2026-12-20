/** Storage for the Daily tab: routines, time logs, long-term goals and side quests. */
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { DateKey } from '../src/core/dateKey'
import { MAX_GOALS, MAX_QUESTS_PER_DAY, MAX_ROUTINES } from '../src/features/daily/schema'
import type {
  DailyImportResult,
  Goal,
  GoalStatus,
  Routine,
  RoutineChanges,
  RoutineLog,
  SideQuest,
} from '../src/features/daily/types'
import { transaction } from './db'

/** Raw `routine` table row. */
interface RoutineRow {
  id: string
  name: string
  position: number
  created_on: string
  end_on: string | null
}

/** Raw `routine_log` table row. */
interface LogRow {
  routine_id: string
  date: string
  seconds: number
}

/** Raw `goal` table row. */
interface GoalRow {
  id: string
  title: string
  status: GoalStatus
  position: number
  closed_on: string | null
}

/** Raw `side_quest` table row. */
interface QuestRow {
  id: string
  date: string
  text: string
  position: number
}

/** A count limit was hit (routines, goals, or side quests in one day). */
export class LimitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LimitError'
  }
}

/** The end date is before the start date. */
export class RoutineRangeError extends Error {
  constructor() {
    super('End date cannot be before the start date.')
    this.name = 'RoutineRangeError'
  }
}

const ROUTINE_COLUMNS = 'id, name, position, created_on, end_on'

function toRoutine(row: RoutineRow): Routine {
  return { id: row.id, name: row.name, position: row.position, startOn: row.created_on, endOn: row.end_on }
}

function toLog(row: LogRow): RoutineLog {
  return { routineId: row.routine_id, date: row.date, seconds: row.seconds }
}

function toGoal(row: GoalRow): Goal {
  return { id: row.id, title: row.title, status: row.status, position: row.position, closedOn: row.closed_on }
}

function toQuest(row: QuestRow): SideQuest {
  return { id: row.id, date: row.date, text: row.text, position: row.position }
}

/** Storage for the Daily tab: routines with daily time logs, long-term goals, and side quests. */
export function createDailyStore(db: DatabaseSync) {
  // --- routine
  const selectRoutines = db.prepare(`SELECT ${ROUTINE_COLUMNS} FROM routine ORDER BY position, created_on, id`)
  const selectRoutine = db.prepare(`SELECT ${ROUTINE_COLUMNS} FROM routine WHERE id = ?`)
  const countRoutines = db.prepare('SELECT COUNT(*) AS n FROM routine')
  const maxRoutinePosition = db.prepare('SELECT COALESCE(MAX(position), -1) AS p FROM routine')
  const insertRoutine = db.prepare('INSERT INTO routine (id, name, position, created_on, end_on) VALUES (?, ?, ?, ?, ?)')
  const updateRoutine = db.prepare('UPDATE routine SET name = ?, created_on = ?, end_on = ? WHERE id = ?')
  const deleteRoutine = db.prepare('DELETE FROM routine WHERE id = ?')

  // --- time logs
  const selectAllLogs = db.prepare('SELECT routine_id, date, seconds FROM routine_log ORDER BY date, routine_id')
  const selectLogsBetween = db.prepare(
    'SELECT routine_id, date, seconds FROM routine_log WHERE date BETWEEN ? AND ? ORDER BY date, routine_id',
  )
  const upsertLog = db.prepare(
    `INSERT INTO routine_log (routine_id, date, seconds) VALUES (?, ?, ?)
     ON CONFLICT (routine_id, date) DO UPDATE SET seconds = excluded.seconds`,
  )
  const deleteLog = db.prepare('DELETE FROM routine_log WHERE routine_id = ? AND date = ?')
  const selectLog = db.prepare('SELECT 1 FROM routine_log WHERE routine_id = ? AND date = ?')

  // --- goals
  const selectGoals = db.prepare('SELECT id, title, status, position, closed_on FROM goal ORDER BY position, id')
  const selectGoal = db.prepare('SELECT id, title, status, position, closed_on FROM goal WHERE id = ?')
  const countGoals = db.prepare('SELECT COUNT(*) AS n FROM goal')
  const maxGoalPosition = db.prepare('SELECT COALESCE(MAX(position), -1) AS p FROM goal')
  const insertGoal = db.prepare('INSERT INTO goal (id, title, status, position, closed_on) VALUES (?, ?, ?, ?, ?)')
  const updateGoal = db.prepare('UPDATE goal SET title = ?, status = ?, closed_on = ? WHERE id = ?')
  const deleteGoal = db.prepare('DELETE FROM goal WHERE id = ?')

  // --- side quests
  const selectQuestsOn = db.prepare('SELECT id, date, text, position FROM side_quest WHERE date = ? ORDER BY position, id')
  const selectAllQuests = db.prepare('SELECT id, date, text, position FROM side_quest ORDER BY date, position, id')
  const selectQuest = db.prepare('SELECT id, date, text, position FROM side_quest WHERE id = ?')
  const countQuestsOn = db.prepare('SELECT COUNT(*) AS n FROM side_quest WHERE date = ?')
  const maxQuestPosition = db.prepare('SELECT COALESCE(MAX(position), -1) AS p FROM side_quest WHERE date = ?')
  const insertQuest = db.prepare('INSERT INTO side_quest (id, date, text, position) VALUES (?, ?, ?, ?)')
  const updateQuest = db.prepare('UPDATE side_quest SET text = ? WHERE id = ?')
  const deleteQuest = db.prepare('DELETE FROM side_quest WHERE id = ?')

  const count = (statement: ReturnType<typeof db.prepare>, ...params: string[]): number =>
    (statement.get(...params) as unknown as { n: number }).n

  return {
    listRoutines(): Routine[] {
      return (selectRoutines.all() as unknown as RoutineRow[]).map(toRoutine)
    },

    routineCount(): number {
      return count(countRoutines)
    },

    addRoutine(name: string, startOn: DateKey, endOn: DateKey | null): Routine {
      if (endOn !== null && endOn < startOn) throw new RoutineRangeError()
      return transaction(db, () => {
        if (count(countRoutines) >= MAX_ROUTINES) throw new LimitError(`You can have at most ${MAX_ROUTINES} routines.`)
        const position = (maxRoutinePosition.get() as unknown as { p: number }).p + 1
        const id = randomUUID()
        insertRoutine.run(id, name.trim(), position, startOn, endOn)
        return toRoutine(selectRoutine.get(id) as unknown as RoutineRow)
      })
    },

    /** Edits the name and/or active range. `null` means no such routine. Logged time is untouched. */
    changeRoutine(id: string, changes: RoutineChanges): Routine | null {
      return transaction(db, () => {
        const row = selectRoutine.get(id) as unknown as RoutineRow | undefined
        if (!row) return null
        const name = changes.name === undefined ? row.name : changes.name.trim()
        const startOn = changes.startOn ?? row.created_on
        const endOn = changes.endOn === undefined ? row.end_on : changes.endOn
        if (endOn !== null && endOn < startOn) throw new RoutineRangeError()
        updateRoutine.run(name, startOn, endOn, id)
        return toRoutine(selectRoutine.get(id) as unknown as RoutineRow)
      })
    },

    /** Deletes a routine and all its logged time. Returns `false` if it does not exist. */
    removeRoutine(id: string): boolean {
      return deleteRoutine.run(id).changes > 0
    },

    listLogs(range?: { from: DateKey; to: DateKey }): RoutineLog[] {
      const rows = range ? selectLogsBetween.all(range.from, range.to) : selectAllLogs.all()
      return (rows as unknown as LogRow[]).map(toLog)
    },

    /** Sets a routine's time for a day; 0 deletes it. Returns `false` if the routine does not exist. */
    setLog(routineId: string, date: DateKey, seconds: number): boolean {
      if (!selectRoutine.get(routineId)) return false
      if (seconds === 0) deleteLog.run(routineId, date)
      else upsertLog.run(routineId, date, seconds)
      return true
    },

    listGoals(): Goal[] {
      return (selectGoals.all() as unknown as GoalRow[]).map(toGoal)
    },

    addGoal(title: string): Goal {
      return transaction(db, () => {
        if (count(countGoals) >= MAX_GOALS) throw new LimitError(`You can have at most ${MAX_GOALS} goals.`)
        const position = (maxGoalPosition.get() as unknown as { p: number }).p + 1
        const id = randomUUID()
        insertGoal.run(id, title.trim(), 'ongoing', position, null)
        return toGoal(selectGoal.get(id) as unknown as GoalRow)
      })
    },

    changeGoal(id: string, changes: { title?: string; status?: GoalStatus; closedOn?: string | null }): Goal | null {
      const row = selectGoal.get(id) as unknown as GoalRow | undefined
      if (!row) return null
      const status = changes.status ?? row.status
      // Closing a goal records the close date; reopening (ongoing) clears it. Renaming leaves it alone.
      const statusChanged = changes.status !== undefined && changes.status !== row.status
      const closedOn = status === 'ongoing' ? null : statusChanged ? (changes.closedOn ?? null) : row.closed_on
      updateGoal.run(changes.title === undefined ? row.title : changes.title.trim(), status, closedOn, id)
      return toGoal(selectGoal.get(id) as unknown as GoalRow)
    },

    removeGoal(id: string): boolean {
      return deleteGoal.run(id).changes > 0
    },

    listQuests(date: DateKey): SideQuest[] {
      return (selectQuestsOn.all(date) as unknown as QuestRow[]).map(toQuest)
    },

    addQuest(date: DateKey, text: string): SideQuest {
      return transaction(db, () => {
        if (count(countQuestsOn, date) >= MAX_QUESTS_PER_DAY) {
          throw new LimitError(`You can add at most ${MAX_QUESTS_PER_DAY} side quests per day.`)
        }
        const position = (maxQuestPosition.get(date) as unknown as { p: number }).p + 1
        const id = randomUUID()
        insertQuest.run(id, date, text.trim(), position)
        return toQuest(selectQuest.get(id) as unknown as QuestRow)
      })
    },

    changeQuest(id: string, text: string): SideQuest | null {
      if (updateQuest.run(text.trim(), id).changes === 0) return null
      return toQuest(selectQuest.get(id) as unknown as QuestRow)
    },

    removeQuest(id: string): boolean {
      return deleteQuest.run(id).changes > 0
    },

    allGoals(): Goal[] {
      return this.listGoals()
    },

    allQuests(): SideQuest[] {
      return (selectAllQuests.all() as unknown as QuestRow[]).map(toQuest)
    },

    /**
     * Merges backup data without deleting or changing anything existing: known ids and existing
     * day logs are kept, only missing items are added. All-or-nothing.
     */
    importDaily(data: { routines: Routine[]; logs: RoutineLog[]; goals: Goal[]; quests: SideQuest[] }): DailyImportResult {
      const result: DailyImportResult = { routinesAdded: 0, logsAdded: 0, goalsAdded: 0, questsAdded: 0 }
      transaction(db, () => {
        for (const routine of data.routines) {
          if (selectRoutine.get(routine.id)) continue
          if (count(countRoutines) >= MAX_ROUTINES) throw new LimitError(`You can have at most ${MAX_ROUTINES} routines.`)
          insertRoutine.run(routine.id, routine.name.trim(), routine.position, routine.startOn, routine.endOn)
          result.routinesAdded++
        }
        for (const log of data.logs) {
          // Skip logs whose routine is missing here (and not in the file).
          if (!selectRoutine.get(log.routineId) || selectLog.get(log.routineId, log.date)) continue
          upsertLog.run(log.routineId, log.date, log.seconds)
          result.logsAdded++
        }
        for (const goal of data.goals) {
          if (selectGoal.get(goal.id)) continue
          if (count(countGoals) >= MAX_GOALS) throw new LimitError(`You can have at most ${MAX_GOALS} goals.`)
          insertGoal.run(goal.id, goal.title.trim(), goal.status, goal.position, goal.status === 'ongoing' ? null : goal.closedOn)
          result.goalsAdded++
        }
        for (const quest of data.quests) {
          if (selectQuest.get(quest.id)) continue
          if (count(countQuestsOn, quest.date) >= MAX_QUESTS_PER_DAY) continue
          insertQuest.run(quest.id, quest.date, quest.text.trim(), quest.position)
          result.questsAdded++
        }
      })
      return result
    },
  }
}

/** Type of the object returned by `createDailyStore`. */
export type DailyStore = ReturnType<typeof createDailyStore>
