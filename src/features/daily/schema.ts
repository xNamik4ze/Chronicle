import { z } from 'zod'
import { isValidDateKey } from '../../core/dateKey'

/** Limits for routines, goals and side quests. */
export const MAX_ROUTINES = 30
export const MAX_ROUTINE_NAME = 60
/** A routine can log at most 24 hours in a day. */
export const MAX_SECONDS = 86_400
export const MAX_GOALS = 50
export const MAX_GOAL_TITLE = 120
export const MAX_QUESTS_PER_DAY = 30
export const MAX_QUEST_TEXT = 200

const dateKey = z.string().refine(isValidDateKey, 'Date must be a real date in YYYY-MM-DD format')
const routineName = z.string().trim().min(1, 'Name cannot be empty').max(MAX_ROUTINE_NAME, 'Name is too long')
const goalTitle = z.string().trim().min(1, 'Title cannot be empty').max(MAX_GOAL_TITLE, 'Title is too long')
const questText = z.string().trim().min(1, 'Text cannot be empty').max(MAX_QUEST_TEXT, 'Text is too long')
/** Allowed goal statuses. */
export const goalStatusSchema = z.enum(['ongoing', 'success', 'failed'])

const END_BEFORE_START = 'End date cannot be before the start date'

function endNotBeforeStart(value: { startOn: string; endOn: string | null }): boolean {
  return value.endOn === null || value.endOn >= value.startOn
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Old backups call the start date `createdOn` and have no `endOn`. */
function upgradeLegacyRoutine(raw: unknown): unknown {
  if (isRecord(raw) && raw.startOn === undefined && raw.createdOn !== undefined) {
    return { ...raw, startOn: raw.createdOn }
  }
  return raw
}

/** A stored routine (accepts old backup shape). */
export const routineSchema = z.preprocess(
  upgradeLegacyRoutine,
  z
    .object({
      id: z.string().min(1).max(64),
      name: routineName,
      position: z.number().int().min(0),
      startOn: dateKey,
      endOn: dateKey.nullable().default(null),
    })
    .refine(endNotBeforeStart, END_BEFORE_START),
)

/** Time logged for a routine on a day. */
export const routineLogSchema = z.object({
  routineId: z.string().min(1).max(64),
  date: dateKey,
  seconds: z.number().int().min(1).max(MAX_SECONDS),
})

/** Input for creating a routine. */
export const newRoutineSchema = z
  .object({ name: routineName, startOn: dateKey, endOn: dateKey.nullable().default(null) })
  .refine(endNotBeforeStart, END_BEFORE_START)

/** Partial update. Start/end ordering is checked on the server, on the value merged with existing data. */
export const updateRoutineSchema = z
  .object({ name: routineName.optional(), startOn: dateKey.optional(), endOn: dateKey.nullable().optional() })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to change')

/** Input for setting the seconds logged. */
export const setLogSchema = z.object({ seconds: z.number().int().min(0).max(MAX_SECONDS) })

/** A stored goal. */
export const goalSchema = z.object({
  id: z.string().min(1).max(64),
  title: goalTitle,
  status: goalStatusSchema,
  position: z.number().int().min(0),
  closedOn: dateKey.nullable().default(null),
})
/** Input for creating a goal. */
export const newGoalSchema = z.object({ title: goalTitle })
/** Input for editing a goal. */
export const updateGoalSchema = z
  .object({ title: goalTitle.optional(), status: goalStatusSchema.optional(), closedOn: dateKey.nullable().optional() })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to change')

/** A stored side quest. */
export const sideQuestSchema = z.object({
  id: z.string().min(1).max(64),
  date: dateKey,
  text: questText,
  position: z.number().int().min(0),
})
/** Input for creating a side quest. */
export const newSideQuestSchema = z.object({ date: dateKey, text: questText })
/** Input for editing a side quest. */
export const updateSideQuestSchema = z.object({ text: questText })
