import net from 'node:net'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { API_PORT, WEB_PORT } from './server/config.ts'

/** Max time to hold an /api request while the SQLite server starts. */
const API_WAIT_MS = 20_000

/** Resolves true if something accepts TCP connections on the local port. */
function canConnect(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => {
      socket.destroy()
      resolve(false)
    })
  })
}

/** Polls the port until it accepts connections or the timeout passes. */
async function waitForPort(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (!(await canConnect(port))) {
    if (Date.now() > deadline) return false
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  return true
}

/**
 * Dev-only plugin: holds /api requests until the SQLite server is up (Vite starts first, and
 * `tsx watch` restarts the server on edits), instead of letting the proxy fail with ECONNREFUSED.
 */
function waitForApi(): Plugin {
  return {
    name: 'superapp:wait-for-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api')) {
          next()
          return
        }
        void waitForPort(API_PORT, API_WAIT_MS).then((ready) => {
          if (ready) {
            next()
            return
          }
          res.statusCode = 503
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(
            JSON.stringify({
              error: 'The journal server is not running. Check the terminal running `npm run dev`, then press Retry.',
            }),
          )
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), waitForApi()],
  build: {
    // The 3D jar (three.js + physics) is its own on-demand chunk and is expected to be large.
    chunkSizeWarningLimit: 800,
  },
  server: {
    // The API only accepts Host localhost:5173 (see server/guard.ts), so the port is fixed:
    // if Vite fell back to another port, every API call would be rejected.
    port: WEB_PORT,
    strictPort: true,
    // Forward /api to the SQLite server (default port 3001, see server/config.ts).
    proxy: { '/api': `http://127.0.0.1:${API_PORT}` },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
})