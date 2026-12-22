/** Runtime configuration read from the environment. */
import path from 'node:path'

// Optional .env (e.g. SUPERAPP_DB=data/personal.db) so a private database stays out of git.
try {
  process.loadEnvFile('.env')
} catch {
  // No .env file: use the defaults.
}

/** Vite dev-server port. The API only accepts requests whose Host/Origin points at these ports. */
export const WEB_PORT = 5173

/** Port the API server listens on (env SUPERAPP_API_PORT, default 3001). */
export const API_PORT = Number(process.env.SUPERAPP_API_PORT ?? 3001)

/**
 * SQLite file holding all data. Defaults to `data/` in the project;
 * override with env SUPERAPP_DB (e.g. a OneDrive-synced folder).
 */
export const DB_PATH = path.resolve(process.env.SUPERAPP_DB ?? 'data/superapp.db')
