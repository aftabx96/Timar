import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

/*
  Field work: plots, adoptions placed by users, trips and bookings, photo surveys and the public
  impact numbers. Runs against an in-memory database seeded with the demo accounts and field data.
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

function client() {
  let cookie = ''
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  }
}

async function signedIn(email) {
  const api = client()
  const r = await api('POST', '/api/auth/login/password', { email, password: DEMO_PASSWORD })
  assert.equal(r.status, 200)
  return api
}

const newPlot = { code: 'bu-010', site: 'Buddo Island', location: 'north tip', species: 'Avicennia marina', plantedOn: '2026-11-20', seedlings: 600 }

test('plots: public list, staff create, edit and delete, codes stay unique', async () => {
  const guest = client()
  const list = await guest('GET', '/api/plots')
  assert.equal(list.status, 200)
  const kd014 = list.body.plots.find((p) => p.code === 'KD-014')
  assert.equal(kd014.status, 'checked') // its latest survey is verified
  assert.equal(list.body.plots.find((p) => p.code === 'KR-009').status, 'review')
  assert.equal(list.body.plots.find((p) => p.code === 'KD-027').status, 'new')

  assert.equal((await guest('POST', '/api/admin/plots', newPlot)).status, 401)
  const sponsor = await signedIn('sponsor@timar.com')
  assert.equal((await sponsor('POST', '/api/admin/plots', newPlot)).status, 403)

  const admin = await signedIn('admin@timar.com')
  assert.equal((await admin('POST', '/api/admin/plots', { ...newPlot, code: 'buddo' })).status, 400)
  const made = await admin('POST', '/api/admin/plots', newPlot)
  assert.equal(made.status, 201)
  assert.equal(made.body.plot.code, 'BU-010')
  assert.equal((await admin('POST', '/api/admin/plots', newPlot)).status, 409)

  const edited = await admin('PUT', `/api/admin/plots/${made.body.plot.id}`, { ...newPlot, seedlings: 650 })
  assert.equal(edited.body.plot.seedlings, 650)

  // an outline needs at least three points
  const outline = [[24.734, 67.204], [24.735, 67.206], [24.733, 67.207]]
  assert.equal((await admin('PUT', `/api/admin/plots/${made.body.plot.id}`, { ...newPlot, boundary: outline.slice(0, 2) })).status, 400)
  const drawn = await admin('PUT', `/api/admin/plots/${made.body.plot.id}`, { ...newPlot, boundary: outline })
  assert.deepEqual(drawn.body.plot.boundary, outline)
  assert.equal(kd014.boundary.length, 4) // seeded outline

  // detail: adopters and surveys with their stake photos, for staff only
  assert.equal((await sponsor('GET', `/api/admin/plots/${kd014.id}`)).status, 403)
  const detail = await admin('GET', `/api/admin/plots/${kd014.id}`)
  assert.equal(detail.status, 200)
  assert.ok(detail.body.adoptions.some((a) => a.email === 'sponsor@timar.com' && a.quantity === 25))
  assert.equal(detail.body.surveys.length, 3)
  assert.equal(detail.body.surveys[0].title, 'Month 6 photo survey') // newest first
  assert.equal(detail.body.surveys[0].photos.length, 4)
  assert.equal((await admin('GET', '/api/admin/plots/99999')).status, 404)

  // an adopter sees only the plots their paid adoptions went into, with verified surveys only
  const mine = (await sponsor('GET', '/api/me/plots')).body.plots
  assert.deepEqual(mine.map((p) => p.code).sort(), ['KD-014', 'KD-021'])
  assert.equal(mine.find((p) => p.code === 'KD-014').mine, 25)
  assert.equal(mine.find((p) => p.code === 'KD-014').surveys.length, 3)
  assert.equal(mine.find((p) => p.code === 'KD-021').surveys.length, 0) // its survey is only assigned
  assert.equal((await guest('GET', '/api/me/plots')).status, 401)

  // a plot with surveys is part of the record and cannot be deleted
  assert.equal((await admin('DELETE', `/api/admin/plots/${kd014.id}`)).status, 409)
  assert.equal((await admin('DELETE', `/api/admin/plots/${made.body.plot.id}`)).status, 204)
})
