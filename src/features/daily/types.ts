import type { DateKey } from '../../core/dateKey'

/**
 * A daily habit, measured by the time you log for each day.
 * Has an active period: `startOn` to `endOn` inclusive, or open-ended when `endOn` is `null`.
 * Outside it the routine is hidden and not counted in completion rate; logged time is kept.
 */
export interface Routine {
  /** Random id, stable across machines for merging backups. */
  id: string
  name: string
  /** Display order in the list, from 0. */
  position: number
  startOn: DateKey
  endOn: DateKey | null
}

/** Time done for a routine on a day. A day with no row means not done. */
export interface RoutineLog {
  routineId: string
  date: DateKey
  /** 1 to 86,400. Setting 0 deletes the row. */
  seconds: number
}

/** Partial routine edit. `endOn: null` sets it open-ended. */
export interface RoutineChanges {
  name?: string
  startOn?: DateKey
  endOn?: DateKey | null
}

/** Status of a goal. */
export type GoalStatus = 'ongoing' | 'success' | 'failed'

/** Long-term goal: stays `ongoing` until you change it to `success` or `failed`. */
export interface Goal {
  id: string
  title: string
  status: GoalStatus
  position: number
  /** Close date (success/failed); null while on going. Once closed it shows only until the end of this day. */
  closedOn: DateKey | null
}

/** Something done outside routines on a day. Log only; does not affect stats. */
export interface SideQuest {
  id: string
  date: DateKey
  text: string
  position: number
}

/** Counts of records added when importing a Daily backup. */
export interface DailyImportResult {
  routinesAdded: number
  logsAdded: number
  goalsAdded: number
  questsAdded: number
}
