/** Wires the stores, backups and HTTP server together and runs them. */
import fs from 'node:fs'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { createApp } from './app'
import { createBackupService } from './autoBackup'
import { API_PORT, DB_PATH, WEB_PORT } from './config'
import { openDatabase } from './db'
import { localHosts } from './guard'
import { createDailyStore } from './dailyStore'
import { createShelfStore } from './shelfStore'
import { createStarStore } from './starStore'
import { createJournalStore } from './journalStore'

/** Options for `start`. */
interface StartOptions {
  /** Also serve the built UI from `dist/` (`npm start` mode), no Vite needed. */
  serveWebApp: boolean
}

/** Opens the database, builds the app and starts the HTTP server. */
export function start({ serveWebApp }: StartOptions): void {
  if (serveWebApp && !fs.existsSync('dist/index.html')) {
    console.error('The dist/ folder is missing. Run `npm run build` first, or use `npm start` to build and run.')
    process.exit(1)
  }

  const db = openDatabase(DB_PATH)
  const store = createJournalStore(db)
  const daily = createDailyStore(db)
  const shelf = createShelfStore(db)
  const stars = createStarStore(db)
  const backups = createBackupService(db, path.join(path.dirname(DB_PATH), 'backups'))
  const app = createApp({ store, daily, shelf, stars, dbPath: DB_PATH, allowedHosts: localHosts([WEB_PORT, API_PORT]), backups })

  // One copy of the database per day: when the app starts, and again if it stays open past midnight.
  const dailyBackup = () => {
    try {
      const made = backups.ensureToday()
      if (made) console.log(`Backup created: ${path.join(backups.dir, made.name)}`)
    } catch (error) {
      console.error('Backup failed:', error)
    }
  }
  dailyBackup()
  const backupTimer = setInterval(dailyBackup, 60 * 60 * 1000)
  backupTimer.unref()

  if (serveWebApp) {
    app.use('/*', serveStatic({ root: './dist' }))
    app.get('*', serveStatic({ path: './dist/index.html' }))
  }

  // 127.0.0.1: reachable from this machine only, not from the LAN.
  const server = serve({ fetch: app.fetch, port: API_PORT, hostname: '127.0.0.1' }, () => {
    console.log(`Data file: ${DB_PATH}`)
    console.log(
      serveWebApp
        ? `Open the app at http://localhost:${API_PORT}`
        : `API listening on http://127.0.0.1:${API_PORT} (UI at http://localhost:${WEB_PORT})`,
    )
  })

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${API_PORT} is already in use, possibly by another superapp instance. Stop it and try again.`)
    } else {
      console.error(error)
    }
    process.exit(1)
  })

  const shutdown = () => {
    server.close()
    db.close()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
