/** HTTP API (Hono). Routes validate input, delegate to the stores and map errors to status codes. */
import type { BackupService } from './autoBackup'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { APP_ID, BACKUP_SCHEMA_VERSION, BackupError, describeIssue, parseBackup, type Backup } from '../src/core/backupFormat'
import { isValidDateKey } from '../src/core/dateKey'
import {
  newGoalSchema,
  newRoutineSchema,
  newSideQuestSchema,
  setLogSchema,
  updateGoalSchema,
  updateRoutineSchema,
  updateSideQuestSchema,
} from '../src/features/daily/schema'
import { draftSchema } from '../src/features/journal/schema'
import { newShelfItemSchema, updateShelfItemSchema } from '../src/features/shelf/schema'
import { hostGuard, requireJsonBody } from './guard'
import { LimitError, RoutineRangeError, type DailyStore } from './dailyStore'
import { ChecklistMismatchError, type JournalStore } from './journalStore'
import type { ShelfStore } from './shelfStore'
import type { StarStore } from './starStore'
import { newStarSchema } from '../src/features/stars/schema'

const MAX_BODY_BYTES = 20 * 1024 * 1024

/** Dependencies and settings for `createApp`. */
export interface AppOptions {
  store: JournalStore
  daily: DailyStore
  shelf: ShelfStore
  stars: StarStore
  /** SQLite file path, shown in the UI so the user knows where the data lives. */
  dbPath: string
  allowedHosts: ReadonlySet<string>
  /** Automatic copies of the database; the routes are only added when this is given. */
  backups?: BackupService
}

/** Snapshots all stores into one backup object. */
function buildBackup(store: JournalStore, daily: DailyStore, shelf: ShelfStore, stars: StarStore, now: Date = new Date()): Backup {
  return {
    app: APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    journal: store.listAll(),
    routines: daily.listRoutines(),
    routineLogs: daily.listLogs(),
    goals: daily.allGoals(),
    sideQuests: daily.allQuests(),
    shelf: shelf.list(),
    stars: stars.list(),
  }
}

/** Builds the API app. Kept separate from opening a port so tests can use `app.request()` without a network. */
export function createApp({ store, daily, shelf, stars, dbPath, allowedHosts, backups }: AppOptions) {
  const app = new Hono()

  app.use('/api/*', hostGuard(allowedHosts))
  app.use('/api/*', requireJsonBody)
  app.use(
    '/api/*',
    bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ error: 'The request body is too large.' }, 413) }),
  )

  app.get('/api/info', (c) => c.json({ dbPath, entryCount: store.count(), routineCount: daily.routineCount() }))

  app.get('/api/journal', (c) => {
    const from = c.req.query('from') ?? ''
    const to = c.req.query('to') ?? ''
    if (!isValidDateKey(from) || !isValidDateKey(to)) {
      return c.json({ error: 'Both from and to are required, as YYYY-MM-DD.' }, 400)
    }
    return c.json(store.listRange(from, to))
  })

  // A day with no entry returns `null` (HTTP 200), not 404, to avoid spurious browser console errors.
  app.get('/api/journal/:date', (c) => {
    const date = c.req.param('date')
    if (!isValidDateKey(date)) return c.json({ error: 'Date must be a real date in YYYY-MM-DD format.' }, 400)
    return c.json(store.get(date))
  })

  app.put('/api/journal/:date', async (c) => {
    const date = c.req.param('date')
    if (!isValidDateKey(date)) return c.json({ error: 'Date must be a real date in YYYY-MM-DD format.' }, 400)

    const parsed = draftSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid journal entry: ${describeIssue(parsed.error)}.` }, 400)
    return c.json(store.save(date, parsed.data))
  })

  app.delete('/api/journal/:date', (c) => {
    const date = c.req.param('date')
    if (!isValidDateKey(date)) return c.json({ error: 'Date must be a real date in YYYY-MM-DD format.' }, 400)
    store.remove(date)
    return c.body(null, 204)
  })

  app.get('/api/songs', (c) => c.json(store.listSongLibrary()))

  app.delete('/api/songs/:id', (c) => {
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || !store.forgetSong(id)) return c.json({ error: 'That song is not in your library.' }, 404)
    return c.body(null, 204)
  })

  app.get('/api/daily/routines', (c) => c.json(daily.listRoutines()))

  app.post('/api/daily/routines', async (c) => {
    const parsed = newRoutineSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid routine: ${describeIssue(parsed.error)}.` }, 400)
    return c.json(daily.addRoutine(parsed.data.name, parsed.data.startOn, parsed.data.endOn), 201)
  })

  app.patch('/api/daily/routines/:id', async (c) => {
    const parsed = updateRoutineSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid routine: ${describeIssue(parsed.error)}.` }, 400)
    const routine = daily.changeRoutine(c.req.param('id'), parsed.data)
    return routine ? c.json(routine) : c.json({ error: 'No such routine.' }, 404)
  })

  app.delete('/api/daily/routines/:id', (c) => {
    return daily.removeRoutine(c.req.param('id')) ? c.body(null, 204) : c.json({ error: 'No such routine.' }, 404)
  })

  // Without from/to, returns everything (small data: routines times days).
  app.get('/api/daily/logs', (c) => {
    const from = c.req.query('from')
    const to = c.req.query('to')
    if (from === undefined && to === undefined) return c.json(daily.listLogs())
    if (!from || !to || !isValidDateKey(from) || !isValidDateKey(to)) {
      return c.json({ error: 'Give both from and to as YYYY-MM-DD, or neither.' }, 400)
    }
    return c.json(daily.listLogs({ from, to }))
  })

  app.put('/api/daily/logs/:routineId/:date', async (c) => {
    const date = c.req.param('date')
    if (!isValidDateKey(date)) return c.json({ error: 'Date must be a real date in YYYY-MM-DD format.' }, 400)
    const parsed = setLogSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid time: ${describeIssue(parsed.error)}.` }, 400)
    return daily.setLog(c.req.param('routineId'), date, parsed.data.seconds)
      ? c.body(null, 204)
      : c.json({ error: 'No such routine.' }, 404)
  })

  // --- Daily: long-term goals

  app.get('/api/daily/goals', (c) => c.json(daily.listGoals()))

  app.post('/api/daily/goals', async (c) => {
    const parsed = newGoalSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid goal: ${describeIssue(parsed.error)}.` }, 400)
    return c.json(daily.addGoal(parsed.data.title), 201)
  })

  app.patch('/api/daily/goals/:id', async (c) => {
    const parsed = updateGoalSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid goal: ${describeIssue(parsed.error)}.` }, 400)
    const goal = daily.changeGoal(c.req.param('id'), parsed.data)
    return goal ? c.json(goal) : c.json({ error: 'No such goal.' }, 404)
  })

  app.delete('/api/daily/goals/:id', (c) => {
    return daily.removeGoal(c.req.param('id')) ? c.body(null, 204) : c.json({ error: 'No such goal.' }, 404)
  })

  // --- Daily: side quests done outside routines, per day

  app.get('/api/daily/quests/:date', (c) => {
    const date = c.req.param('date')
    if (!isValidDateKey(date)) return c.json({ error: 'Date must be a real date in YYYY-MM-DD format.' }, 400)
    return c.json(daily.listQuests(date))
  })

  app.post('/api/daily/quests', async (c) => {
    const parsed = newSideQuestSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid side quest: ${describeIssue(parsed.error)}.` }, 400)
    return c.json(daily.addQuest(parsed.data.date, parsed.data.text), 201)
  })

  app.patch('/api/daily/quests/:id', async (c) => {
    const parsed = updateSideQuestSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid side quest: ${describeIssue(parsed.error)}.` }, 400)
    const quest = daily.changeQuest(c.req.param('id'), parsed.data.text)
    return quest ? c.json(quest) : c.json({ error: 'No such side quest.' }, 404)
  })

  app.delete('/api/daily/quests/:id', (c) => {
    return daily.removeQuest(c.req.param('id')) ? c.body(null, 204) : c.json({ error: 'No such side quest.' }, 404)
  })

  // --- Shelf: books, films, anime

  app.get('/api/shelf', (c) => c.json(shelf.list()))

  app.post('/api/shelf', async (c) => {
    const parsed = newShelfItemSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid item: ${describeIssue(parsed.error)}.` }, 400)
    return c.json(shelf.add(parsed.data), 201)
  })

  app.patch('/api/shelf/:id', async (c) => {
    const parsed = updateShelfItemSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: `Invalid item: ${describeIssue(parsed.error)}.` }, 400)
    const item = shelf.change(c.req.param('id'), parsed.data)
    return item ? c.json(item) : c.json({ error: 'No such item.' }, 404)
  })

  app.delete('/api/shelf/:id', (c) => {
    return shelf.delete(c.req.param('id')) ? c.body(null, 204) : c.json({ error: 'No such item.' }, 404)
  })

  // --- Stars: reasons to keep going

  app.get('/api/stars', (c) => c.json(stars.list()))

  app.post('/api/stars', async (c) => {
    const parsed = newStarSchema.safeParse(await c.req.json())
    if (!parsed.success) return c.json({ error: parsed.error.issues.at(0)?.message ?? 'Invalid star.' }, 400)
    return c.json(stars.add(parsed.data), 201)
  })

  app.post('/api/stars/:id/open', (c) => {
    const star = stars.open(c.req.param('id'))
    return star ? c.json(star) : c.json({ error: 'No such star.' }, 404)
  })

  app.delete('/api/stars/:id', (c) => {
    return stars.delete(c.req.param('id')) ? c.body(null, 204) : c.json({ error: 'No such star.' }, 404)
  })

  app.get('/api/backup', (c) => c.json(buildBackup(store, daily, shelf, stars)))

  app.post('/api/backup', async (c) => {
    // Re-validate on the server: never trust data just because the UI validated it.
    const backup = parseBackup(await c.req.text())
    return c.json({
      ...store.importEntries(backup.journal),
      ...daily.importDaily({
        routines: backup.routines,
        logs: backup.routineLogs,
        goals: backup.goals,
        quests: backup.sideQuests,
      }),
      ...shelf.importItems(backup.shelf),
      ...stars.importStars(backup.stars),
    })
  })

  if (backups) {
    app.get('/api/auto-backups', (c) => c.json({ dir: backups.dir, files: backups.list() }))
    app.post('/api/auto-backups', (c) => c.json(backups.create(), 201))
  }

  app.notFound((c) => c.json({ error: 'No such route.' }, 404))

  app.onError((error, c) => {
    if (error instanceof BackupError) return c.json({ error: error.message }, 400)
    if (error instanceof LimitError) return c.json({ error: error.message }, 409)
    if (error instanceof RoutineRangeError) return c.json({ error: error.message }, 400)
    if (error instanceof ChecklistMismatchError) {
      return c.json({ error: 'Yesterday\'s checklist changed. Reload the page and try again.' }, 409)
    }
    if (error instanceof SyntaxError) return c.json({ error: 'The request body is not valid JSON.' }, 400)
    console.error(error)
    return c.json({ error: 'The server hit an error. Check the terminal window for details.' }, 500)
  })

  return app
}
