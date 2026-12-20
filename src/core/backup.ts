import type { BackupImportResult } from '../features/journal/types'
import { apiFetch } from './api'
import type { Backup } from './backupFormat'
import { notifyDataChanged } from './query'

/** Fetches all server data in backup-file format. */
export function createBackup(): Promise<Backup> {
  return apiFetch<Backup>('/api/backup')
}

/** Merges a validated backup into existing data (the server validates again). */
export async function restoreBackup(backup: Backup): Promise<BackupImportResult> {
  const result = await apiFetch<BackupImportResult>('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
  notifyDataChanged()
  return result
}
