import { config } from './config.js'
import { getDb, closeDb } from './db/index.js'
import { migrate } from './db/migrate.js'
import { seedDemoUsers, seedFieldWork } from './db/seed.js'
import { seedContent } from './db/seedContent.js'
import { createApp } from './app.js'

// A hosted database that has been asleep (Neon free tier) can take a while to answer the first time.
// Instead of crashing, try the setup again a few times, waiting a little longer each time.
const TRIES = 6
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const cannotConnect = (e) => /timeout|terminated|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN/i.test(`${e.code} ${e.message}`)

async function setup() {
  await migrate()
  if (!config.isProd) {
    await seedDemoUsers()
    await seedFieldWork()
  }
  await seedContent()
}

const db = await getDb()
for (let i = 1; ; i++) {
  try {
    await setup()
    break
  } catch (e) {
    if (!cannotConnect(e) || i === TRIES) throw e
    const wait = 2000 * i
    console.warn(`[db] could not reach the database (${e.message}). Try ${i + 1} of ${TRIES} in ${wait / 1000} s.`)
    await sleep(wait)
  }
}

const server = createApp().listen(config.port, () => {
  console.log(`Timar API on http://localhost:${config.port} (${db.driver}${config.exposeDevCodes ? ', codes printed here' : ''})`)
})
// the usual cause: an older backend window is still open, so sign in would reach that one or nothing
server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e
  console.error(`\nPort ${config.port} is already in use, so this backend cannot start. Another Timar backend is probably still running:`)
  console.error('close that window (or press Ctrl+C in it) and start this one again.\n')
  process.exit(1)
})

const shutdown = () => server.close(() => closeDb().then(() => process.exit(0)))
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
