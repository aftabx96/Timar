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
const { mkdtempSync } = await import('node:fs')
const { tmpdir } = await import('node:os')
const { join } = await import('node:path')
process.env.RECEIPT_DIR = mkdtempSync(join(tmpdir(), 'timar-receipts-'))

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
  assert.equal(kd014.adopter, null) // a private adopter is not named on the public list
  assert.equal(kd014.adopted, true)
  assert.equal(list.body.plots.find((p) => p.code === 'KD-027').adopter, 'Indus Textiles Ltd')

  assert.equal((await guest('POST', '/api/admin/plots', newPlot)).status, 401)
  const sponsor = await signedIn('sponsor@timar.com')
  assert.equal((await sponsor('POST', '/api/admin/plots', newPlot)).status, 403)

  const admin = await signedIn('admin@timar.com')
  // the server numbers new plots by site: BU-003 is the highest on Buddo Island, so BU-004 comes next
  assert.equal((await admin('GET', '/api/admin/plots/next-code?site=Buddo%20Island')).body.code, 'BU-004')
  const made = await admin('POST', '/api/admin/plots', { ...newPlot, code: 'XX-999' }) // a code sent along is ignored
  assert.equal(made.status, 201)
  assert.equal(made.body.plot.code, 'BU-004')
  const second = await admin('POST', '/api/admin/plots', newPlot)
  assert.equal(second.body.plot.code, 'BU-005')
  assert.equal((await admin('DELETE', `/api/admin/plots/${second.body.plot.id}`)).status, 204)
  assert.equal((await admin('GET', '/api/admin/plots/next-code?site=Kaderu%20Island')).body.code, 'KD-032')
  assert.equal((await admin('GET', '/api/admin/plots/next-code?site=Keti%20Bandar')).body.code, 'KB-001')

  const edited = await admin('PUT', `/api/admin/plots/${made.body.plot.id}`, { ...newPlot, code: made.body.plot.code, seedlings: 650 })
  assert.equal(edited.body.plot.seedlings, 650)

  // an outline needs at least four corners
  const outline = [[24.734, 67.204], [24.735, 67.206], [24.733, 67.207], [24.7325, 67.205]]
  const same = { ...newPlot, code: made.body.plot.code }
  assert.equal((await admin('PUT', `/api/admin/plots/${made.body.plot.id}`, { ...same, boundary: outline.slice(0, 3) })).status, 400)
  const drawn = await admin('PUT', `/api/admin/plots/${made.body.plot.id}`, { ...same, boundary: outline })
  assert.deepEqual(drawn.body.plot.boundary, outline)
  assert.equal(kd014.boundary.length, 4) // seeded outline

  // detail: adopters and surveys with their stake photos, for staff only
  assert.equal((await sponsor('GET', `/api/admin/plots/${kd014.id}`)).status, 403)
  const detail = await admin('GET', `/api/admin/plots/${kd014.id}`)
  assert.equal(detail.status, 200)
  assert.equal(detail.body.adoptions.length, 1)
  assert.equal(detail.body.adoptions[0].email, 'sponsor@timar.com')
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

test('adoptions: adopters place them, pay by transfer with a reference, and can cancel unpaid ones', async () => {
  const guest = client()
  assert.equal((await guest('POST', '/api/me/adoptions', { quantity: 5 })).status, 401)
  const volunteer = await signedIn('volunteer@timar.com')
  assert.equal((await volunteer('POST', '/api/me/adoptions', { quantity: 5 })).status, 403) // staff and volunteers do not adopt

  const company = await signedIn('company@timar.com')
  assert.equal((await company('POST', '/api/me/adoptions', { quantity: 0 })).status, 400)
  assert.equal((await company('POST', '/api/me/adoptions', { quantity: 12 })).status, 400) // in fives only
  const placed = await company('POST', '/api/me/adoptions', { quantity: 15 })
  assert.equal(placed.status, 201)
  assert.equal(placed.body.adoption.status, 'pending')
  assert.equal(placed.body.adoption.amount, 4500) // Rs. 300 a mangrove
  assert.match(placed.body.adoption.reference, /^TMR-\d{4,}$/)
  const mine = (await company('GET', '/api/me/adoptions')).body.adoptions
  assert.equal(mine[0].id, placed.body.adoption.id) // newest first

  // staff see the same reference, to match it with the transfer
  const admin = await signedIn('admin@timar.com')
  const row = (await admin('GET', '/api/admin/adoptions')).body.adoptions.find((a) => a.id === placed.body.adoption.id)
  assert.equal(row.reference, placed.body.adoption.reference)

  // only its owner can cancel it, and only before it is paid
  const sponsor = await signedIn('sponsor@timar.com')
  assert.equal((await sponsor('DELETE', `/api/me/adoptions/${placed.body.adoption.id}`)).status, 404)
  assert.equal((await company('DELETE', `/api/me/adoptions/${placed.body.adoption.id}`)).status, 204)
  assert.equal((await company('DELETE', `/api/me/adoptions/${placed.body.adoption.id}`)).status, 404)
  const paid = mine.find((a) => a.status === 'paid')
  assert.equal((await company('DELETE', `/api/me/adoptions/${paid.id}`)).status, 409) // paid ones stay
})

test('errors say what went wrong and which field to fix', async () => {
  const admin = await signedIn('admin@timar.com')
  // a missing field is named, and the other fields that need fixing are listed
  const bad = await admin('POST', '/api/admin/plots', { code: 'KD-050', seedlings: 'lots' })
  assert.equal(bad.status, 400)
  assert.match(bad.body.error.message, /^Site is required\. Also check: Species, Planting date, Seedlings\.$/)
  assert.equal(bad.body.error.fields.seedlings, 'Seedlings must be a number.')

  // the wrong role is told who it is for and who they are
  const sponsor = await signedIn('sponsor@timar.com')
  const denied = await sponsor('GET', '/api/admin/plots/1')
  assert.equal(denied.status, 403)
  assert.equal(denied.body.error.message, 'Only admins and field coordinators can do this. You are signed in as a visitor.')

  // things that are gone say what they were
  assert.match((await admin('GET', '/api/admin/plots/99999')).body.error.message, /no plot with that number/)
  assert.match((await admin('POST', '/api/admin/adoptions/99999/paid')).body.error.message, /no adoption TMR-99999/)
  assert.match((await admin('GET', '/api/admin/nothing-here')).body.error.message, /no GET \/api\/admin\/nothing-here/)
  assert.match((await client()('GET', '/api/me/plots')).body.error.message, /^Sign in to do this/)
})

// a 1x1 PNG, standing in for a screenshot of a JazzCash receipt
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

test('payment proof: the adopter sends a transaction ID and receipt, staff accept or turn it down', async () => {
  const sponsor = await signedIn('sponsor@timar.com')
  const { adoption } = (await sponsor('POST', '/api/me/adoptions', { quantity: 5 })).body
  assert.equal(adoption.proof.sentAt, null)
  const proof = `/api/me/adoptions/${adoption.id}/proof`

  // the transaction ID is checked and the problem explained
  const short = await sponsor('PUT', proof, { transactionId: 'ab' })
  assert.equal(short.status, 400)
  assert.equal(short.body.error.field, 'transactionId')
  assert.match(short.body.error.message, /transaction ID from your bank or JazzCash/)
  assert.equal((await sponsor('PUT', proof, { transactionId: 'Your payment of Rs. 900 was sent!' })).status, 400)
  assert.equal((await sponsor('PUT', proof, { transactionId: 'TX12345', receipt: 'data:image/png;base64,aGVsbG8=' })).status, 400) // not really an image
  const noReceipt = await sponsor('PUT', proof, { transactionId: 'TX12345' })
  assert.equal(noReceipt.status, 400) // the receipt is required
  assert.equal(noReceipt.body.error.fields.receipt, 'Attach a screenshot of the payment receipt from your bank or JazzCash app.')

  const sent = await sponsor('PUT', proof, { transactionId: 'jc-0099887766', receipt: PNG })
  assert.equal(sent.status, 200)
  assert.equal(sent.body.adoption.proof.transactionId, 'JC-0099887766')
  assert.equal(sent.body.adoption.proof.hasReceipt, true)
  assert.ok(sent.body.adoption.proof.sentAt)

  // the receipt is private: its owner and staff can open it, nobody else
  const mine = await fetch(`${base}/api/me/adoptions/${adoption.id}/receipt`, { headers: { cookie: await cookieOf('sponsor@timar.com') } })
  assert.equal(mine.status, 200)
  assert.equal(mine.headers.get('content-type'), 'image/png')
  const company = await signedIn('company@timar.com')
  assert.equal((await company('GET', `/api/me/adoptions/${adoption.id}/receipt`)).status, 404)
  assert.equal((await company('GET', `/api/admin/adoptions/${adoption.id}/receipt`)).status, 403)
  const staff = await fetch(`${base}/api/admin/adoptions/${adoption.id}/receipt`, { headers: { cookie: await cookieOf('admin@timar.com') } })
  assert.equal(staff.status, 200)

  // staff turn it down with a reason; the adopter sees it and can send again
  const admin = await signedIn('admin@timar.com')
  const reject = `/api/admin/adoptions/${adoption.id}/reject-proof`
  assert.equal((await admin('POST', reject, { reason: 'no' })).status, 400)
  assert.equal((await admin('POST', reject, { reason: 'No transfer with this ID reached our account.' })).status, 204)
  assert.equal((await admin('POST', reject, { reason: 'No transfer with this ID reached our account.' })).status, 409) // nothing left to turn down
  let back = (await sponsor('GET', '/api/me/adoptions')).body.adoptions.find((a) => a.id === adoption.id)
  assert.equal(back.proof.sentAt, null)
  assert.equal(back.proof.rejectedNote, 'No transfer with this ID reached our account.')

  assert.equal((await sponsor('PUT', proof, { transactionId: 'JC-0099887767', receipt: PNG })).status, 200)
  const row = (await admin('GET', '/api/admin/adoptions')).body.adoptions.find((a) => a.id === adoption.id)
  assert.equal(row.proof.transactionId, 'JC-0099887767')
  assert.equal(row.proof.hasReceipt, true)
  assert.equal(row.proof.rejectedNote, null)

  // once paid, no more proof
  assert.equal((await admin('POST', `/api/admin/adoptions/${adoption.id}/paid`)).status, 204)
  assert.equal((await sponsor('PUT', proof, { transactionId: 'JC-123456', receipt: PNG })).status, 409)
})

async function cookieOf(email) {
  const res = await fetch(`${base}/api/auth/login/password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  })
  return res.headers.get('set-cookie').split(';')[0]
}

test('profile: people edit their own details, and the details that fit their kind of account', async () => {
  const notify = { surveys: true, trips: false, news: true }
  const sponsor = await signedIn('sponsor@timar.com')
  assert.equal((await client()('PUT', '/api/me/account', {})).status, 401)

  const bad = await sponsor('PUT', '/api/me/account', { name: 'A', phone: '123', notify, details: { city: '' } })
  assert.equal(bad.status, 400)
  assert.equal(bad.body.error.fields.name, 'Enter your full name, at least 2 letters.')
  assert.equal(bad.body.error.fields.phone, 'Enter a phone number like 0300 1234567.')
  assert.equal(bad.body.error.fields.city, 'Enter the city you live in.')

  const ok = await sponsor('PUT', '/api/me/account', {
    name: 'Ayesha S. Siddiqui',
    phone: '0300 1112234',
    bio: 'Adopter since April.',
    notify,
    details: { city: 'Hyderabad', interests: ['Trips'] },
  })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.user.name, 'Ayesha S. Siddiqui')
  assert.equal(ok.body.user.profile.city, 'Hyderabad')
  assert.deepEqual(ok.body.user.profile.notify, notify)
  assert.equal(ok.body.user.email, 'sponsor@timar.com') // email stays as it is

  // a photo: set, kept when left out, removed with ''
  const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
  const base = { name: 'Ayesha Siddiqui', phone: '0300 1112233', notify, details: { city: 'Karachi', interests: [] } }
  assert.equal((await sponsor('PUT', '/api/me/account', { ...base, photo: PHOTO })).body.user.profile.photo, PHOTO)
  assert.equal((await sponsor('PUT', '/api/me/account', base)).body.user.profile.photo, PHOTO)
  assert.equal((await sponsor('PUT', '/api/me/account', { ...base, photo: '' })).body.user.profile.photo, null)

  // companies keep company details, volunteers their field details
  const company = await signedIn('company@timar.com')
  const wrongIndustry = await company('PUT', '/api/me/account', { ...base, details: { company: 'Indus Textiles Ltd', industry: 'Fishing', size: '500+' } })
  assert.match(wrongIndustry.body.error.message, /^Choose an industry: Manufacturing,/)
  const firm = await company('PUT', '/api/me/account', { ...base, name: 'Sana Rehman', details: { company: 'Indus Textiles Limited', industry: 'Manufacturing', size: '500+' } })
  assert.equal(firm.body.user.profile.company, 'Indus Textiles Limited')

  const volunteer = await signedIn('volunteer@timar.com')
  const field = await volunteer('PUT', '/api/me/account', {
    ...base,
    name: 'Bilal Hussain',
    details: { area: 'Rehri Goth', days: ['Sun'], boat: 'Yes', emergency: '0321 9998877' },
  })
  assert.equal(field.status, 200)
  assert.equal(field.body.user.profile.area, 'Rehri Goth')
  assert.equal(field.body.user.profile.emergency, '0321 9998877')
  assert.equal(field.body.user.role, 'volunteer')
})

test('profile: changing the password needs the current one', async () => {
  const volunteer = await signedIn('volunteer@timar.com')
  const wrong = await volunteer('PUT', '/api/me/password', { current: 'not-it-123', password: 'NewSecret99' })
  assert.equal(wrong.status, 400)
  assert.equal(wrong.body.error.field, 'current')
  assert.equal((await volunteer('PUT', '/api/me/password', { current: DEMO_PASSWORD, password: 'short' })).body.error.fields.password, 'Use at least 8 characters.')
  assert.equal((await volunteer('PUT', '/api/me/password', { current: DEMO_PASSWORD, password: DEMO_PASSWORD })).body.error.field, 'password')
  assert.equal((await volunteer('PUT', '/api/me/password', { current: DEMO_PASSWORD, password: 'NewSecret99' })).status, 204)

  const api = client()
  assert.equal((await api('POST', '/api/auth/login/password', { email: 'volunteer@timar.com', password: DEMO_PASSWORD })).status, 401)
  assert.equal((await api('POST', '/api/auth/login/password', { email: 'volunteer@timar.com', password: 'NewSecret99' })).status, 200)
})

test('plots: a later adoption goes into the adopter own plot or a new one, never someone else', async () => {
  const sponsor = await signedIn('sponsor@timar.com')
  const admin = await signedIn('admin@timar.com')
  const { adoption } = (await sponsor('POST', '/api/me/adoptions', { quantity: 10 })).body
  const plotUrl = `/api/admin/adoptions/${adoption.id}/plot`
  assert.equal((await admin('PUT', plotUrl, { plot: 'KD-014' })).status, 400) // not paid yet
  assert.equal((await admin('POST', `/api/admin/adoptions/${adoption.id}/paid`)).status, 204)

  // staff see which plots this adopter already has
  const row = (await admin('GET', '/api/admin/adoptions')).body.adoptions.find((a) => a.id === adoption.id)
  assert.deepEqual(row.userPlots, ['KD-014', 'KD-021'])

  const before = (await admin('GET', '/api/plots')).body.plots.find((p) => p.code === 'KD-014').seedlings
  const taken = await admin('PUT', plotUrl, { plot: 'KD-027' }) // the company's plot
  assert.equal(taken.status, 409)
  assert.match(taken.body.error.message, /belongs to another adopter/)

  const added = await admin('PUT', plotUrl, { plot: 'kd-014', note: 'Planted along the north edge.' })
  assert.equal(added.status, 200)
  assert.equal(added.body.added, true)
  const after = (await admin('GET', '/api/plots')).body.plots.find((p) => p.code === 'KD-014')
  assert.equal(after.seedlings, before + 10)
  assert.equal(after.adopter, 'Ayesha Siddiqui') // still one owner

  const mine = (await sponsor('GET', '/api/me/adoptions')).body.adoptions.find((a) => a.id === adoption.id)
  assert.equal(mine.plot, 'KD-014')
  assert.equal(mine.plotNote, 'Planted along the north edge.')
  assert.equal((await admin('PUT', plotUrl, { plot: 'KD-021' })).status, 409) // already planted
})
