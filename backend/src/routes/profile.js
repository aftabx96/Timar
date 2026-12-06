import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { ApiError, handle } from '../lib/errors.js'
import { loadUser } from '../lib/users.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { RECEIPT_DIR, imageData, saveImage } from './uploads.js'
import { BCRYPT_ROUNDS, password, phone } from './auth.js'
import { cardsOff, cardsOn, createCheckout, getCheckout, returnTo } from '../lib/stripe.js'
import { sendNoticeEmail } from '../lib/mailer.js'
import { config } from '../config.js'
import { notifyStaff } from '../lib/notify.js'

const router = Router()

export const AREAS = ['Rehri Goth', 'Kaderu Island', 'Buddo Island', 'Kairi Creek', 'Ibrahim Hyderi', 'Keti Bandar']
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Profile photo arrives as a data URL from the setup screen, already shrunk by the browser.
// TODO: move to file storage once uploads exist for survey photos.
const photo = z
  .string()
  .regex(/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/, 'Use a PNG, JPG, WebP or GIF image.')
  .max(7_000_000, 'That photo is still over 5 MB after shrinking. Please choose a different one.')
  .or(z.literal(''))
  .optional()

const common = {
  bio: z.string().trim().max(160).default(''),
  photo,
  notify: z.object({ surveys: z.boolean(), trips: z.boolean(), news: z.boolean() }).partial().default({}),
}

const body = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('visitor'),
    ...common,
    details: z.object({
      city: z.string().trim().min(1, 'Enter your city.').max(80),
      interests: z.array(z.string().max(40)).max(10).default([]),
    }),
  }),
  z.object({
    role: z.literal('volunteer'),
    ...common,
    details: z.object({
      area: z.enum(AREAS, { message: 'Pick the area closest to you.' }),
      days: z.array(z.enum(DAYS)).min(1, 'Pick at least one day.'),
      boat: z.enum(['Yes', 'No', 'A few times']).optional(),
      emergency: z
        .string()
        .trim()
        .refine((v) => v.replace(/\D/g, '').length >= 10, 'Enter a phone number for emergencies.'),
    }),
  }),
  z.object({
    role: z.literal('company'),
    ...common,
    details: z.object({
      company: z.string().trim().min(2, 'Enter the company name.').max(120),
      designation: z.string().trim().max(80).default(''),
      industry: z.string().trim().min(1, 'Choose an industry.').max(60),
      size: z.enum(['1 to 50', '51 to 200', '201 to 500', '500+'], { message: 'Choose a size.' }),
    }),
  }),
])

/*
  Saves the profile setup answers.
  - visitor: stays a visitor (adopting and booking need no approval).
  - volunteer: stays a visitor and files a volunteer application. The role changes on approval (VLM).
  - company: becomes a company account.
  Staff roles (coordinator, admin) keep their role whatever is chosen here.
*/
router.put(
  '/profile',
  requireAuth,
  handle(async (req, res) => {
    const input = body.parse(req.body)
    const d = input.details
    const db = await getDb()
    const staff = ['coordinator', 'admin'].includes(req.user.role)

    let role = req.user.role
    if (!staff) {
      if (input.role === 'company') role = 'company'
      else if (req.user.role !== 'volunteer') role = 'visitor'
    }
    const notify = { ...req.user.profile.notify, ...input.notify }

    const user = await db.tx(async (q) => {
      await q(
        `UPDATE users SET role = $2, profile_complete = true, bio = $3, photo = $4,
           city = $5, interests = $6, company_name = $7, designation = $8, industry = $9, company_size = $10,
           notify_surveys = $11, notify_trips = $12, notify_news = $13
         WHERE id = $1`,
        [
          req.user.id,
          role,
          input.bio,
          input.photo || null,
          d.city ?? null,
          d.interests ?? [],
          d.company ?? null,
          d.designation ?? null,
          d.industry ?? null,
          d.size ?? null,
          notify.surveys,
          notify.trips,
          notify.news,
        ],
      )

      // a volunteer application: update the pending one, or file a new one
      if (input.role === 'volunteer' && role !== 'volunteer') {
        const fields = [d.area, d.days, d.boat ?? null, d.emergency]
        const updated = await q(
          `UPDATE volunteer_applications SET area = $2, days = $3, boat = $4, emergency_phone = $5
           WHERE user_id = $1 AND status = 'pending' RETURNING id`,
          [req.user.id, ...fields],
        )
        if (!updated.rows.length) {
          await q('INSERT INTO volunteer_applications (user_id, area, days, boat, emergency_phone) VALUES ($1, $2, $3, $4, $5)', [req.user.id, ...fields])
          await notifyStaff(q, { title: 'New volunteer request', body: `${req.user.name} asked to volunteer near ${d.area}.`, link: 'volunteers' })
        }
      }

      return loadUser(q, req.user.id)
    })

    res.json({ user })
  }),
)

/* ---------- profile management ---------- */

const INTERESTS = ['Adopting mangroves', 'Trips', 'Awareness articles', 'Reporting cutting', 'Community posts']
const INDUSTRIES = ['Manufacturing', 'Banking and finance', 'Telecom', 'Energy', 'Retail', 'Education', 'Other']

// the details each kind of account keeps; staff accounts have none beyond name, phone and bio
const DETAILS = {
  visitor: z.object({
    city: z.string().trim().min(2, 'Enter the city you live in.').max(80, 'Keep the city under 80 characters.'),
    interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).default([]),
  }),
  company: z.object({
    company: z.string().trim().min(2, 'Enter the company name.').max(120, 'Keep the company name under 120 characters.'),
    designation: z.string().trim().max(80, 'Keep the designation under 80 characters.').default(''),
    industry: z.enum(INDUSTRIES, { message: `Choose an industry: ${INDUSTRIES.join(', ')}.` }),
    size: z.enum(['1 to 50', '51 to 200', '201 to 500', '500+'], { message: 'Choose how many people work at the company.' }),
  }),
  volunteer: z.object({
    area: z.enum(AREAS, { message: `Pick the area closest to you: ${AREAS.join(', ')}.` }),
    days: z.array(z.enum(DAYS)).min(1, 'Pick at least one day you can usually come.'),
    boat: z.enum(['Yes', 'No', 'A few times'], { message: 'Say whether you have been on a boat before.' }),
    emergency: z
      .string()
      .trim()
      .refine((v) => v.replace(/\D/g, '').length >= 10, 'Enter an emergency contact number like 0300 1234567, with at least 10 digits.'),
  }),
}

/*
  Edits the signed in user's own profile: name, phone, bio, photo, update emails, and the details of
  their kind of account. The role itself and the email address are not changed here.
  photo: a data URL for a new photo, '' to remove it, or left out to keep it.
*/
router.put(
  '/account',
  requireAuth,
  handle(async (req, res) => {
    const role = req.user.role
    const input = z
      .object({
        name: z.string().trim().min(2, 'Enter your full name, at least 2 letters.').max(120, 'Keep your name under 120 characters.'),
        phone,
        bio: z.string().trim().max(160, 'Keep "About you" to 160 characters; it shows on your profile in one or two lines.').default(''),
        photo,
        notify: z.object({ surveys: z.boolean(), trips: z.boolean(), news: z.boolean() }),
        details: DETAILS[role] ?? z.object({}).default({}),
      })
      .parse(req.body)
    const d = input.details
    const db = await getDb()
    const user = await db.tx(async (q) => {
      await q(
        `UPDATE users SET full_name = $2, phone = $3, bio = $4, photo = CASE WHEN $5::text IS NULL THEN photo ELSE NULLIF($5, '') END,
           notify_surveys = $6, notify_trips = $7, notify_news = $8
         WHERE id = $1`,
        [req.user.id, input.name, input.phone, input.bio, input.photo ?? null, input.notify.surveys, input.notify.trips, input.notify.news],
      )
      if (role === 'visitor') await q('UPDATE users SET city = $2, interests = $3 WHERE id = $1', [req.user.id, d.city, d.interests])
      if (role === 'company') {
        await q('UPDATE users SET company_name = $2, designation = $3, industry = $4, company_size = $5 WHERE id = $1', [
          req.user.id,
          d.company,
          d.designation,
          d.industry,
          d.size,
        ])
      }
      // a volunteer's field details live on their (approved) volunteer application
      if (role === 'volunteer') {
        await q(
          `UPDATE volunteer_applications SET area = $2, days = $3, boat = $4, emergency_phone = $5
           WHERE id = (SELECT id FROM volunteer_applications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1)`,
          [req.user.id, d.area, d.days, d.boat, d.emergency],
        )
      }
      return loadUser(q, req.user.id)
    })
    res.json({ user })
  }),
)

// Asking to volunteer after profile setup: the same details as setup's volunteer step. A request
// waiting for an answer is updated; after a decline, a new one can be filed. Staff are told.
router.post(
  '/volunteer-request',
  requireAuth,
  handle(async (req, res) => {
    if (req.user.role === 'volunteer') throw new ApiError(409, 'You are already a Timar volunteer.', { code: 'already_volunteer' })
    if (req.user.role !== 'visitor') {
      throw new ApiError(403, 'Volunteering is for personal accounts. A company can book staff drives under Staff drives instead.', { code: 'forbidden' })
    }
    const d = DETAILS.volunteer.parse(req.body ?? {})
    const db = await getDb()
    const user = await db.tx(async (q) => {
      const fields = [d.area, d.days, d.boat, d.emergency]
      const updated = await q(
        `UPDATE volunteer_applications SET area = $2, days = $3, boat = $4, emergency_phone = $5 WHERE user_id = $1 AND status = 'pending' RETURNING id`,
        [req.user.id, ...fields],
      )
      if (!updated.rows.length) {
        await q('INSERT INTO volunteer_applications (user_id, area, days, boat, emergency_phone) VALUES ($1, $2, $3, $4, $5)', [req.user.id, ...fields])
        await notifyStaff(q, { title: 'New volunteer request', body: `${req.user.name} asked to volunteer near ${d.area}.`, link: 'volunteers' })
      }
      return loadUser(q, req.user.id)
    })
    res.json({ user })
  }),
)

// Changes the password. The current one is asked for again, so an open laptop is not enough.
router.put(
  '/password',
  requireAuth,
  handle(async (req, res) => {
    const input = z.object({ current: z.string().min(1, 'Enter your current password.'), password }).parse(req.body)
    const db = await getDb()
    const { password_hash: hash } = (await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id])).rows[0]
    if (!(await bcrypt.compare(input.current, hash))) {
      throw new ApiError(400, 'That is not your current password. If you have forgotten it, sign out and use "Forgot password" on the sign in page.', {
        code: 'wrong_password',
        field: 'current',
      })
    }
    if (input.current === input.password) {
      throw new ApiError(400, 'The new password is the same as the current one. Choose a different password.', { code: 'same_password', field: 'password' })
    }
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, await bcrypt.hash(input.password, BCRYPT_ROUNDS)])
    res.status(204).end()
  }),
)

/* ---------- adoptions (SRS 4.9) ---------- */

// What someone sends after paying by bank or JazzCash, for an adoption or a trip booking.
export const proofBody = z.object({
  transactionId: z
    .string()
    .trim()
    .min(4, 'Enter the transaction ID from your bank or JazzCash message. It is usually 8 to 20 letters and numbers.')
    .max(40, 'That transaction ID is too long. Copy only the ID, not the whole message.')
    .regex(/^[A-Za-z0-9\-/ ]+$/, 'A transaction ID has only letters, numbers and dashes. Copy only the ID, not the whole message.'),
  receipt: imageData.or(z.undefined()).refine((v) => v !== undefined, 'Attach a screenshot of the payment receipt from your bank or JazzCash app.'),
})

export const PRICE = 300 // rupees per mangrove

// the code an adopter writes on their bank or JazzCash transfer, so staff can match the payment
export const reference = (id) => `TMR-${String(id).padStart(4, '0')}`

export const adoptionOut = (a) => ({
  id: a.id,
  reference: reference(a.id),
  quantity: a.quantity,
  amount: a.amount_pkr,
  plot: a.plot_code,
  plotNote: a.plot_note ?? null,
  status: a.status,
  paidBy: a.status === 'paid' ? (a.paid_by ?? 'transfer') : null,
  createdAt: a.created_at,
  // what the adopter sent after paying; rejectedNote says why staff turned the last proof down
  proof: {
    transactionId: a.transaction_id ?? null,
    hasReceipt: Boolean(a.receipt),
    sentAt: a.proof_sent_at ?? null,
    rejectedNote: a.rejected_note ?? null,
  },
})

const adoptionId = (req) => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id)
  return id.success ? id.data : 0
}
const noAdoption = () => new ApiError(404, 'You have no adoption with that reference. It may already be cancelled; reload the page.', { code: 'not_found' })

// The signed in user's adoptions, newest first.
router.get(
  '/adoptions',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query('SELECT * FROM adoptions WHERE user_id = $1 ORDER BY created_at DESC, id DESC', [req.user.id])
    // cards: whether "Pay by card" (Stripe test mode) is switched on
    res.json({ adoptions: rows.map(adoptionOut), cards: cardsOn() })
  }),
)

// Places an adoption. It waits for payment until Saltwater Marina sees the transfer and marks it paid.
router.post(
  '/adoptions',
  requireAuth,
  requireRole('visitor', 'company'),
  handle(async (req, res) => {
    const { quantity } = z
      .object({ quantity: z.coerce.number().int().min(1, 'Adopt at least one mangrove.').max(10_000, 'For more than 10,000 mangroves, please contact Saltwater Marina.') })
      .parse(req.body)
    const db = await getDb()
    const { rows } = await db.query(`INSERT INTO adoptions (user_id, quantity, amount_pkr) VALUES ($1, $2, $3) RETURNING *`, [req.user.id, quantity, quantity * PRICE])
    res.status(201).json({ adoption: adoptionOut(rows[0]) })
  }),
)

// Cancels an adoption that has not been paid yet. Paid ones are part of the record and stay.
router.delete(
  '/adoptions/:id',
  requireAuth,
  handle(async (req, res) => {
    const id = adoptionId(req)
    const db = await getDb()
    const a = (await db.query('SELECT status FROM adoptions WHERE id = $1 AND user_id = $2', [id, req.user.id])).rows[0]
    if (!a) throw noAdoption()
    if (a.status !== 'pending') {
      throw new ApiError(409, `${reference(id)} is already ${a.status}, so it cannot be cancelled here. For a refund, contact Saltwater Marina with the reference.`, { code: 'not_pending' })
    }
    await db.query('DELETE FROM adoptions WHERE id = $1', [id])
    res.status(204).end()
  }),
)

// After paying, the adopter sends the transaction ID from their bank or JazzCash message and a
// screenshot of the receipt. Both are needed. Sending again replaces the earlier proof.
router.put(
  '/adoptions/:id/proof',
  requireAuth,
  handle(async (req, res) => {
    const { transactionId, receipt } = proofBody.parse(req.body)
    const id = adoptionId(req)
    const db = await getDb()
    const a = (await db.query('SELECT status FROM adoptions WHERE id = $1 AND user_id = $2', [id, req.user.id])).rows[0]
    if (!a) throw noAdoption()
    if (a.status !== 'pending') throw new ApiError(409, `${reference(id)} is already ${a.status}, so no proof is needed.`, { code: 'not_pending' })
    const file = saveImage(receipt, RECEIPT_DIR, 'receipt')
    const { rows } = await db.query(
      `UPDATE adoptions SET transaction_id = $2, receipt = $3, proof_sent_at = now(), rejected_note = NULL
       WHERE id = $1 RETURNING *`,
      [id, transactionId.toUpperCase(), file],
    )
    await notifyStaff(db.query, { title: `Payment proof for ${reference(id)}`, body: `${req.user.name} sent transaction ${transactionId.toUpperCase()} for Rs. ${rows[0].amount_pkr.toLocaleString('en-US')}.`, link: 'payments' })
    res.json({ adoption: adoptionOut(rows[0]) })
  }),
)

/* ---------- paying by card (Stripe test mode) ---------- */

// Starts a Stripe Checkout for one of the adopter's unpaid adoptions and returns its page address.
router.post(
  '/adoptions/:id/checkout',
  requireAuth,
  handle(async (req, res) => {
    if (!cardsOn()) throw cardsOff()
    const id = adoptionId(req)
    const db = await getDb()
    const a = (await db.query('SELECT * FROM adoptions WHERE id = $1 AND user_id = $2', [id, req.user.id])).rows[0]
    if (!a) throw noAdoption()
    if (a.status !== 'pending') throw new ApiError(409, `${reference(id)} is already ${a.status}, so there is nothing to pay.`, { code: 'not_pending' })
    const session = await createCheckout({
      name: `Adopt ${a.quantity} ${a.quantity === 1 ? 'mangrove' : 'mangroves'} (${reference(id)})`,
      amountPkr: a.amount_pkr,
      metadata: { adoption_id: String(id), user_id: String(a.user_id), reference: reference(id) },
      email: req.user.email,
      returnTo: returnTo(req),
      back: `adoption=${id}`,
    })
    await db.query('UPDATE adoptions SET stripe_session = $2 WHERE id = $1', [id, session.id])
    res.json({ url: session.url })
  }),
)

// Back from Stripe: ask Stripe whether this checkout was really paid, for this adoption and amount,
// and only then mark the adoption paid. Calling it twice is harmless.
router.post(
  '/adoptions/:id/checkout/confirm',
  requireAuth,
  handle(async (req, res) => {
    if (!cardsOn()) throw cardsOff()
    const { session: sessionId } = z.object({ session: z.string().trim().regex(/^cs_test_[A-Za-z0-9]+$/, 'That card payment could not be found. Please try paying again.') }).parse(req.body)
    const id = adoptionId(req)
    const db = await getDb()
    const a = (await db.query('SELECT * FROM adoptions WHERE id = $1 AND user_id = $2', [id, req.user.id])).rows[0]
    if (!a) throw noAdoption()
    if (a.status === 'paid') return res.json({ adoption: adoptionOut(a), already: true })
    if (a.status !== 'pending') throw new ApiError(409, `${reference(id)} is ${a.status}, so it cannot be paid now.`, { code: 'not_pending' })

    const s = await getCheckout(sessionId)
    const ours = s.metadata?.adoption_id === String(id) && s.metadata?.user_id === String(req.user.id)
    if (!ours) throw new ApiError(400, 'That Stripe checkout belongs to a different adoption.', { code: 'wrong_checkout' })
    if (s.payment_status !== 'paid') {
      throw new ApiError(402, 'Stripe has not received this card payment yet, so the adoption still waits for payment. Try paying again.', { code: 'not_paid' })
    }
    if (s.amount_total !== a.amount_pkr * 100 || String(s.currency).toLowerCase() !== 'pkr') {
      throw new ApiError(409, `The amount paid on Stripe does not match ${reference(id)}. Saltwater Marina will look into it; nothing was marked paid.`, { code: 'amount_mismatch' })
    }

    const { rows } = await db.query(
      `UPDATE adoptions SET status = 'paid', paid_by = 'card', stripe_session = $2, transaction_id = $3, proof_sent_at = now(), rejected_note = NULL
       WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id, s.id, String(s.payment_intent ?? s.id).toUpperCase()],
    )
    const done = rows[0] ?? (await db.query('SELECT * FROM adoptions WHERE id = $1', [id])).rows[0]
    if (rows[0]) {
      await sendNoticeEmail({
        to: req.user.email,
        name: req.user.name,
        subject: `Payment confirmed: ${reference(id)}`,
        lines: [
          `Your card payment of Rs. ${a.amount_pkr.toLocaleString('en-US')} for ${reference(id)} went through. Your ${a.quantity} ${a.quantity === 1 ? 'mangrove is' : 'mangroves are'} adopted.`,
          'We will tell you which plot they are planted in.',
        ],
      })
    }
    res.json({ adoption: adoptionOut(done) })
  }),
)

// The receipt screenshot, for the adopter who sent it.
router.get(
  '/adoptions/:id/receipt',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const a = (await db.query('SELECT receipt FROM adoptions WHERE id = $1 AND user_id = $2', [adoptionId(req), req.user.id])).rows[0]
    if (!a?.receipt) throw new ApiError(404, 'No receipt was sent for this adoption.', { code: 'not_found' })
    res.set('Cache-Control', 'private, max-age=3600').sendFile(a.receipt, { root: RECEIPT_DIR })
  }),
)

export default router
