import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

/*
  Paying by card in Stripe test mode. Stripe itself is replaced by a small stand-in that answers
  like Stripe's API, so the test runs offline and can make a checkout come back paid, unpaid or
  for the wrong amount.
*/

process.env.NODE_ENV = 'test'
process.env.PGLITE_DIR = 'memory://'
process.env.DATABASE_URL = ''
process.env.SMTP_HOST = ''
process.env.STRIPE_SECRET_KEY = 'sk_test_timarStandIn'

// the stand-in Stripe: checkouts live in this map; anything else goes to the real fetch
const checkouts = new Map()
const realFetch = globalThis.fetch
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (!u.startsWith('https://api.stripe.com/')) return realFetch(url, opts)
  assert.equal(opts.headers.authorization, 'Bearer sk_test_timarStandIn')
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  if (opts.method === 'POST' && u.endsWith('/v1/checkout/sessions')) {
    const f = new URLSearchParams(String(opts.body))
    const id = `cs_test_${checkouts.size + 1}abc`
    const s = {
      id,
      url: `https://checkout.stripe.com/c/pay/${id}`,
      amount_total: Number(f.get('line_items[0][price_data][unit_amount]')),
      currency: f.get('line_items[0][price_data][currency]'),
      metadata: Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v])),
      success_url: f.get('success_url'),
      payment_status: 'unpaid',
      payment_intent: null,
    }
    checkouts.set(id, s)
    return reply(s)
  }
  const m = u.match(/\/v1\/checkout\/sessions\/([^/?]+)$/)
  if (opts.method === 'GET' && m) return checkouts.has(m[1]) ? reply(checkouts.get(m[1])) : reply({ error: { message: 'No such checkout.session' } }, 404)
  return reply({ error: { message: 'unknown stand-in call' } }, 400)
}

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
  globalThis.fetch = realFetch
})

function client() {
  let cookie = ''
  return async (method, path, body, headers = {}) => {
    const res = await realFetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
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

test('card payment: only a paid Stripe checkout for this adoption and amount marks it paid', async () => {
  const sponsor = await signedIn('sponsor@timar.com')
  assert.equal((await sponsor('GET', '/api/me/adoptions')).body.cards, true) // a test key switches cards on

  const { adoption } = (await sponsor('POST', '/api/me/adoptions', { quantity: 5 })).body
  const start = await sponsor('POST', `/api/me/adoptions/${adoption.id}/checkout`, null, { origin: 'http://localhost:5174' })
  assert.equal(start.status, 200)
  assert.match(start.body.url, /^https:\/\/checkout\.stripe\.com\//)
  const s = [...checkouts.values()].at(-1)
  assert.equal(s.amount_total, 1500 * 100) // Rs. 1,500 in paisa
  assert.equal(s.currency, 'pkr')
  assert.match(s.success_url, /^http:\/\/localhost:5174\/dashboard\?checkout=done/) // back to the site they came from

  // someone else cannot pay or confirm it, and an unpaid checkout changes nothing
  const company = await signedIn('company@timar.com')
  assert.equal((await company('POST', `/api/me/adoptions/${adoption.id}/checkout`)).status, 404)
  const confirm = `/api/me/adoptions/${adoption.id}/checkout/confirm`
  const unpaid = await sponsor('POST', confirm, { session: s.id })
  assert.equal(unpaid.status, 402)
  assert.match(unpaid.body.error.message, /has not received this card payment/)

  // paid, but for a different amount: refused
  s.payment_status = 'paid'
  s.payment_intent = 'pi_test_123'
  s.amount_total = 100
  assert.equal((await sponsor('POST', confirm, { session: s.id })).status, 409)

  // paid in full: the adoption is paid by card, and confirming again is harmless
  s.amount_total = 1500 * 100
  const ok = await sponsor('POST', confirm, { session: s.id })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.adoption.status, 'paid')
  assert.equal(ok.body.adoption.paidBy, 'card')
  assert.equal(ok.body.adoption.proof.transactionId, 'PI_TEST_123')
  assert.equal((await sponsor('POST', confirm, { session: s.id })).body.already, true)
  assert.equal((await sponsor('POST', `/api/me/adoptions/${adoption.id}/checkout`)).status, 409) // nothing left to pay

  // a checkout made for another adoption cannot be used to mark this one paid
  const other = (await sponsor('POST', '/api/me/adoptions', { quantity: 5 })).body.adoption
  const wrong = await sponsor('POST', `/api/me/adoptions/${other.id}/checkout/confirm`, { session: s.id })
  assert.equal(wrong.status, 400)
  assert.equal((await sponsor('POST', `/api/me/adoptions/${other.id}/checkout/confirm`, { session: 'cs_live_x' })).status, 400)

  // staff see it as paid by card
  const admin = await signedIn('admin@timar.com')
  const row = (await admin('GET', '/api/admin/adoptions')).body.adoptions.find((a) => a.id === adoption.id)
  assert.equal(row.paidBy, 'card')
})

test('card payment for trip seats: paid on Stripe, then confirmed by the server', async () => {
  const admin = await signedIn('admin@timar.com')
  const date = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10)
  const trip = (await admin('POST', '/api/admin/trips', { title: 'Card test safari', kind: 'safari', date, leavesAt: '08:30', from: 'Rehri Goth jetty', seats: 10, price: 2000 })).body.trip
  const company = await signedIn('company@timar.com')
  const booking = (await company('POST', '/api/me/bookings', { tripId: trip.id, seats: 2 })).body.booking
  assert.equal((await company('GET', '/api/me/bookings')).body.cards, true)

  const start = await company('POST', `/api/me/bookings/${booking.id}/checkout`, null, { origin: 'http://localhost:5173' })
  assert.equal(start.status, 200)
  const s = [...checkouts.values()].at(-1)
  assert.equal(s.amount_total, 4000 * 100)
  assert.equal(s.metadata.booking_id, String(booking.id))
  assert.match(s.success_url, /checkout=done&booking=/)

  const confirm = `/api/me/bookings/${booking.id}/checkout/confirm`
  assert.equal((await company('POST', confirm, { session: s.id })).status, 402) // not paid yet
  s.payment_status = 'paid'
  s.payment_intent = 'pi_test_trip'
  const ok = await company('POST', confirm, { session: s.id })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.booking.status, 'paid')
  assert.equal(ok.body.booking.paidBy, 'card')

  // an adoption's checkout cannot pay a booking
  const adoption = [...checkouts.values()].find((c) => c.metadata.adoption_id)
  const other = (await company('POST', '/api/me/bookings', { tripId: (await admin('POST', '/api/admin/trips', { title: 'Second card test', kind: 'drive', date, leavesAt: '07:00', from: 'Rehri Goth jetty', seats: 5, price: 2000 })).body.trip.id, seats: 1 })).body.booking
  assert.equal((await company('POST', `/api/me/bookings/${other.id}/checkout/confirm`, { session: adoption.id })).status, 400)
})
