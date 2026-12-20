import type { z } from 'zod'
import type { newStarSchema, starSchema } from './schema'

/** A folded paper star holding one reason to keep going. */
export type Star = z.infer<typeof starSchema>
/** Request body for folding a new star. */
export type NewStar = z.infer<typeof newStarSchema>

/** Result of importing stars from a backup. */
export interface StarImportResult {
  starsAdded: number
}
