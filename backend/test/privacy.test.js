import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

/*
  The public plot list never names a private adopter; companies are named, and staff see everyone.
*/

process.env.NODE_ENV = 'test'
process.env.PGLITE_DIR = 'memory://'
process.env.DATABASE_URL = ''
process.env.SMTP_HOST = ''

const { createApp } = await import('../src/app.js')
const { migrate } = await import('../src/db/migrate.js')
const { seedDemoUsers, seedFieldWork, DEMO_PASSWORD } = await import('../src/db/seed.js')
const { closeDb } = await import('../src/db/index.js')

let server
let base

before(async () => {
  await migrate()
  await seedDemoUsers()
  await seedFieldWork()
  server = createApp().listen(0)
  base = `http://localhost:${server.address().port}`
})

after(async () => {
  server.close()
  await closeDb()
})

const get = async (path, cookie) => {
  const res = await fetch(base + path, { headers: cookie ? { cookie } : {} })
  return { status: res.status, body: await res.json() }
}

test('public plots: a private adopter is not named, a company is; staff see everyone', async () => {
  const guest = (await get('/api/plots')).body.plots
  const kd014 = guest.find((p) => p.code === 'KD-014')
  assert.equal(kd014.adopter, null)
  assert.equal(kd014.adopted, true)
  assert.equal(guest.find((p) => p.code === 'BU-003').adopter, 'Indus Textiles Ltd')

  const login = await fetch(`${base}/api/auth/login/password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@timar.com', password: DEMO_PASSWORD }),
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  assert.equal((await get('/api/plots', cookie)).body.plots.find((p) => p.code === 'KD-014').adopter, 'Ayesha Siddiqui')
})
