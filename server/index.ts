/** CLI entry point. Checks the Node version before loading `node:sqlite` so older runtimes get a clear error. */
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(
    `superapp requires Node 22.13 or newer (you are running ${process.versions.node}). ` +
      'Install the latest LTS from nodejs.org and try again.',
  )
  process.exit(1)
}

const { start } = await import('./start')
start({ serveWebApp: process.argv.includes('--static') })
