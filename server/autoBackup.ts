/** Daily automatic database backups with simple retention. */
import fs from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'

/** One saved copy of the database. */
export interface BackupFile {
  name: string
  /** Size in bytes. */
  size: number
  /** When the copy was made (ISO). */
  createdAt: string
}

/** Makes and lists copies of the SQLite file. */
export interface BackupService {
  /** Folder the copies live in. */
  dir: string
  /** Copies, newest first. */
  list(): BackupFile[]
  /** Makes a copy right now (named with the time, so it never clashes). */
  create(now?: Date): BackupFile
  /** Makes today's copy unless one exists already; returns it, or `null` when today's was there. */
  ensureToday(now?: Date): BackupFile | null
}

const KEEP_DEFAULT = 14
const pad = (value: number) => String(value).padStart(2, '0')
const dayStamp = (now: Date) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

/**
 * Copies of the database file, made with `VACUUM INTO` (a consistent snapshot even while the app is writing).
 * Restoring is just copying a file back over the database while the app is closed.
 * Only the newest `keep` copies are kept.
 */
export function createBackupService(db: DatabaseSync, dir: string, keep = KEEP_DEFAULT): BackupService {
  const describe = (name: string): BackupFile => {
    const stat = fs.statSync(path.join(dir, name))
    return { name, size: stat.size, createdAt: stat.mtime.toISOString() }
  }

  const list = (): BackupFile[] => {
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .filter((name) => /^chronicle-\d{4}-\d{2}-\d{2}(-\d{6})?\.db$/.test(name))
      .map(describe)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name))
  }

  const prune = () => {
    for (const old of list().slice(keep)) fs.rmSync(path.join(dir, old.name), { force: true })
  }

  const write = (name: string): BackupFile => {
    fs.mkdirSync(dir, { recursive: true })
    const target = path.join(dir, name)
    // The path is ours, but quote it properly anyway.
    db.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`)
    prune()
    return describe(name)
  }

  return {
    dir,
    list,
    create: (now = new Date()) => write(`chronicle-${dayStamp(now)}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.db`),
    ensureToday: (now = new Date()) => {
      const name = `chronicle-${dayStamp(now)}.db`
      if (list().some((file) => file.name.startsWith(`chronicle-${dayStamp(now)}`))) return null
      return write(name)
    },
  }
}
