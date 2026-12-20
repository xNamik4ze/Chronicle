/** Server call failure: carries the HTTP `status`, or 0 if the server was unreachable. */
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Calls the app API. Returns parsed JSON, or `undefined` for HTTP 204. Throws `ApiError` on failure. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      ...init,
      // The server only accepts JSON with a Content-Type header (see server/guard.ts).
      headers: { ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    })
  } catch {
    throw new ApiError('Cannot reach the journal server. Check that the terminal running the app is still open.', 0)
  }

  if (!response.ok) {
    let message = `The server returned an error (${response.status}).`
    try {
      const body = (await response.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      // If the error body is unreadable, keep the default message above.
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** User-facing message: from `ApiError` if it is one, otherwise the fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback
}

/** Basic server facts returned by `/api/info`. */
export interface ServerInfo {
  /** Absolute path of the SQLite file. */
  dbPath: string
  entryCount: number
  routineCount: number
}

/** Fetches server info (database path and counts). */
export function getServerInfo(): Promise<ServerInfo> {
  return apiFetch<ServerInfo>('/api/info')
}

/** One automatic copy of the database. */
export interface AutoBackupFile {
  name: string
  size: number
  createdAt: string
}

/** Lists the automatic backups (newest first) and the folder they are in. */
export function getAutoBackups(): Promise<{ dir: string; files: AutoBackupFile[] }> {
  return apiFetch('/api/auto-backups')
}

/** Makes a database copy right now. */
export function createAutoBackup(): Promise<AutoBackupFile> {
  return apiFetch('/api/auto-backups', { method: 'POST', body: '{}' })
}
