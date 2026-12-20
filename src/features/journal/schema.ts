import { z } from 'zod'
import { isValidDateKey } from '../../core/dateKey'
import { SCORE_MAX, SCORE_MIN } from './mood'

/** Maximum number of tomorrow tasks per day. */
export const MAX_TASKS = 30
/** Maximum length of one task. */
export const MAX_TASK_LENGTH = 200

/** Allowed task statuses. */
export const taskStatusSchema = z.enum(['open', 'done', 'missed'])

const isoTimestamp = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid timestamp')

const songSchema = z.object({
  title: z.string().trim().min(1, 'Song title cannot be empty'),
  artist: z.string().trim(),
})

/** Validates a mood (emoji and score). */
export const moodSchema = z.object({
  emoji: z.string().min(1, 'Missing mood emote'),
  score: z
    .number()
    .int('Score must be a whole number')
    .min(SCORE_MIN, `Score must be between ${SCORE_MIN} and ${SCORE_MAX}`)
    .max(SCORE_MAX, `Score must be between ${SCORE_MIN} and ${SCORE_MAX}`),
})

/** Validates a full stored journal entry. */
export const journalEntrySchema = z.object({
  date: z.string().refine(isValidDateKey, 'Date must be a real date in YYYY-MM-DD format'),
  text: z.string(),
  mood: moodSchema,
  songs: z.array(songSchema),
  // Old backups (before tomorrow tasks existed) lack this key, so default to empty.
  tasks: z
    .array(z.object({ text: z.string().trim().min(1, 'Task cannot be empty').max(MAX_TASK_LENGTH), status: taskStatusSchema }))
    .max(MAX_TASKS)
    .default([]),
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
})

/**
 * User-submitted part when saving a day. Songs without a title are accepted here
 * and dropped on save, unlike backup files (where songs must be valid from the start).
 */
export const draftSchema = z.object({
  text: z.string(),
  mood: moodSchema,
  songs: z.array(z.object({ title: z.string(), artist: z.string() })),
  // Empty tasks are accepted here and dropped on save, like untitled songs.
  tasks: z.array(z.object({ text: z.string().max(MAX_TASK_LENGTH), status: taskStatusSchema })).max(MAX_TASKS),
  checks: z.array(taskStatusSchema).max(MAX_TASKS).optional(),
})
