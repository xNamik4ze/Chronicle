/** Tests for the backup service and its API routes. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { createBackupService } from './autoBackup'
import { createDailyStore } from './dailyStore'
import { createShelfStore } from './shelfStore'
import { createStarStore } from './starStore'
import { openDatabase } from './db'
import { createJournalStore } from './journalStore'

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chronicle-backup-'))
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('automatic backup', () => {
  it('copies the database once per day and the copy opens with the same data', () => {
    const db = openDatabase(path.join(dir, 'live.db'))
    createJournalStore(db).save('2026-12-01', { text: 'hello', mood: { emoji: '😆', score: 8 }, songs: [], tasks: [], checks: [] } as never)
    const service = createBackupService(db, path.join(dir, 'backups'))

    const first = service.ensureToday(new Date(2026, 11, 10, 9, 0))
    expect(first?.name).toBe('chronicle-2026-12-10.db')
    expect(service.ensureToday(new Date(2026, 11, 10, 18, 0))).toBeNull()

    const copy = openDatabase(path.join(dir, 'backups', first!.name))
    expect(createJournalStore(copy).count()).toBe(1)
    copy.close()
    db.close()
  })

  it('"back up now" always makes a new copy, and only the newest ones are kept', () => {
    const db = openDatabase(path.join(dir, 'live.db'))
    const service = createBackupService(db, path.join(dir, 'backups'), 3)
    for (let minute = 0; minute < 5; minute++) service.create(new Date(2026, 11, 10, 9, minute, 0))
    const names = service.list().map((file) => file.name)
    expect(names).toHaveLength(3)
    expect(fs.readdirSync(path.join(dir, 'backups'))).toHaveLength(3)
    db.close()
  })

  it('ignores other files in the folder and lists nothing before the first copy', () => {
    const db = openDatabase(path.join(dir, 'live.db'))
    const service = createBackupService(db, path.join(dir, 'backups'))
    expect(service.list()).toEqual([])
    fs.mkdirSync(path.join(dir, 'backups'))
    fs.writeFileSync(path.join(dir, 'backups', 'notes.txt'), 'x')
    expect(service.list()).toEqual([])
    db.close()
  })
})

describe('backup routes', () => {
  it('lists copies and makes one on request', async () => {
    const db = openDatabase(path.join(dir, 'live.db'))
    const backups = createBackupService(db, path.join(dir, 'backups'))
    const app = createApp({ store: createJournalStore(db), daily: createDailyStore(db), shelf: createShelfStore(db), stars: createStarStore(db), dbPath: 'x', allowedHosts: new Set(['localhost:5173']), backups })
    const headers = { host: 'localhost:5173', 'content-type': 'application/json' }

    const empty = await app.request('http://localhost:3001/api/auto-backups', { headers })
    expect(await empty.json()).toMatchObject({ files: [] })

    const made = await app.request('http://localhost:3001/api/auto-backups', { method: 'POST', body: '{}', headers })
    expect(made.status).toBe(201)

    const after = (await (await app.request('http://localhost:3001/api/auto-backups', { headers })).json()) as { files: unknown[] }
    expect(after.files).toHaveLength(1)
    db.close()
  })
})
