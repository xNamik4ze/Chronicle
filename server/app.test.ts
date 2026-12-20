/** API tests driven through `app.request()` against an in-memory database. */
import { beforeEach, describe, expect, it } from 'vitest'
import { BACKUP_SCHEMA_VERSION } from '../src/core/backupFormat'
import { createApp } from './app'
import { openDatabase } from './db'
import { localHosts } from './guard'
import { createDailyStore } from './dailyStore'
import { createShelfStore } from './shelfStore'
import { createStarStore } from './starStore'
import { createJournalStore } from './journalStore'

const HOSTS = localHosts([5173, 3001])

function setup() {
  const db = openDatabase(':memory:')
  const store = createJournalStore(db)
  const daily = createDailyStore(db)
  const shelf = createShelfStore(db)
  const stars = createStarStore(db)
  const app = createApp({ store, daily, shelf, stars, dbPath: '/data/superapp.db', allowedHosts: HOSTS })
  // Simulates a legitimate browser: this app's own Host and Origin headers.
  const call = (path: string, init: RequestInit & { headers?: Record<string, string> } = {}) =>
    app.request(`http://localhost:3001${path}`, {
      ...init,
      headers: {
        host: 'localhost:5173',
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...init.headers,
      },
    })
  const put = (date: string, body: unknown) => call(`/api/journal/${date}`, { method: 'PUT', body: JSON.stringify(body) })
  return { app, store, daily, shelf, call, put }
}

const draft = {
  text: 'Hôm nay ổn',
  mood: { emoji: '😊', score: 7 },
  songs: [{ title: 'Cớ sao', artist: 'Hà Nhi' }],
  tasks: [] as { text: string; status: string }[],
}

let ctx: ReturnType<typeof setup>
beforeEach(() => {
  ctx = setup()
})

// Covers: journal.
describe('journal', () => {
  it('saves and reads back', async () => {
    const saved = await ctx.put('2026-11-08', draft)
    expect(saved.status).toBe(200)

    const response = await ctx.call('/api/journal/2026-11-08')
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ date: '2026-11-08', ...draft })
  })

  it('a day without an entry returns null, not 404', async () => {
    const response = await ctx.call('/api/journal/2026-11-08')
    expect(response.status).toBe(200)
    expect(await response.json()).toBeNull()
  })

  it('lists by date range', async () => {
    await ctx.put('2026-11-08', draft)
    await ctx.put('2026-12-01', draft)
    const response = await ctx.call('/api/journal?from=2026-11-01&to=2026-11-30')
    const entries = (await response.json()) as { date: string }[]
    expect(entries.map((e) => e.date)).toEqual(['2026-11-08'])
  })

  it('deletes a day', async () => {
    await ctx.put('2026-11-08', draft)
    const removed = await ctx.call('/api/journal/2026-11-08', { method: 'DELETE' })
    expect(removed.status).toBe(204)
    expect(await (await ctx.call('/api/journal/2026-11-08')).json()).toBeNull()
  })

  it('rejects a bad date, missing params and out-of-range score', async () => {
    expect((await ctx.call('/api/journal/2026-02-30')).status).toBe(400)
    expect((await ctx.call('/api/journal')).status).toBe(400)

    const bad = await ctx.put('2026-11-08', { ...draft, mood: { emoji: '😊', score: 11 } })
    expect(bad.status).toBe(400)
    expect(((await bad.json()) as { error: string }).error).toContain('Score must be between 1 and 10')
    expect(ctx.store.count()).toBe(0)
  })

  it('rejects non-JSON bodies or a wrong Content-Type', async () => {
    const broken = await ctx.call('/api/journal/2026-11-08', { method: 'PUT', body: '{oops' })
    expect(broken.status).toBe(400)

    const wrongType = await ctx.call('/api/journal/2026-11-08', {
      method: 'PUT',
      body: JSON.stringify(draft),
      headers: { 'content-type': 'text/plain' },
    })
    expect(wrongType.status).toBe(415)
    expect(ctx.store.count()).toBe(0)
  })

  it('unknown paths return a JSON 404', async () => {
    const response = await ctx.call('/api/khong-co')
    expect(response.status).toBe(404)
    expect(await response.json()).toHaveProperty('error')
  })
})

// Covers: daily routines.
describe('daily routines', () => {
  const post = (body: unknown) => ctx.call('/api/daily/routines', { method: 'POST', body: JSON.stringify(body) })
  const putLog = (id: string, date: string, body: unknown) =>
    ctx.call(`/api/daily/logs/${id}/${date}`, { method: 'PUT', body: JSON.stringify(body) })

  it('creates, renames, logs time, reads back and deletes', async () => {
    const created = await post({ name: '  Push-ups  ', startOn: '2026-11-15' })
    expect(created.status).toBe(201)
    const routine = (await created.json()) as { id: string; name: string; position: number }
    expect(routine.name).toBe('Push-ups')

    expect((await ctx.call(`/api/daily/routines/${routine.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'Sit-ups' }) })).status).toBe(200)
    expect((await putLog(routine.id, '2026-11-15', { seconds: 5400 })).status).toBe(204)

    const logs = (await (await ctx.call('/api/daily/logs?from=2026-11-01&to=2026-11-30')).json()) as unknown[]
    expect(logs).toEqual([{ routineId: routine.id, date: '2026-11-15', seconds: 5400 }])
    expect(await (await ctx.call('/api/daily/logs')).json()).toEqual(logs)

    expect((await putLog(routine.id, '2026-11-15', { seconds: 0 })).status).toBe(204)
    expect(await (await ctx.call('/api/daily/logs')).json()).toEqual([])

    expect((await ctx.call(`/api/daily/routines/${routine.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(await (await ctx.call('/api/daily/routines')).json()).toEqual([])
  })

  it('rejects invalid data', async () => {
    expect((await post({ name: '   ', startOn: '2026-11-15' })).status).toBe(400)
    expect((await post({ name: 'A', startOn: '2026-02-31' })).status).toBe(400)
    const { id } = (await (await post({ name: 'A', startOn: '2026-11-15' })).json()) as { id: string }
    expect((await putLog(id, '2026-11-15', { seconds: 86_401 })).status).toBe(400)
    expect((await putLog(id, '2026-11-15', { seconds: -1 })).status).toBe(400)
    expect((await putLog(id, '2026-11-15', { seconds: 1.5 })).status).toBe(400)
    expect((await putLog(id, 'nope', { seconds: 10 })).status).toBe(400)
    expect((await ctx.call('/api/daily/logs?from=2026-11-01')).status).toBe(400)
  })

  it('a missing routine returns 404', async () => {
    expect((await putLog('missing', '2026-11-15', { seconds: 10 })).status).toBe(404)
    expect((await ctx.call('/api/daily/routines/missing', { method: 'DELETE' })).status).toBe(404)
    expect((await ctx.call('/api/daily/routines/missing', { method: 'PATCH', body: JSON.stringify({ name: 'A' }) })).status).toBe(404)
  })

  it('exceeding the routine limit returns 409', async () => {
    for (let i = 0; i < 30; i++) expect((await post({ name: `R${i}`, startOn: '2026-11-15' })).status).toBe(201)
    expect((await post({ name: 'one more', startOn: '2026-11-15' })).status).toBe(409)
  })

  it('backup carries routines and time, and imports into an empty machine', async () => {
    const { id } = (await (await post({ name: 'Read', startOn: '2026-11-10' })).json()) as { id: string }
    await putLog(id, '2026-11-11', { seconds: 600 })
    const backup = await (await ctx.call('/api/backup')).json()

    const other = setup()
    const imported = await other.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(await imported.json()).toMatchObject({ routinesAdded: 1, logsAdded: 1 })
    expect(other.daily.listLogs()).toEqual([{ routineId: id, date: '2026-11-11', seconds: 600 }])

    // second import adds and changes nothing
    const again = await other.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(await again.json()).toMatchObject({ routinesAdded: 0, logsAdded: 0 })
  })
})

// Covers: routine active range.
describe('routine active range', () => {
  const post = (body: unknown) => ctx.call('/api/daily/routines', { method: 'POST', body: JSON.stringify(body) })
  const patch = (id: string, body: unknown) =>
    ctx.call(`/api/daily/routines/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

  it('creates with an end date, or open-ended when left blank', async () => {
    const open = (await (await post({ name: 'A', startOn: '2026-11-01' })).json()) as { endOn: string | null }
    expect(open.endOn).toBeNull()
    const closed = (await (await post({ name: 'B', startOn: '2026-11-01', endOn: '2026-11-30' })).json()) as { endOn: string | null }
    expect(closed.endOn).toBe('2026-11-30')
  })

  it('rejects an end date before the start date, on create and on edit', async () => {
    expect((await post({ name: 'A', startOn: '2026-11-10', endOn: '2026-11-09' })).status).toBe(400)
    const { id } = (await (await post({ name: 'A', startOn: '2026-11-10' })).json()) as { id: string }
    expect((await patch(id, { endOn: '2026-11-09' })).status).toBe(400)
    expect((await patch(id, { endOn: '2026-11-10' })).status).toBe(200)
    expect((await patch(id, { startOn: '2026-11-11' })).status).toBe(400)
  })

  it('extends, shortens, then resets to open-ended without losing logged time', async () => {
    const { id } = (await (await post({ name: 'A', startOn: '2026-11-01', endOn: '2026-11-10' })).json()) as { id: string }
    await ctx.call(`/api/daily/logs/${id}/2026-11-05`, { method: 'PUT', body: JSON.stringify({ seconds: 900 }) })
    expect(await (await patch(id, { endOn: '2026-11-30' })).json()).toMatchObject({ endOn: '2026-11-30' })
    expect(await (await patch(id, { endOn: '2026-11-02', name: 'Renamed' })).json()).toMatchObject({ endOn: '2026-11-02', name: 'Renamed' })
    expect(await (await patch(id, { endOn: null })).json()).toMatchObject({ endOn: null, startOn: '2026-11-01' })
    expect(ctx.daily.listLogs()).toHaveLength(1)
  })

  it('an empty edit returns 400', async () => {
    const { id } = (await (await post({ name: 'A', startOn: '2026-11-10' })).json()) as { id: string }
    expect((await patch(id, {})).status).toBe(400)
  })

  it('reads an old-version backup (createdOn, no endOn, goals, sideQuests)', async () => {
    const old = {
      app: 'superapp',
      schemaVersion: 1,
      exportedAt: '2026-11-15T00:00:00.000Z',
      journal: [],
      routines: [{ id: 'r1', name: 'Old', position: 0, createdOn: '2026-11-01' }],
      routineLogs: [{ routineId: 'r1', date: '2026-11-02', seconds: 60 }],
    }
    const response = await ctx.call('/api/backup', { method: 'POST', body: JSON.stringify(old) })
    expect(response.status).toBe(200)
    expect(ctx.daily.listRoutines()).toEqual([{ id: 'r1', name: 'Old', position: 0, startOn: '2026-11-01', endOn: null }])
  })
})

// Covers: goals.
describe('goals', () => {
  const post = (body: unknown) => ctx.call('/api/daily/goals', { method: 'POST', body: JSON.stringify(body) })
  const patch = (id: string, body: unknown) => ctx.call(`/api/daily/goals/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

  it('a new goal is always ongoing; changes status and name, then deletes', async () => {
    const created = await post({ title: '  Finish the course  ' })
    expect(created.status).toBe(201)
    const goal = (await created.json()) as { id: string; title: string; status: string }
    expect(goal).toMatchObject({ title: 'Finish the course', status: 'ongoing' })
    expect(await (await patch(goal.id, { status: 'success' })).json()).toMatchObject({ status: 'success', title: 'Finish the course' })
    expect(await (await patch(goal.id, { status: 'failed', title: 'New' })).json()).toMatchObject({ status: 'failed', title: 'New' })
    expect(await (await patch(goal.id, { status: 'ongoing' })).json()).toMatchObject({ status: 'ongoing' })
    // Closing a goal records the close date; renaming keeps it; reopening clears it.
    expect(await (await patch(goal.id, { status: 'success', closedOn: '2026-11-17' })).json()).toMatchObject({ status: 'success', closedOn: '2026-11-17' })
    expect(await (await patch(goal.id, { title: 'Renamed' })).json()).toMatchObject({ closedOn: '2026-11-17' })
    expect(await (await patch(goal.id, { status: 'ongoing' })).json()).toMatchObject({ status: 'ongoing', closedOn: null })
    expect((await ctx.call(`/api/daily/goals/${goal.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(await (await ctx.call('/api/daily/goals')).json()).toEqual([])
  })

  it('rejects invalid data and unknown ids', async () => {
    expect((await post({ title: '   ' })).status).toBe(400)
    expect((await post({ title: 'x'.repeat(121) })).status).toBe(400)
    const { id } = (await (await post({ title: 'A' })).json()) as { id: string }
    expect((await patch(id, { status: 'done' })).status).toBe(400)
    expect((await patch(id, {})).status).toBe(400)
    expect((await patch('missing', { status: 'success' })).status).toBe(404)
    expect((await ctx.call('/api/daily/goals/missing', { method: 'DELETE' })).status).toBe(404)
  })

  it('keeps insertion order and caps goals at 50', async () => {
    for (let i = 0; i < 50; i++) expect((await post({ title: `G${i}` })).status).toBe(201)
    expect((await post({ title: 'one more' })).status).toBe(409)
    const titles = ((await (await ctx.call('/api/daily/goals')).json()) as { title: string }[]).map((g) => g.title)
    expect(titles.slice(0, 3)).toEqual(['G0', 'G1', 'G2'])
  })
})

// Covers: side quests.
describe('side quests', () => {
  const post = (body: unknown) => ctx.call('/api/daily/quests', { method: 'POST', body: JSON.stringify(body) })

  it('adds, reads by day, edits and deletes, without touching routine time', async () => {
    const a = (await (await post({ date: '2026-11-15', text: ' Fixed the bike ' })).json()) as { id: string; text: string }
    await post({ date: '2026-11-15', text: 'Cooked dinner' })
    await post({ date: '2026-11-16', text: 'Another day' })
    expect(a.text).toBe('Fixed the bike')
    const day = (await (await ctx.call('/api/daily/quests/2026-11-15')).json()) as { text: string }[]
    expect(day.map((q) => q.text)).toEqual(['Fixed the bike', 'Cooked dinner'])
    expect(await (await ctx.call(`/api/daily/quests/${a.id}`, { method: 'PATCH', body: JSON.stringify({ text: 'Fixed the bike chain' }) })).json()).toMatchObject({ text: 'Fixed the bike chain' })
    expect((await ctx.call(`/api/daily/quests/${a.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(((await (await ctx.call('/api/daily/quests/2026-11-15')).json()) as unknown[]).length).toBe(1)
    expect(ctx.daily.listLogs()).toEqual([])
  })

  it('rejects invalid data, unknown ids, and more than 30 tasks in a day', async () => {
    expect((await post({ date: '2026-02-31', text: 'x' })).status).toBe(400)
    expect((await post({ date: '2026-11-15', text: '  ' })).status).toBe(400)
    expect((await ctx.call('/api/daily/quests/nope')).status).toBe(400)
    expect((await ctx.call('/api/daily/quests/missing', { method: 'PATCH', body: JSON.stringify({ text: 'x' }) })).status).toBe(404)
    expect((await ctx.call('/api/daily/quests/missing', { method: 'DELETE' })).status).toBe(404)
    for (let i = 0; i < 30; i++) expect((await post({ date: '2026-11-15', text: `Q${i}` })).status).toBe(201)
    expect((await post({ date: '2026-11-15', text: 'one more' })).status).toBe(409)
    expect((await post({ date: '2026-11-16', text: 'other day is fine' })).status).toBe(201)
  })

  it('backup carries goals and side quests; reimport does not duplicate', async () => {
    await post({ date: '2026-11-15', text: 'Extra' })
    await ctx.call('/api/daily/goals', { method: 'POST', body: JSON.stringify({ title: 'Goal' }) })
    const backup = await (await ctx.call('/api/backup')).json()
    const other = setup()
    expect(await (await other.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })).json()).toMatchObject({ goalsAdded: 1, questsAdded: 1 })
    expect(await (await other.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })).json()).toMatchObject({ goalsAdded: 0, questsAdded: 0 })
  })
})

// Covers: checklist.
describe('checklist', () => {
  it('saves today tasks, then marks them via the next day save', async () => {
    await ctx.put('2026-11-14', { ...draft, tasks: [{ text: 'A', status: 'open' }, { text: 'B', status: 'open' }] })
    const saved = await ctx.put('2026-11-15', { ...draft, checks: ['done', 'missed'] })
    expect(saved.status).toBe(200)
    const previous = (await (await ctx.call('/api/journal/2026-11-14')).json()) as { tasks: { status: string }[] }
    expect(previous.tasks.map((t) => t.status)).toEqual(['done', 'missed'])
  })

  it('returns 409 when the marks list does not match, and writes nothing', async () => {
    await ctx.put('2026-11-14', { ...draft, tasks: [{ text: 'A', status: 'open' }] })
    const response = await ctx.put('2026-11-15', { ...draft, checks: ['done', 'done'] })
    expect(response.status).toBe(409)
    expect(ctx.store.get('2026-11-15')).toBeNull()
  })

  it('rejects an unknown status', async () => {
    const response = await ctx.put('2026-11-14', { ...draft, tasks: [{ text: 'A', status: 'maybe' }] })
    expect(response.status).toBe(400)
  })
})

// Covers: backup.
describe('backup', () => {
  it('export on one machine then import on another yields the same data', async () => {
    await ctx.put('2026-11-08', draft)
    await ctx.put('2026-11-09', { ...draft, songs: [] })

    const exported = await ctx.call('/api/backup')
    const backup = (await exported.json()) as { schemaVersion: number; journal: unknown[] }
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
    expect(backup.journal).toHaveLength(2)

    const other = setup()
    const imported = await other.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(await imported.json()).toEqual({ added: 2, updated: 0, skipped: 0, routinesAdded: 0, logsAdded: 0, goalsAdded: 0, questsAdded: 0, shelfAdded: 0, starsAdded: 0 })
    expect(other.store.listAll()).toEqual(ctx.store.listAll())
  })

  it('rejects a corrupt file with a readable message and writes nothing', async () => {
    const entry = {
      date: '2026-11-08',
      text: 'x',
      mood: { emoji: '😊', score: 11 },
      songs: [],
      tasks: [],
      createdAt: '2026-11-08T00:00:00.000Z',
      updatedAt: '2026-11-08T00:00:00.000Z',
    }
    const body = { app: 'superapp', schemaVersion: 1, exportedAt: '2026-11-09T00:00:00.000Z', journal: [entry] }
    const response = await ctx.call('/api/backup', { method: 'POST', body: JSON.stringify(body) })
    expect(response.status).toBe(400)
    expect(((await response.json()) as { error: string }).error).toContain('journal.0.mood.score')
    expect(ctx.store.count()).toBe(0)
  })

  it('rejects a file from a newer app version', async () => {
    const body = { app: 'superapp', schemaVersion: BACKUP_SCHEMA_VERSION + 1, exportedAt: 'x', journal: 'khác' }
    const response = await ctx.call('/api/backup', { method: 'POST', body: JSON.stringify(body) })
    expect(response.status).toBe(400)
    expect(((await response.json()) as { error: string }).error).toContain('newer version')
  })
})

// Covers: info.
describe('info', () => {
  it('reports where the data file is and how many days it has', async () => {
    await ctx.put('2026-11-08', draft)
    const response = await ctx.call('/api/info')
    expect(await response.json()).toEqual({ dbPath: '/data/superapp.db', entryCount: 1, routineCount: 0 })
  })
})

// Covers: localhost protection.
describe('localhost protection', () => {
  it('accepts the app own Host, on both ports', async () => {
    expect((await ctx.call('/api/info', { headers: { host: 'localhost:5173' } })).status).toBe(200)
    expect((await ctx.call('/api/info', { headers: { host: '127.0.0.1:3001' } })).status).toBe(200)
  })

  it('blocks unknown Hosts (DNS rebinding) and requests without a Host', async () => {
    expect((await ctx.call('/api/info', { headers: { host: 'evil.example:3001' } })).status).toBe(403)
    expect((await ctx.app.request('http://localhost:3001/api/info')).status).toBe(403)
  })

  it('blocks foreign-site Origins, allows the app Origin', async () => {
    const evil = await ctx.call('/api/info', { headers: { origin: 'http://evil.example' } })
    expect(evil.status).toBe(403)

    const own = await ctx.call('/api/info', { headers: { origin: 'http://localhost:5173' } })
    expect(own.status).toBe(200)
  })

  it('also blocks a foreign site trying to write data', async () => {
    const response = await ctx.call('/api/journal/2026-11-08', {
      method: 'PUT',
      body: JSON.stringify(draft),
      headers: { origin: 'http://evil.example' },
    })
    expect(response.status).toBe(403)
    expect(ctx.store.count()).toBe(0)
  })
})

// Covers: shelf.
describe('shelf', () => {
  const send = (method: string, path: string, body?: unknown) =>
    ctx.call(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const book = { kind: 'book', title: 'Clean Code', creator: 'Robert C. Martin', status: 'active', total: 464 }

  it('adds, reads, edits and deletes an item', async () => {
    const created = await send('POST', '/api/shelf', book)
    expect(created.status).toBe(201)
    const item = (await created.json()) as { id: string }
    expect(item).toMatchObject({ title: 'Clean Code', rating: 0, note: '', current: 0, total: 464, paperback: false })

    const patched = await send('PATCH', `/api/shelf/${item.id}`, { rating: 4, note: ' Great ', current: 142 })
    expect(await patched.json()).toMatchObject({ rating: 4, note: 'Great', current: 142 })
    expect(((await (await send('GET', '/api/shelf')).json()) as unknown[]).length).toBe(1)

    expect((await send('DELETE', `/api/shelf/${item.id}`)).status).toBe(204)
    expect((await send('DELETE', `/api/shelf/${item.id}`)).status).toBe(404)
  })

  it('rejects invalid data', async () => {
    expect((await send('POST', '/api/shelf', { ...book, title: '   ' })).status).toBe(400)
    expect((await send('POST', '/api/shelf', { ...book, kind: 'game' })).status).toBe(400)
    expect((await send('POST', '/api/shelf', { ...book, rating: 6 })).status).toBe(400)
    expect((await send('PATCH', '/api/shelf/none', { rating: 3 })).status).toBe(404)
    expect((await send('PATCH', '/api/shelf/none', {})).status).toBe(400)
  })

  it('changing status moves the item to the end of the shelf; back to Want clears the finished date', async () => {
    const a = (await (await send('POST', '/api/shelf', { ...book, title: 'A' })).json()) as { id: string; position: number }
    const b = (await (await send('POST', '/api/shelf', { ...book, title: 'B' })).json()) as { id: string; position: number }
    const moved = (await (await send('PATCH', `/api/shelf/${a.id}`, { status: 'done', finishedOn: '2026-11-18' })).json()) as {
      position: number
      finishedOn: string | null
    }
    expect(moved.position).toBeGreaterThan(b.position)
    expect(moved.finishedOn).toBe('2026-11-18')
    const back = await send('PATCH', `/api/shelf/${a.id}`, { status: 'want' })
    expect(await back.json()).toMatchObject({ finishedOn: null })
  })

  it('is included in backup; reimport does not duplicate', async () => {
    await send('POST', '/api/shelf', { ...book, kind: 'film', format: 'anime', series: 'Frieren', title: 'Frieren', originalTitle: '葬送のフリーレン' })
    const backup = (await (await ctx.call('/api/backup')).json()) as { shelf: { title: string }[] }
    expect(backup.shelf.map((item) => item.title)).toEqual(['Frieren'])

    const fresh = setup()
    const first = await fresh.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(await first.json()).toMatchObject({ shelfAdded: 1 })
    const again = await fresh.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(await again.json()).toMatchObject({ shelfAdded: 0, starsAdded: 0 })
    expect(fresh.shelf.list()[0]).toMatchObject({ originalTitle: '葬送のフリーレン' })
  })
})

// Covers: shelf: format and series.
describe('shelf: format and series', () => {
  const send = (method: string, path: string, body?: unknown) =>
    ctx.call(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })

  it('default format by kind, and paperback only for novels', async () => {
    const novel = await (await send('POST', '/api/shelf', { kind: 'book', title: 'Another', status: 'want', paperback: true })).json()
    expect(novel).toMatchObject({ format: 'novel', paperback: true })
    const manga = await (await send('POST', '/api/shelf', { kind: 'book', format: 'manga', title: 'Another vol 1', status: 'want', paperback: true })).json()
    expect(manga).toMatchObject({ format: 'manga', paperback: false })
    const lightnovel = await (await send('POST', '/api/shelf', { kind: 'book', format: 'lightnovel', title: 'Another LN', status: 'want', paperback: true })).json()
    expect(lightnovel).toMatchObject({ format: 'lightnovel', paperback: false })
    const movie = await (await send('POST', '/api/shelf', { kind: 'film', title: 'Heat', status: 'want' })).json()
    expect(movie).toMatchObject({ kind: 'film', format: 'movie' })
    const wrong = await (await send('POST', '/api/shelf', { kind: 'film', format: 'novel', title: 'Heat 2', status: 'want' })).json()
    expect(wrong).toMatchObject({ kind: 'film', format: 'movie' })
    const tv = await (await send('POST', '/api/shelf', { kind: 'film', format: 'tv', title: 'Dark', status: 'want', series: ' Dark universe ' })).json()
    expect(tv).toMatchObject({ format: 'tv', series: 'Dark universe' })
    const am = await (await send('POST', '/api/shelf', { kind: 'film', format: 'anime', title: 'Your Name', status: 'want' })).json()
    expect(am).toMatchObject({ format: 'anime' })
  })

  it('changing the kind renormalises the format', async () => {
    const item = (await (await send('POST', '/api/shelf', { kind: 'book', format: 'manga', title: 'X', status: 'want' })).json()) as { id: string }
    expect(await (await send('PATCH', `/api/shelf/${item.id}`, { kind: 'film' })).json()).toMatchObject({ kind: 'film', format: 'movie' })
  })

  it('accepts an old backup file that calls movies film', async () => {
    const backup = { app: 'superapp', schemaVersion: 1, exportedAt: new Date().toISOString(), journal: [],
      shelf: [{ id: 'old1', position: 0, kind: 'film', title: 'Old film', creator: '', originalTitle: '', status: 'done', rating: 4, note: '', current: 0, total: 0, paperback: false, startedOn: null, finishedOn: null }] }
    const response = await ctx.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(response.status).toBe(200)
    expect(ctx.shelf.list()[0]).toMatchObject({ kind: 'film', format: 'movie', series: '' })
  })

  it('old backup: series/anime become film plus a format', async () => {
    const base = { position: 0, creator: '', originalTitle: '', status: 'done', rating: 4, note: '', current: 0, total: 0, paperback: false, startedOn: null, finishedOn: null }
    const backup = { app: 'superapp', schemaVersion: 1, exportedAt: new Date().toISOString(), journal: [],
      shelf: [{ ...base, id: 'o1', kind: 'series', title: 'S' }, { ...base, id: 'o2', kind: 'anime', format: 'tv', title: 'A' }] }
    const response = await ctx.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(response.status).toBe(200)
    const items = ctx.shelf.list()
    expect(items.find((i) => i.title === 'S')).toMatchObject({ kind: 'film', format: 'tv' })
    expect(items.find((i) => i.title === 'A')).toMatchObject({ kind: 'film', format: 'anime' })
  })
})

// Covers: song library.
describe('song library', () => {
  const day = (songs: { title: string; artist: string }[]) => ({ ...draft, songs })
  const library = async () => (await ctx.call('/api/songs')).json() as Promise<{ id: number; title: string; artist: string }[]>

  it('a new song saved to an entry enters the library; most recently used comes first', async () => {
    await ctx.put('2026-05-01', day([{ title: 'Cớ sao', artist: 'Hà Nhi' }]))
    await ctx.put('2026-05-02', day([{ title: 'Clair de Lune', artist: '' }]))
    expect((await library()).map((song) => song.title)).toEqual(['Clair de Lune', 'Cớ sao'])
  })

  it('the same song (different case, extra whitespace) adds no new row', async () => {
    await ctx.put('2026-05-01', day([{ title: 'Cớ sao', artist: 'Hà Nhi' }]))
    await ctx.put('2026-05-02', day([{ title: 'cớ sao ', artist: 'hà nhi' }]))
    expect(await library()).toHaveLength(1)
  })

  it('removing from the library leaves entries alone, and re-saving that day does not revive the song', async () => {
    await ctx.put('2026-05-01', day([{ title: 'Cớ sao', artist: 'Hà Nhi' }]))
    const [song] = await library()
    expect((await ctx.call(`/api/songs/${song.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(await library()).toEqual([])
    expect(ctx.store.get('2026-05-01')?.songs).toHaveLength(1)

    await ctx.put('2026-05-01', { ...day([{ title: 'Cớ sao', artist: 'Hà Nhi' }]), text: 'sửa lại' })
    expect(await library()).toEqual([])
    // But picking it again on another day counts as a new song and re-enters the library.
    await ctx.put('2026-05-03', day([{ title: 'Cớ sao', artist: 'Hà Nhi' }]))
    expect(await library()).toHaveLength(1)
  })

  it('deleting a missing song returns 404', async () => {
    expect((await ctx.call('/api/songs/999', { method: 'DELETE' })).status).toBe(404)
    expect((await ctx.call('/api/songs/abc', { method: 'DELETE' })).status).toBe(404)
  })

  it('importing a backup also loads songs into the library', async () => {
    await ctx.put('2026-05-01', day([{ title: 'Cớ sao', artist: 'Hà Nhi' }]))
    const backup = await (await ctx.call('/api/backup')).json()
    const fresh = setup()
    const response = await fresh.call('/api/backup', { method: 'POST', body: JSON.stringify(backup) })
    expect(response.status).toBe(200)
    expect(await (await fresh.call('/api/songs')).json()).toEqual([expect.objectContaining({ title: 'Cớ sao', artist: 'Hà Nhi' })])
  })
})

// Covers: stars.
describe('stars', () => {
  const send = (method: string, path: string, body?: unknown) =>
    ctx.call(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })

  it('folds, opens and deletes a star', async () => {
    const created = await send('POST', '/api/stars', { text: '  Keep going  ' })
    expect(created.status).toBe(201)
    const star = (await created.json()) as { id: string; text: string; paper: number; tilt: number; size: number; opened: number }
    expect(star.text).toBe('Keep going')
    expect(star.paper).toBeGreaterThanOrEqual(0)
    expect(star.paper).toBeLessThan(5)
    expect(star.tilt).toBeLessThan(360)
    expect(star.size).toBeLessThanOrEqual(100)
    expect(star.opened).toBe(0)

    const opened = (await (await send('POST', `/api/stars/${star.id}/open`, {})).json()) as { opened: number }
    expect(opened.opened).toBe(1)
    expect(((await (await send('GET', '/api/stars')).json()) as unknown[]).length).toBe(1)
    expect((await send('DELETE', `/api/stars/${star.id}`)).status).toBe(204)
    expect((await send('DELETE', `/api/stars/${star.id}`)).status).toBe(404)
    expect((await send('POST', `/api/stars/${star.id}/open`, {})).status).toBe(404)
  })

  it('rejects empty or overlong reasons', async () => {
    expect((await send('POST', '/api/stars', { text: '   ' })).status).toBe(400)
    expect((await send('POST', '/api/stars', { text: 'x'.repeat(141) })).status).toBe(400)
  })

  it('travels in a backup and is not duplicated on a second import', async () => {
    await send('POST', '/api/stars', { text: 'One' })
    const backup = (await (await ctx.call('/api/backup')).json()) as { stars: { text: string }[] }
    expect(backup.stars.map((star) => star.text)).toEqual(['One'])

    const other = setup()
    const body = JSON.stringify(backup)
    const first = (await (await other.call('/api/backup', { method: 'POST', body })).json()) as { starsAdded: number }
    const second = (await (await other.call('/api/backup', { method: 'POST', body })).json()) as { starsAdded: number }
    expect([first.starsAdded, second.starsAdded]).toEqual([1, 0])
  })

  it('an old backup without stars still imports', async () => {
    const old = { app: 'superapp', schemaVersion: 1, exportedAt: '2026-11-01T00:00:00Z', journal: [] }
    const response = await ctx.call('/api/backup', { method: 'POST', body: JSON.stringify(old) })
    expect(response.status).toBe(200)
  })
})
