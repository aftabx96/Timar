import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

/*
  Trips and bookings: seats never go over the limit, volunteers come free as crew, cancelling
  frees the seats, and staff run the trip (edit, cancel, mark paid, attendance).
*/

process.env.NODE_ENV = 'test'
process.env.PGLITE_DIR = 'memory://'
process.env.DATABASE_URL = ''
process.env.SMTP_HOST = ''
process.env.STRIPE_SECRET_KEY = ''
const { mkdtempSync } = await import('node:fs')
const { tmpdir } = await import('node:os')
const { join } = await import('node:path')
process.env.RECEIPT_DIR = mkdtempSync(join(tmpdir(), 'timar-trip-receipts-'))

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
  assert.equal((await api('POST', '/api/auth/login/password', { email, password: DEMO_PASSWORD })).status, 200)
  return api
}

// a date some days from today, as YYYY-MM-DD
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const trip = { title: 'Test drive, Buddo Island', kind: 'drive', date: inDays(10), leavesAt: '07:30', from: 'Rehri Goth jetty', seats: 5, price: 2000, summary: 'Small test boat.' }

test('trips: staff add a trip, people book up to the seat limit, volunteers come as crew', async () => {
  const admin = await signedIn('admin@timar.com')
  const sponsor = await signedIn('sponsor@timar.com')
  assert.equal((await sponsor('POST', '/api/admin/trips', trip)).status, 403)
  const bad = await admin('POST', '/api/admin/trips', { ...trip, leavesAt: '7am', seats: 0 })
  assert.equal(bad.status, 400)
  assert.equal(bad.body.error.fields.leavesAt, 'Enter when the boat leaves, like 07:00.')
  const made = (await admin('POST', '/api/admin/trips', trip)).body.trip
  assert.equal(made.left, 5)

  // anyone can see it, with seats left
  const listed = (await client()('GET', '/api/trips')).body.trips.find((t) => t.id === made.id)
  assert.equal(listed.left, 5)

  // book 3 of 5: Rs. 2,000 a seat, waiting for payment
  const mine = await sponsor('POST', '/api/me/bookings', { tripId: made.id, seats: 3 })
  assert.equal(mine.status, 201)
  assert.equal(mine.body.booking.amount, 6000)
  assert.equal(mine.body.booking.status, 'pending')
  assert.match(mine.body.booking.reference, /^TRB-\d{4}$/)
  assert.equal((await sponsor('POST', '/api/me/bookings', { tripId: made.id, seats: 1 })).status, 409) // one booking per trip

  // only 2 left: asking for 3 is refused with the number that is left
  const company = await signedIn('company@timar.com')
  const tooMany = await company('POST', '/api/me/bookings', { tripId: made.id, seats: 3 })
  assert.equal(tooMany.status, 409)
  assert.match(tooMany.body.error.message, /^Only 2 seats left/)

  // a volunteer joins as crew: free and confirmed, one seat only
  const volunteer = await signedIn('volunteer@timar.com')
  assert.equal((await volunteer('POST', '/api/me/bookings', { tripId: made.id, seats: 2 })).status, 400)
  const crew = (await volunteer('POST', '/api/me/bookings', { tripId: made.id, seats: 1 })).body.booking
  assert.equal(crew.amount, 0)
  assert.equal(crew.status, 'paid')
  assert.equal(crew.paidBy, 'free')

  const taken = await company('POST', '/api/me/bookings', { tripId: made.id, seats: 1 })
  assert.equal(taken.status, 201)
  const full = await sponsor('POST', '/api/me/bookings', { tripId: made.id, seats: 1 })
  assert.equal(full.status, 409) // sponsor already booked; and the trip is now full
  assert.equal((await admin('POST', '/api/me/bookings', { tripId: made.id, seats: 1 })).status, 403) // staff do not book

  // staff cannot shrink the boat below what is booked
  const shrink = await admin('PUT', `/api/admin/trips/${made.id}`, { ...trip, seats: 3 })
  assert.equal(shrink.status, 400)
  assert.match(shrink.body.error.message, /^5 seats are already booked/)

  // cancelling frees the seats
  const cancelled = await company('DELETE', `/api/me/bookings/${taken.body.booking.id}`)
  assert.equal(cancelled.status, 200)
  assert.equal((await client()('GET', '/api/trips')).body.trips.find((t) => t.id === made.id).left, 1)
  assert.equal((await company('DELETE', `/api/me/bookings/${taken.body.booking.id}`)).status, 409)
  assert.equal((await sponsor('DELETE', `/api/me/bookings/${crew.id}`)).status, 404) // not theirs

  // staff mark the transfer paid, see the list and tick attendance on the day
  assert.equal((await admin('POST', `/api/admin/bookings/${mine.body.booking.id}/paid`)).status, 204)
  assert.equal((await admin('POST', `/api/admin/bookings/${mine.body.booking.id}/paid`)).status, 409)
  const list = (await admin('GET', `/api/admin/trips/${made.id}/bookings`)).body.bookings
  assert.equal(list.length, 3)
  assert.equal(list.find((b) => b.id === mine.body.booking.id).paidBy, 'transfer')
  assert.equal(list.find((b) => b.id === mine.body.booking.id).user.phone, '+92 300 1112233')
  assert.equal((await admin('PUT', `/api/admin/bookings/${crew.id}/attended`, { attended: true })).status, 409) // not the day yet

  // the trip day: bookings close, attendance opens
  assert.equal((await admin('PUT', `/api/admin/trips/${made.id}`, { ...trip, date: inDays(0) })).status, 200)
  assert.match((await company('POST', '/api/me/bookings', { tripId: made.id, seats: 1 })).body.error.message, /^Booking for .* has closed/)
  assert.equal((await sponsor('DELETE', `/api/me/bookings/${mine.body.booking.id}`)).status, 409) // too late to cancel
  assert.equal((await admin('PUT', `/api/admin/bookings/${crew.id}/attended`, { attended: true })).status, 204)
  const ticked = (await admin('GET', `/api/admin/trips/${made.id}/bookings`)).body.bookings.find((b) => b.id === crew.id)
  assert.equal(ticked.attended, true)
  assert.equal((await admin('PUT', `/api/admin/bookings/${taken.body.booking.id}/attended`, { attended: true })).status, 409) // cancelled

  // the sponsor's own list shows the trip with its details
  const theirs = (await sponsor('GET', '/api/me/bookings')).body.bookings.find((b) => b.id === mine.body.booking.id)
  assert.equal(theirs.trip.title, 'Test drive, Buddo Island')
  assert.equal(theirs.trip.date, inDays(0))
  assert.equal(theirs.status, 'paid')

  // a trip with bookings is cancelled, not deleted; an empty one can be deleted
  assert.equal((await admin('DELETE', `/api/admin/trips/${made.id}`)).status, 409)
  const empty = (await admin('POST', '/api/admin/trips', { ...trip, title: 'Empty test trip' })).body.trip
  assert.equal((await admin('DELETE', `/api/admin/trips/${empty.id}`)).status, 204)
  const off = await admin('PUT', `/api/admin/trips/${made.id}`, { ...trip, date: inDays(0), status: 'cancelled' })
  assert.equal(off.body.trip.status, 'cancelled')
  assert.equal((await client()('GET', '/api/trips')).body.trips.some((t) => t.id === made.id), false)
})

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

test('booking proof: after a transfer the person sends the transaction ID and receipt, staff see it', async () => {
  const admin = await signedIn('admin@timar.com')
  const made = (await admin('POST', '/api/admin/trips', { ...trip, title: 'Proof test trip', date: inDays(12) })).body.trip
  const sponsor = await signedIn('sponsor@timar.com')
  const booking = (await sponsor('POST', '/api/me/bookings', { tripId: made.id, seats: 2 })).body.booking
  assert.equal(booking.proof.sentAt, null)

  const proof = `/api/me/bookings/${booking.id}/proof`
  const missing = await sponsor('PUT', proof, { transactionId: 'JC-1234567' })
  assert.equal(missing.status, 400)
  assert.equal(missing.body.error.field, 'receipt')
  const sent = await sponsor('PUT', proof, { transactionId: 'jc-1234567', receipt: PNG })
  assert.equal(sent.status, 200)
  assert.equal(sent.body.booking.proof.transactionId, 'JC-1234567')
  assert.ok(sent.body.booking.proof.sentAt)

  // staff see the proof and can open the receipt; others cannot
  const listed = (await admin('GET', '/api/admin/trips')).body.trips.find((t) => t.id === made.id)
  assert.equal(listed.waiting, 1)
  assert.equal(listed.due, 4000) // 2 seats at Rs. 2,000, not paid yet
  assert.equal(listed.collected, 0)
  assert.equal(listed.proofs, 1) // one booking with proof to check
  const row = (await admin('GET', `/api/admin/trips/${made.id}/bookings`)).body.bookings.find((b) => b.id === booking.id)
  assert.equal(row.proof.hasReceipt, true)
  assert.equal((await fetch(`${base}/api/admin/bookings/${booking.id}/receipt`)).status, 401)
  const company = await signedIn('company@timar.com')
  assert.equal((await company('GET', `/api/me/bookings/${booking.id}/receipt`)).status, 404)

  // once paid, no more proof, and the money shows on the trip
  assert.equal((await admin('POST', `/api/admin/bookings/${booking.id}/paid`)).status, 204)
  assert.equal((await admin('GET', '/api/admin/trips')).body.trips.find((t) => t.id === made.id).collected, 4000)
  assert.equal((await sponsor('PUT', proof, { transactionId: 'JC-7654321', receipt: PNG })).status, 409)
})
