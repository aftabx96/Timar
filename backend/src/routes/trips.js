import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { ApiError, badRequest, conflict, handle } from '../lib/errors.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { cardsOff, cardsOn, createCheckout, getCheckout, returnTo } from '../lib/stripe.js'
import { sendNoticeEmail } from '../lib/mailer.js'
import { RECEIPT_DIR, saveImage } from './uploads.js'
import { proofBody } from './profile.js'
import { notify, notifyStaff } from '../lib/notify.js'

/*
  Plantation trips and Mangrove Safaris (SRS trip booking).
  - Anyone can see upcoming trips and how many seats are left.
  - A signed in person books seats, never more than are left. Volunteers join drives as crew, free
    and confirmed at once; everyone else pays per seat, by card (Stripe test mode) or by transfer
    that staff mark paid. A booking can be cancelled until the day before the trip.
  - Staff add and edit trips, see each trip's bookings, mark payments and tick who attended.
*/

const router = Router()
const staff = [requireAuth, requireRole('admin', 'coordinator')]
const idOf = (req) => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id)
  return id.success ? id.data : 0
}

export const bookingRef = (id) => `TRB-${String(id).padStart(4, '0')}`
const KINDS = ['drive', 'safari', 'visit']
const KIND_NAME = { drive: 'plantation drive', safari: 'Mangrove Safari', visit: 'visit' }
const rs = (n) => `Rs. ${Number(n).toLocaleString('en-US')}`
const seatsWord = (n) => `${n} ${n === 1 ? 'seat' : 'seats'}`
// a DATE comes back as text from Neon and as a Date from the local test database
const ymd = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))
const day = (d) => new Date(`${ymd(d)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

// each trip with the seats taken by bookings that are not cancelled
const LIST = `
  SELECT t.*,
    COALESCE((SELECT sum(b.seats) FROM trip_bookings b WHERE b.trip_id = t.id AND b.status <> 'cancelled'), 0) AS booked,
    (SELECT count(*) FROM trip_bookings b WHERE b.trip_id = t.id AND b.status <> 'cancelled') AS bookings,
    (SELECT COALESCE(sum(b.amount_pkr), 0) FROM trip_bookings b WHERE b.trip_id = t.id AND b.status = 'paid') AS collected,
    (SELECT COALESCE(sum(b.amount_pkr), 0) FROM trip_bookings b WHERE b.trip_id = t.id AND b.status = 'pending') AS due,
    (SELECT count(*) FROM trip_bookings b WHERE b.trip_id = t.id AND b.status = 'pending') AS waiting,
    (SELECT count(*) FROM trip_bookings b WHERE b.trip_id = t.id AND b.status = 'pending' AND b.proof_sent_at IS NOT NULL) AS proofs
  FROM trips t`

const tripOut = (t) => ({
  id: t.id,
  title: t.title,
  kind: t.kind,
  date: ymd(t.trip_date),
  leavesAt: t.leaves_at,
  from: t.departs_from,
  seats: t.seats,
  booked: Number(t.booked ?? 0),
  left: Math.max(0, t.seats - Number(t.booked ?? 0)),
  bookings: Number(t.bookings ?? 0),
  collected: Number(t.collected ?? 0), // rupees from confirmed bookings
  due: Number(t.due ?? 0), // rupees still to come from bookings not paid yet
  waiting: Number(t.waiting ?? 0), // bookings not paid yet
  proofs: Number(t.proofs ?? 0), // of those, with transfer proof to check
  price: t.price_pkr,
  hours: Number(t.hours ?? 4), // counted as volunteer hours for crew who came
  summary: t.summary,
  status: t.status,
})

const bookingOut = (b) => ({
  id: b.id,
  reference: bookingRef(b.id),
  seats: b.seats,
  amount: b.amount_pkr,
  status: b.status,
  attended: b.attended,
  // what they sent after paying by transfer, for staff to check
  proof: { transactionId: b.transaction_id ?? null, hasReceipt: Boolean(b.receipt), sentAt: b.proof_sent_at ?? null },
  paidBy: b.status === 'paid' ? (b.amount_pkr === 0 ? 'free' : (b.paid_by ?? 'transfer')) : null,
  createdAt: b.created_at,
  trip: b.trip_title
    ? { id: b.trip_id, title: b.trip_title, kind: b.kind, date: ymd(b.trip_date), leavesAt: b.leaves_at, from: b.departs_from, status: b.trip_status, started: b.trip_started }
    : undefined,
  user: b.full_name ? { id: b.user_id, name: b.role === 'company' && b.company_name ? b.company_name : b.full_name, email: b.email, phone: b.phone, role: b.role } : undefined,
})

const BOOKING = `
  SELECT b.*, t.title AS trip_title, t.kind, t.trip_date, t.leaves_at, t.departs_from, t.status AS trip_status,
    t.trip_date <= CURRENT_DATE AS trip_started,
    u.full_name, u.email, u.phone, u.role, u.company_name
  FROM trip_bookings b JOIN trips t ON t.id = b.trip_id JOIN users u ON u.id = b.user_id`

/* ---------- public ---------- */

// Trips from today on that are open or full, soonest first.
router.get(
  '/trips',
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(`${LIST} WHERE t.trip_date >= CURRENT_DATE AND t.status <> 'cancelled' ORDER BY t.trip_date, t.leaves_at`)
    res.json({ trips: rows.map(tripOut) })
  }),
)

/* ---------- the signed in person's bookings ---------- */

router.get(
  '/me/bookings',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(`${BOOKING} WHERE b.user_id = $1 ORDER BY t.trip_date DESC, b.id DESC`, [req.user.id])
    res.json({ bookings: rows.map(bookingOut), cards: cardsOn() })
  }),
)

const oneOfMine = async (q, req) => {
  const b = (await q(`${BOOKING} WHERE b.id = $1 AND b.user_id = $2`, [idOf(req), req.user.id])).rows[0]
  if (!b) throw new ApiError(404, 'You have no booking with that reference. It may already be cancelled; reload the page.', { code: 'not_found' })
  return b
}

// Books seats on a trip. Volunteers come as crew: free and confirmed straight away.
router.post(
  '/me/bookings',
  requireAuth,
  handle(async (req, res) => {
    const { tripId, seats } = z
      .object({
        tripId: z.coerce.number().int().positive(),
        seats: z.coerce.number().int().min(1, 'Book at least one seat.').max(60, 'For more than 60 seats, please contact Saltwater Marina.'),
      })
      .parse(req.body)
    const crew = req.user.role === 'volunteer'
    if (['admin', 'coordinator'].includes(req.user.role)) throw new ApiError(403, 'Staff go on trips as organisers, so they do not book seats.', { code: 'forbidden' })
    if (crew && seats > 1) throw badRequest('Volunteers join as crew, one seat each. Ask your friends to book their own seats.', { field: 'seats' })
    const db = await getDb()
    const booking = await db.tx(async (q) => {
      // lock the trip so two people cannot take the last seats at the same moment
      const t = (await q('SELECT *, trip_date <= CURRENT_DATE AS started FROM trips WHERE id = $1 FOR UPDATE', [tripId])).rows[0]
      if (!t) throw new ApiError(404, 'That trip does not exist any more. Reload the page to see current trips.', { code: 'not_found' })
      if (t.status === 'cancelled') throw conflict(`${t.title} on ${day(t.trip_date)} was cancelled, so it cannot be booked.`, { code: 'trip_cancelled' })
      if (t.started) {
        throw conflict(`Booking for ${t.title} has closed: it leaves on ${day(t.trip_date)}. Bookings close the day before.`, { code: 'trip_closed' })
      }
      const mine = (await q(`SELECT id FROM trip_bookings WHERE trip_id = $1 AND user_id = $2 AND status <> 'cancelled'`, [tripId, req.user.id])).rows[0]
      if (mine) throw conflict(`You already have ${bookingRef(mine.id)} on this trip. To change the number of seats, cancel it and book again.`, { code: 'already_booked' })
      const taken = Number((await q(`SELECT COALESCE(sum(seats), 0) AS n FROM trip_bookings WHERE trip_id = $1 AND status <> 'cancelled'`, [tripId])).rows[0].n)
      const left = t.seats - taken
      if (left <= 0) throw conflict(`${t.title} on ${day(t.trip_date)} is full.`, { code: 'trip_full', field: 'seats' })
      if (seats > left) throw conflict(`Only ${seatsWord(left)} left on ${t.title}. Book ${left} or fewer.`, { code: 'not_enough_seats', field: 'seats' })
      const amount = crew ? 0 : seats * t.price_pkr
      const status = amount === 0 ? 'paid' : 'pending'
      const { rows } = await q('INSERT INTO trip_bookings (trip_id, user_id, seats, amount_pkr, status) VALUES ($1, $2, $3, $4, $5) RETURNING id', [tripId, req.user.id, seats, amount, status])
      return (await q(`${BOOKING} WHERE b.id = $1`, [rows[0].id])).rows[0]
    })
    res.status(201).json({ booking: bookingOut(booking) })
  }),
)

// Cancels a booking, until the day before the trip. Paid seats are refunded by Saltwater Marina.
router.delete(
  '/me/bookings/:id',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const b = await oneOfMine(db.query, req)
    if (b.status === 'cancelled') throw conflict(`${bookingRef(b.id)} is already cancelled.`, { code: 'already_cancelled' })
    if (b.trip_started) {
      throw conflict(`${bookingRef(b.id)} can no longer be cancelled here: the trip is today or already happened. Please call Saltwater Marina.`, { code: 'too_late' })
    }
    await db.query(`UPDATE trip_bookings SET status = 'cancelled' WHERE id = $1`, [b.id])
    const refund = b.status === 'paid' && b.amount_pkr > 0
    res.json({ refund, message: refund ? `${bookingRef(b.id)} is cancelled. Saltwater Marina will refund ${rs(b.amount_pkr)} within a week.` : `${bookingRef(b.id)} is cancelled.` })
  }),
)

// After paying by bank or JazzCash: the transaction ID and a receipt screenshot, like adoptions.
// Sending again replaces the earlier proof. Staff check it and mark the booking paid.
router.put(
  '/me/bookings/:id/proof',
  requireAuth,
  handle(async (req, res) => {
    const { transactionId, receipt } = proofBody.parse(req.body)
    const db = await getDb()
    const b = await oneOfMine(db.query, req)
    if (b.status !== 'pending') throw conflict(`${bookingRef(b.id)} is ${b.status}, so no proof is needed.`, { code: 'not_pending' })
    const file = saveImage(receipt, RECEIPT_DIR, 'receipt')
    await db.query('UPDATE trip_bookings SET transaction_id = $2, receipt = $3, proof_sent_at = now() WHERE id = $1', [b.id, transactionId.toUpperCase(), file])
    await notifyStaff(db.query, { title: `Booking proof for ${bookingRef(b.id)}`, body: `${req.user.name} sent proof for ${seatsWord(b.seats)} on ${b.trip_title}.`, link: 'trips' })
    res.json({ booking: bookingOut((await db.query(`${BOOKING} WHERE b.id = $1`, [b.id])).rows[0]) })
  }),
)

// The receipt screenshot: for the person who sent it, and for staff.
router.get(
  '/me/bookings/:id/receipt',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const b = await oneOfMine(db.query, req)
    if (!b.receipt) throw new ApiError(404, 'No receipt was sent for this booking.', { code: 'not_found' })
    res.set('Cache-Control', 'private, max-age=3600').sendFile(b.receipt, { root: RECEIPT_DIR })
  }),
)

router.get(
  '/admin/bookings/:id/receipt',
  ...staff,
  handle(async (req, res) => {
    const db = await getDb()
    const b = (await db.query('SELECT receipt FROM trip_bookings WHERE id = $1', [idOf(req)])).rows[0]
    if (!b?.receipt) throw new ApiError(404, 'No receipt was sent for this booking.', { code: 'not_found' })
    res.set('Cache-Control', 'private, max-age=3600').sendFile(b.receipt, { root: RECEIPT_DIR })
  }),
)

// Card payment for a booking, the same way as for adoptions: Stripe's page, then the server asks
// Stripe whether it was paid for this booking and amount before marking it paid.
router.post(
  '/me/bookings/:id/checkout',
  requireAuth,
  handle(async (req, res) => {
    if (!cardsOn()) throw cardsOff()
    const db = await getDb()
    const b = await oneOfMine(db.query, req)
    if (b.status !== 'pending') throw conflict(`${bookingRef(b.id)} is ${b.status}, so there is nothing to pay.`, { code: 'not_pending' })
    const session = await createCheckout({
      name: `${b.trip_title}, ${day(b.trip_date)}: ${seatsWord(b.seats)} (${bookingRef(b.id)})`,
      amountPkr: b.amount_pkr,
      metadata: { booking_id: String(b.id), user_id: String(req.user.id), reference: bookingRef(b.id) },
      email: req.user.email,
      returnTo: returnTo(req),
      back: `booking=${b.id}`,
    })
    await db.query('UPDATE trip_bookings SET stripe_session = $2 WHERE id = $1', [b.id, session.id])
    res.json({ url: session.url })
  }),
)

router.post(
  '/me/bookings/:id/checkout/confirm',
  requireAuth,
  handle(async (req, res) => {
    if (!cardsOn()) throw cardsOff()
    const { session: sessionId } = z.object({ session: z.string().trim().regex(/^cs_test_[A-Za-z0-9]+$/, 'That card payment could not be found. Please try paying again.') }).parse(req.body)
    const db = await getDb()
    const b = await oneOfMine(db.query, req)
    if (b.status === 'paid') return res.json({ booking: bookingOut(b), already: true })
    if (b.status !== 'pending') throw conflict(`${bookingRef(b.id)} is ${b.status}, so it cannot be paid now.`, { code: 'not_pending' })
    const s = await getCheckout(sessionId)
    if (s.metadata?.booking_id !== String(b.id) || s.metadata?.user_id !== String(req.user.id)) {
      throw new ApiError(400, 'That Stripe checkout belongs to a different booking.', { code: 'wrong_checkout' })
    }
    if (s.payment_status !== 'paid') throw new ApiError(402, 'Stripe has not received this card payment yet, so the booking still waits for payment. Try paying again.', { code: 'not_paid' })
    if (s.amount_total !== b.amount_pkr * 100 || String(s.currency).toLowerCase() !== 'pkr') {
      throw conflict(`The amount paid on Stripe does not match ${bookingRef(b.id)}. Saltwater Marina will look into it; nothing was marked paid.`, { code: 'amount_mismatch' })
    }
    const { rows } = await db.query(
      `UPDATE trip_bookings SET status = 'paid', paid_by = 'card', stripe_session = $2, transaction_id = $3 WHERE id = $1 AND status = 'pending' RETURNING id`,
      [b.id, s.id, String(s.payment_intent ?? s.id).toUpperCase()],
    )
    if (rows[0]) await tellPaid(db, b.id)
    res.json({ booking: bookingOut((await db.query(`${BOOKING} WHERE b.id = $1`, [b.id])).rows[0]) })
  }),
)

const tellPaid = async (db, id) => {
  const b = (await db.query(`${BOOKING} WHERE b.id = $1`, [id])).rows[0]
  await notify(db.query, b.user_id, { title: `Seats confirmed: ${bookingRef(b.id)}`, body: `${seatsWord(b.seats)} on ${b.trip_title}, ${day(b.trip_date)}. Boat at ${b.leaves_at}.`, link: 'trips' })
  await sendNoticeEmail({
    to: b.email,
    name: b.full_name,
    subject: `Your seats are confirmed: ${bookingRef(b.id)}`,
    lines: [
      `${rs(b.amount_pkr)} received for ${seatsWord(b.seats)} on ${b.trip_title}, ${day(b.trip_date)}.`,
      `The boat leaves at ${b.leaves_at} from ${b.departs_from}. Please be there 15 minutes early and show ${bookingRef(b.id)}.`,
    ],
  })
}

/* ---------- staff ---------- */

const tripBody = z.object({
  title: z.string().trim().min(4, 'Give the trip a name, like "Plantation drive, Kaderu Island".').max(120),
  kind: z.enum(KINDS, { message: 'Choose what kind of trip it is: a plantation drive, a Mangrove Safari or a visit.' }),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick the trip date.'),
  leavesAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter when the boat leaves, like 07:00.'),
  from: z.string().trim().min(3, 'Where does the boat leave from?').max(80),
  seats: z.coerce.number().int().min(1, 'A trip needs at least one seat.').max(500),
  price: z.coerce.number().int().min(0, 'The price cannot be below zero.').max(100_000),
  hours: z.coerce.number().min(0.5, 'A trip takes at least half an hour.').max(24, 'A trip takes at most 24 hours.').default(4),
  summary: z.string().trim().max(600).default(''),
  status: z.enum(['open', 'closed', 'cancelled']).default('open'),
})

router.get(
  '/admin/trips',
  ...staff,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(`${LIST} ORDER BY t.trip_date DESC, t.leaves_at`)
    res.json({ trips: rows.map(tripOut) })
  }),
)

router.post(
  '/admin/trips',
  ...staff,
  handle(async (req, res) => {
    const t = tripBody.parse(req.body)
    const db = await getDb()
    const { rows } = await db.query(
      `INSERT INTO trips (title, kind, trip_date, leaves_at, departs_from, seats, price_pkr, summary, status, hours)
       VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [t.title, t.kind, t.date, t.leavesAt, t.from, t.seats, t.price, t.summary, t.status, t.hours],
    )
    res.status(201).json({ trip: tripOut((await db.query(`${LIST} WHERE t.id = $1`, [rows[0].id])).rows[0]) })
  }),
)

// Edits a trip. Seats cannot drop below what is already booked. Cancelling a trip tells everyone
// who booked it by email.
router.put(
  '/admin/trips/:id',
  ...staff,
  handle(async (req, res) => {
    const t = tripBody.parse(req.body)
    const id = idOf(req)
    const db = await getDb()
    const before = (await db.query(`${LIST} WHERE t.id = $1`, [id])).rows[0]
    if (!before) throw new ApiError(404, 'That trip does not exist any more. Reload the list.', { code: 'not_found' })
    if (t.seats < Number(before.booked)) {
      throw badRequest(`${Number(before.booked)} seats are already booked, so the trip needs at least that many seats.`, { field: 'seats' })
    }
    await db.query(
      `UPDATE trips SET title = $2, kind = $3, trip_date = $4::date, leaves_at = $5, departs_from = $6, seats = $7, price_pkr = $8, summary = $9, status = $10, hours = $11 WHERE id = $1`,
      [id, t.title, t.kind, t.date, t.leavesAt, t.from, t.seats, t.price, t.summary, t.status, t.hours],
    )
    if (t.status === 'cancelled' && before.status !== 'cancelled') {
      const { rows } = await db.query(`${BOOKING} WHERE b.trip_id = $1 AND b.status <> 'cancelled'`, [id])
      for (const b of rows) {
        await notify(db.query, b.user_id, { title: `${b.trip_title} is cancelled`, body: `${day(b.trip_date)}. Your booking ${bookingRef(b.id)} is affected.`, link: 'trips' })
        await sendNoticeEmail({
          to: b.email,
          name: b.full_name,
          subject: `${b.trip_title} on ${day(b.trip_date)} is cancelled`,
          lines: [
            `Saltwater Marina had to cancel ${b.trip_title} on ${day(b.trip_date)}. Your booking ${bookingRef(b.id)} is affected.`,
            b.status === 'paid' && b.amount_pkr > 0 ? `${rs(b.amount_pkr)} will be refunded within a week.` : 'Nothing was charged.',
          ],
        })
      }
    }
    res.json({ trip: tripOut((await db.query(`${LIST} WHERE t.id = $1`, [id])).rows[0]) })
  }),
)

// Deletes a trip added by mistake; one with bookings is cancelled instead, so nobody loses their record.
router.delete(
  '/admin/trips/:id',
  ...staff,
  handle(async (req, res) => {
    const id = idOf(req)
    const db = await getDb()
    const t = (await db.query(`${LIST} WHERE t.id = $1`, [id])).rows[0]
    if (!t) throw new ApiError(404, 'That trip does not exist any more. Reload the list.', { code: 'not_found' })
    const any = (await db.query('SELECT 1 FROM trip_bookings WHERE trip_id = $1 LIMIT 1', [id])).rows[0]
    if (any) throw conflict('This trip has bookings, so it cannot be deleted. Set it to cancelled instead; the people who booked are told.', { code: 'trip_in_use' })
    await db.query('DELETE FROM trips WHERE id = $1', [id])
    res.status(204).end()
  }),
)

// Everyone booked on one trip, with phone numbers for the day.
router.get(
  '/admin/trips/:id/bookings',
  ...staff,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(`${BOOKING} WHERE b.trip_id = $1 ORDER BY b.status = 'cancelled', b.id`, [idOf(req)])
    res.json({ bookings: rows.map(bookingOut) })
  }),
)

// A transfer for a booking has arrived.
router.post(
  '/admin/bookings/:id/paid',
  ...staff,
  handle(async (req, res) => {
    const id = idOf(req)
    const db = await getDb()
    const { rows } = await db.query(`UPDATE trip_bookings SET status = 'paid', paid_by = 'transfer' WHERE id = $1 AND status = 'pending' RETURNING id`, [id])
    if (!rows[0]) {
      const b = (await db.query('SELECT status FROM trip_bookings WHERE id = $1', [id])).rows[0]
      if (!b) throw new ApiError(404, `There is no booking ${bookingRef(id)}. Reload the list.`, { code: 'not_found' })
      throw conflict(`${bookingRef(id)} is already ${b.status}, so there is nothing to confirm.`, { code: 'not_pending' })
    }
    await tellPaid(db, id)
    res.status(204).end()
  }),
)

// Ticks who came on the day. Only for seats that were confirmed, and not before the trip.
router.put(
  '/admin/bookings/:id/attended',
  ...staff,
  handle(async (req, res) => {
    const { attended } = z.object({ attended: z.boolean() }).parse(req.body)
    const id = idOf(req)
    const db = await getDb()
    const b = (await db.query(`${BOOKING} WHERE b.id = $1`, [id])).rows[0]
    if (!b) throw new ApiError(404, `There is no booking ${bookingRef(id)}. Reload the list.`, { code: 'not_found' })
    if (b.status !== 'paid') throw conflict(`${bookingRef(id)} is ${b.status}. Only confirmed bookings can be marked as attended.`, { code: 'not_paid' })
    if (!b.trip_started) throw conflict(`The trip is on ${day(b.trip_date)}. Attendance can be marked on the day or after.`, { code: 'too_early' })
    await db.query('UPDATE trip_bookings SET attended = $2 WHERE id = $1', [id, attended])
    res.status(204).end()
  }),
)

export default router
