/** Request guards that keep the local API from being reached by other web pages. */
import type { MiddlewareHandler } from 'hono'

/** Every way to address this machine on the given ports: `localhost:5173`, `127.0.0.1:3001`, ... */
export function localHosts(ports: number[]): Set<string> {
  return new Set(ports.flatMap((port) => [`localhost:${port}`, `127.0.0.1:${port}`]))
}

/**
 * Blocks attacks from other web pages open in the same browser, since the journal is private:
 * - DNS rebinding: only accept this machine's Host header.
 * - Cross-site requests: browsers always send Origin; only accept this app's own origin.
 */
export function hostGuard(allowedHosts: ReadonlySet<string>): MiddlewareHandler {
  const allowedOrigins = new Set([...allowedHosts].map((host) => `http://${host}`))

  return async (c, next) => {
    const host = c.req.header('host') ?? ''
    if (!allowedHosts.has(host)) {
      return c.json({ error: 'This address is not allowed.' }, 403)
    }
    const origin = c.req.header('origin')
    if (origin !== undefined && !allowedOrigins.has(origin)) {
      return c.json({ error: 'This request origin is not allowed.' }, 403)
    }
    await next()
  }
}

/**
 * Requires `Content-Type: application/json` on writes. Browsers must preflight that type,
 * so foreign pages cannot silently post to the API.
 */
export const requireJsonBody: MiddlewareHandler = async (c, next) => {
  const method = c.req.method
  if (method === 'PUT' || method === 'POST') {
    const type = (c.req.header('content-type') ?? '').toLowerCase()
    if (!type.startsWith('application/json')) {
      return c.json({ error: 'A Content-Type: application/json header is required.' }, 415)
    }
  }
  await next()
}
