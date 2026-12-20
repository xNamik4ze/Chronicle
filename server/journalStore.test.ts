/** Tests for migrations and the journal store. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { JournalDraft, JournalEntry } from '../src/features/journal/types'
import { MIGRATIONS, openDatabase } from './db'
import { createJournalStore, type JournalStore } from './journalStore'

const draft = (overrides: Partial<JournalDraft> = {}): JournalDraft => ({
  text: 'Hôm nay ổn',
  mood: { emoji: '😊', score: 7 },
  songs: [
    { title: 'Bài A', artist: 'Ca sĩ A' },
    { title: 'Bài B', artist: 'Ca sĩ B' },
  ],
  tasks: [],
  ...overrides,
})

const entry = (date: string, updatedAt: string, overrides: Partial<JournalEntry> = {}): JournalEntry => ({
  date,
  text: 'đã có',
  mood: { emoji: '😌', score: 6 },
  songs: [],
  tasks: [],
  createdAt: updatedAt,
  updatedAt,
  ...overrides,
})

let db: DatabaseSync
let store: JournalStore

const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n

beforeEach(() => {
  db = openDatabase(':memory:')
  store = createJournalStore(db)
})

afterEach(() => {
  db.close()
})

// Covers: schema and migrations.
describe('schema and migrations', () => {
  it('sets user_version to the migration count', () => {
    const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
    expect(row.user_version).toBe(MIGRATIONS.length)
  })

  it('reopening the same file does not rerun migrations or lose data', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'superapp-'))
    const file = path.join(dir, 'nested', 'superapp.db') // subdirectory does not exist yet: must be created
    try {
      const first = openDatabase(file)
      createJournalStore(first).save('2026-11-08', draft(), new Date('2026-11-08T07:00:00Z'))
      first.close()

      const second = openDatabase(file)
      const reopened = createJournalStore(second).get('2026-11-08')
      second.close()

      expect(reopened?.text).toBe('Hôm nay ổn')
      expect(reopened?.songs.map((s) => s.title)).toEqual(['Bài A', 'Bài B'])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rejects a data file from a newer app version', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'superapp-'))
    const file = path.join(dir, 'future.db')
    try {
      const future = new DatabaseSync(file)
      future.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`)
      future.close()
      expect(() => openDatabase(file)).toThrow(/newer version/)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('the database rejects invalid data even if the code has bugs', () => {
    const insertEntry = (date: string, score: number) =>
      db
        .prepare('INSERT INTO journal_entry VALUES (?, ?, ?, ?, ?, ?)')
        .run(date, 'x', '😊', score, '2026-11-08T00:00:00Z', '2026-11-08T00:00:00Z')

    expect(() => insertEntry('2026-11-08', 11)).toThrow() // score out of range
    expect(() => insertEntry('08/11/2026', 5)).toThrow() // bad date format
    expect(() => db.prepare("INSERT INTO journal_song VALUES ('2026-11-08', 0, 'Bài', '')").run()).toThrow() // song with no parent day
  })
})

// Covers: save and get.
describe('save and get', () => {
  it('saves and reads back songs in order with timestamps', () => {
    const saved = store.save('2026-11-08', draft(), new Date('2026-11-08T07:00:00Z'))
    expect(saved.createdAt).toBe('2026-11-08T07:00:00.000Z')
    expect(store.get('2026-11-08')).toEqual(saved)
  })

  it('returns null when a day has no entry', () => {
    expect(store.get('2026-11-08')).toBeNull()
  })

  it('saving the same day again keeps createdAt, changes updatedAt and replaces the song list', () => {
    store.save('2026-11-08', draft(), new Date('2026-11-08T07:00:00Z'))
    const second = store.save(
      '2026-11-08',
      draft({ text: 'Sửa lại', songs: [{ title: 'Bài C', artist: 'Ca sĩ C' }] }),
      new Date('2026-11-08T12:00:00Z'),
    )

    expect(second.createdAt).toBe('2026-11-08T07:00:00.000Z')
    expect(second.updatedAt).toBe('2026-11-08T12:00:00.000Z')
    expect(store.get('2026-11-08')?.songs).toEqual([{ title: 'Bài C', artist: 'Ca sĩ C' }])
    expect(count('journal_entry')).toBe(1)
    expect(count('journal_song')).toBe(1) // no stale songs left behind
  })

  it('drops songs without a title and trims extra whitespace', () => {
    const saved = store.save(
      '2026-11-08',
      draft({
        songs: [
          { title: '  Bài B  ', artist: ' Ca sĩ B ' },
          { title: '   ', artist: 'Không tên' },
        ],
      }),
    )
    expect(saved.songs).toEqual([{ title: 'Bài B', artist: 'Ca sĩ B' }])
  })

  it('preserves Vietnamese diacritics, emoji and newlines', () => {
    const text = 'Cà phê sữa đá ☕\nMưa rào, nghe "Cớ sao" cả buổi.'
    store.save('2026-11-08', draft({ text, mood: { emoji: '🥰', score: 9 } }))
    expect(store.get('2026-11-08')).toMatchObject({ text, mood: { emoji: '🥰', score: 9 } })
  })

  it('rejects a bad date or out-of-range score without writing anything', () => {
    expect(() => store.save('2026-02-30', draft())).toThrow()
    expect(() => store.save('2026-11-08', draft({ mood: { emoji: '😊', score: 11 } }))).toThrow()
    expect(count('journal_entry')).toBe(0)
  })

  it('SQL cannot be injected through entry text', () => {
    store.save('2026-11-08', draft({ text: "'); DROP TABLE journal_entry; --" }))
    expect(store.get('2026-11-08')?.text).toBe("'); DROP TABLE journal_entry; --")
    expect(count('journal_entry')).toBe(1)
  })
})

// Covers: listRange and listAll.
describe('listRange and listAll', () => {
  it('returns the days in range, inclusive, in order, each with its own songs', () => {
    store.save('2026-12-01', draft())
    store.save('2026-11-15', draft({ songs: [{ title: 'Giữa tháng', artist: '' }] }))
    store.save('2026-10-31', draft())
    store.save('2026-11-30', draft({ songs: [] }))
    store.save('2026-11-01', draft({ songs: [{ title: 'Đầu tháng', artist: 'X' }] }))

    const result = store.listRange('2026-11-01', '2026-11-30')
    expect(result.map((e) => e.date)).toEqual(['2026-11-01', '2026-11-15', '2026-11-30'])
    expect(result.map((e) => e.songs.map((s) => s.title))).toEqual([['Đầu tháng'], ['Giữa tháng'], []])
  })

  it('listAll returns every day in order', () => {
    store.save('2026-11-09', draft())
    store.save('2026-11-08', draft())
    expect(store.listAll().map((e) => e.date)).toEqual(['2026-11-08', '2026-11-09'])
    expect(store.count()).toBe(2)
  })
})

// Covers: remove.
describe('remove', () => {
  it('deletes the entry and its songs for that day, leaving other days intact', () => {
    store.save('2026-11-08', draft())
    store.save('2026-11-09', draft())
    store.remove('2026-11-08')

    expect(store.get('2026-11-08')).toBeNull()
    expect(count('journal_song')).toBe(2) // only day 9 songs remain
    expect(store.get('2026-11-09')).not.toBeNull()
  })
})

// Covers: importEntries.
describe('importEntries', () => {
  it('adds new days, replaces older copies, skips copies that are not newer', () => {
    store.importEntries([entry('2026-11-01', '2026-11-01T10:00:00.000Z'), entry('2026-11-02', '2026-11-02T10:00:00.000Z')])

    const result = store.importEntries([
      entry('2026-11-01', '2026-11-05T10:00:00.000Z', { text: 'bản mới' }), // newer: replace
      entry('2026-11-02', '2026-11-01T10:00:00.000Z', { text: 'bản cũ' }), // older: skip
      entry('2026-11-03', '2026-11-03T10:00:00.000Z'), // missing: add
    ])

    expect(result).toEqual({ added: 1, updated: 1, skipped: 1 })
    expect(store.get('2026-11-01')?.text).toBe('bản mới')
    expect(store.get('2026-11-02')?.text).toBe('đã có')
    expect(store.count()).toBe(3)
  })

  it('keeps createdAt and updatedAt from the imported file', () => {
    store.importEntries([entry('2026-11-01', '2026-11-01T10:00:00.000Z', { createdAt: '2026-10-01T00:00:00.000Z' })])
    expect(store.get('2026-11-01')).toMatchObject({
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-11-01T10:00:00.000Z',
    })
  })

  it('writes nothing if an error occurs midway', () => {
    const broken = entry('2026-11-02', '2026-11-02T10:00:00.000Z', { mood: { emoji: '😊', score: 99 } })
    expect(() => store.importEntries([entry('2026-11-01', '2026-11-01T10:00:00.000Z'), broken])).toThrow()
    expect(store.count()).toBe(0) // day 1 was valid but is rolled back with the whole batch
  })
  // Covers: tomorrow tasks and checklist.
  describe('tomorrow tasks and checklist', () => {
    const plan = [
      { text: 'Nộp bài tập', status: 'open' as const },
      { text: '  Gọi cho cô  ', status: 'open' as const },
      { text: '   ', status: 'open' as const },
    ]

    it('saves tasks in order, dropping blank lines and trimming whitespace', () => {
      store.save('2026-11-14', draft({ tasks: plan }))
      expect(store.get('2026-11-14')?.tasks).toEqual([
        { text: 'Nộp bài tập', status: 'open' },
        { text: 'Gọi cho cô', status: 'open' },
      ])
    })

    it('saving the next day with `checks` marks the previous day tasks in the same save', () => {
      store.save('2026-11-14', draft({ tasks: plan }))
      store.save('2026-11-15', { ...draft(), checks: ['done', 'missed'] })
      expect(store.get('2026-11-14')?.tasks.map((t) => t.status)).toEqual(['done', 'missed'])
    })

    it('editing the previous entry keeps checked states when they are sent along', () => {
      store.save('2026-11-14', draft({ tasks: plan }))
      store.save('2026-11-15', { ...draft(), checks: ['done', 'open'] })
      const loaded = store.get('2026-11-14')!
      store.save('2026-11-14', { ...draft({ tasks: loaded.tasks }), text: 'sửa' })
      expect(store.get('2026-11-14')?.tasks.map((t) => t.status)).toEqual(['done', 'open'])
    })

    it('rejects a mismatched number of marks and writes nothing', () => {
      store.save('2026-11-14', draft({ tasks: plan }))
      expect(() => store.save('2026-11-15', { ...draft({ text: 'mới' }), checks: ['done'] })).toThrow(/checklist changed/)
      expect(store.get('2026-11-15')).toBeNull()
      expect(store.get('2026-11-14')?.tasks.map((t) => t.status)).toEqual(['open', 'open'])
    })

    it('deleting a day also removes its tasks', () => {
      store.save('2026-11-14', draft({ tasks: plan }))
      store.remove('2026-11-14')
      expect(store.listAll()).toEqual([])
    })

    it('export then import preserves tasks and states', () => {
      store.save('2026-11-14', draft({ tasks: plan }))
      store.save('2026-11-15', { ...draft(), checks: ['missed', 'done'] })
      const exported = store.listAll()
      const other = createJournalStore(openDatabase(':memory:'))
      other.importEntries(exported)
      expect(other.listAll()).toEqual(exported)
    })
  })
})
