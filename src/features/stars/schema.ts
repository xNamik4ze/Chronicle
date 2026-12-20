import { z } from 'zod'
import { isValidDateKey } from '../../core/dateKey'

/** Limits for paper stars. */
export const MAX_STARS = 300
export const MAX_REASON = 140
/** Number of paper kinds (parchment, bronze, indigo, smoky purple, rice paper). */
export const PAPER_KINDS = 5

const dateKey = z.string().refine(isValidDateKey, 'Date must be a real date in YYYY-MM-DD format')

/** Text the user writes when folding a new star. */
export const newStarSchema = z.object({
  text: z.string().trim().min(1, 'Write a reason first').max(MAX_REASON, 'That reason is too long'),
})

/** One stored star, as in backups and API responses. */
export const starSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(MAX_REASON),
  createdOn: dateKey,
  /** Paper kind 0..4. */
  paper: z.number().int().min(0).max(PAPER_KINDS - 1),
  /** Tilt in degrees, 0..359. */
  tilt: z.number().int().min(0).max(359),
  /** Size jitter 0..100 (mapped to pixels by the UI). */
  size: z.number().int().min(0).max(100),
  /** How many times the star has been opened. */
  opened: z.number().int().min(0).max(1_000_000),
})
