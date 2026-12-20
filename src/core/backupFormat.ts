import { z } from 'zod'
import { toDateKey } from './dateKey'
import { goalSchema, routineLogSchema, routineSchema, sideQuestSchema } from '../features/daily/schema'
import { journalEntrySchema } from '../features/journal/schema'
import { starSchema } from '../features/stars/schema'
import { shelfItemSchema, upgradeLegacyShelfItem } from '../features/shelf/schema'

/**
 * Backup file format, shared by the UI (validates before upload) and the server (validates on receipt).
 * Contains no data-access code.
 */

/** Bump when the backup format changes, and add a conversion step in `parseBackup`. */
export const BACKUP_SCHEMA_VERSION = 1

/** Identifier written into backup files to recognize them. */
export const APP_ID = 'superapp'

/** Minimal header every backup must have: app id and schema version. */
const envelopeSchema = z.object({
  app: z.literal(APP_ID),
  schemaVersion: z.number().int().min(1),
})

/** Full backup schema. */
const backupSchema = envelopeSchema.extend({
  exportedAt: z.string(),
  // Each new module adds a key here.
  journal: z.array(journalEntrySchema),
  // Older backups (before the Daily tab) lack these keys.
  routines: z.array(routineSchema).default([]),
  routineLogs: z.array(routineLogSchema).default([]),
  goals: z.array(goalSchema).default([]),
  sideQuests: z.array(sideQuestSchema).default([]),
  // Older backups use film / movie / series / anime kinds; now only Book and Film exist.
  shelf: z.array(z.preprocess(upgradeLegacyShelfItem, shelfItemSchema)).default([]),
  // Older backups (before the Stars tab) lack this key.
  stars: z.array(starSchema).default([]),
})

/** A validated backup file. */
export type Backup = z.infer<typeof backupSchema>

/** A backup file could not be read or is invalid. */
export class BackupError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupError'
  }
}

/** Default backup file name for a date, e.g. `superapp-2026-11-08.json`. */
export function backupFileName(now: Date = new Date()): string {
  return `superapp-${toDateKey(now)}.json`
}

/** Condenses a Zod error to one phrase: the first issue message plus its path. */
export function describeIssue(error: z.ZodError): string {
  const issue = error.issues.at(0)
  if (!issue) return 'invalid data'
  const where = issue.path.length > 0 ? ` (${issue.path.join('.')})` : ''
  return `${issue.message}${where}`
}

/** Parses and validates backup file text. Throws `BackupError` with a readable message. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('This file is not valid JSON.')
  }

  const envelope = envelopeSchema.safeParse(raw)
  if (!envelope.success) {
    throw new BackupError(`This file is not a superapp backup: ${describeIssue(envelope.error)}.`)
  }
  if (envelope.data.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new BackupError('This backup was made by a newer version of the app. Update the app before importing it.')
  }

  const result = backupSchema.safeParse(raw)
  if (!result.success) {
    throw new BackupError(`This backup contains invalid data: ${describeIssue(result.error)}.`)
  }
  return result.data
}
