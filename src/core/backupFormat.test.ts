import { describe, expect, it } from 'vitest'
import { BACKUP_SCHEMA_VERSION, BackupError, backupFileName, parseBackup } from './backupFormat'

const validEntry = {
  date: '2026-11-08',
  text: 'ok',
  mood: { emoji: '😊', score: 7 },
  songs: [{ title: 'Song A', artist: 'Artist A' }],
  createdAt: '2026-11-08T07:00:00.000Z',
  updatedAt: '2026-11-08T07:00:00.000Z',
}

const file = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    app: 'superapp',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-11-09T00:00:00.000Z',
    journal: [validEntry],
    ...overrides,
  })

// Covers: parseBackup.
describe('parseBackup', () => {
  it('reads a valid file', () => {
    const backup = parseBackup(file())
    expect(backup.journal).toEqual([{ ...validEntry, tasks: [] }])
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
  })

  it('rejects non-JSON content', () => {
    expect(() => parseBackup('{oops')).toThrow(BackupError)
  })

  it('rejects a file from another app', () => {
    expect(() => parseBackup(file({ app: 'other' }))).toThrow(/not a superapp backup/)
  })

  it('rejects an out-of-range score and points to the exact location', () => {
    const bad = { ...validEntry, mood: { emoji: '😊', score: 11 } }
    expect(() => parseBackup(file({ journal: [bad] }))).toThrow(/journal\.0\.mood\.score/)
  })

  it('rejects a nonexistent date', () => {
    const bad = { ...validEntry, date: '2026-02-30' }
    expect(() => parseBackup(file({ journal: [bad] }))).toThrow(BackupError)
  })

  it('rejects a file from a newer version, even if the structure changed', () => {
    expect(() => parseBackup(file({ schemaVersion: BACKUP_SCHEMA_VERSION + 1, journal: 'other' }))).toThrow(/newer version/)
  })
})

// Covers: backupFileName.
describe('backupFileName', () => {
  it('names the file by local date', () => {
    expect(backupFileName(new Date(2026, 10, 10, 0, 15))).toBe('superapp-2026-11-10.json')
  })

  it('an old backup without tomorrow tasks still reads, with an empty task list', () => {
    const backup = parseBackup(file())
    expect(backup.journal[0].tasks).toEqual([])
  })
})
