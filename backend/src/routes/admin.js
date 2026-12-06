import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { ApiError, badRequest, conflict, forbidden, handle } from '../lib/errors.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { adoptionOut as ownAdoption, reference } from './profile.js'
import { RECEIPT_DIR } from './uploads.js'
import { sendNoticeEmail } from '../lib/mailer.js'
import { notify } from '../lib/notify.js'
import { volunteerRecord } from '../lib/hours.js'

/*
  Admin dashboard data: overview numbers, volunteer requests, adoptions and users.
  Admins and coordinators can use all of it; only admins can change someone's role.
*/

const router = Router()
router.use(requireAuth, requireRole('admin', 'coordinator'))

const ROLES = ['visitor', 'volunteer', 'company', 'coordinator', 'admin']
const notFound = (message = 'That item does not exist any more. Reload the page to see the current list.') => new ApiError(404, message, { code: 'not_found' })
const idParam = z.coerce.number().int().positive()

function readId(req) {
  const id = idParam.safeParse(req.params.id)
  if (!id.success) throw notFound()
  return id.data
}

/* ---------- overview ---------- */

router.get(
  '/overview',
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      `SELECT
         (SELECT count(*) FROM users WHERE role = 'volunteer') AS volunteers,
         (SELECT count(*) FROM volunteer_applications WHERE status = 'pending') AS pending_volunteers,
         (SELECT count(*) FROM drives) AS drives,
         (SELECT COALESCE(sum(saplings), 0) FROM drives) AS saplings,
         (SELECT COALESCE(sum(quantity), 0) FROM adoptions WHERE status = 'paid') AS adopted,
         (SELECT COALESCE(sum(amount_pkr), 0) FROM adoptions WHERE status = 'paid') AS raised,
         (SELECT count(*) FROM adoptions WHERE status = 'pending' AND proof_sent_at IS NULL) AS pending_payments,
         (SELECT count(*) FROM adoptions WHERE status = 'pending' AND proof_sent_at IS NOT NULL) AS proofs_to_check,
         (SELECT count(*) FROM adoptions WHERE status = 'paid' AND plot_code IS NULL) AS needs_plot,
         (SELECT count(*) FROM users) AS users,
         (SELECT count(*) FROM users WHERE created_at >= date_trunc('month', now())) AS new_users,
         (SELECT count(*) FROM drives WHERE NOT published) + (SELECT count(*) FROM articles WHERE NOT published) AS drafts,
         (SELECT count(*) FROM plots) AS plots,
         (SELECT COALESCE(sum(seedlings), 0) FROM plots) AS seedlings,
         (SELECT count(*) FROM surveys WHERE status = 'submitted') AS surveys_to_check,
         (SELECT count(*) FROM surveys WHERE status = 'requested') AS survey_requests,
         (SELECT count(*) FROM surveys WHERE status IN ('assigned', 'returned') AND due_on < CURRENT_DATE) AS surveys_overdue,
         (SELECT count(*) FROM trips WHERE status <> 'cancelled' AND date_trunc('month', trip_date) = date_trunc('month', CURRENT_DATE)) AS trips_month,
         (SELECT COALESCE(sum(b.seats), 0) FROM trip_bookings b JOIN trips t ON t.id = b.trip_id
            WHERE b.status <> 'cancelled' AND t.trip_date >= CURRENT_DATE) AS seats_coming`,
    )
    // saplings planted and sign ups per month this year
    const saplings = await db.query(
      `SELECT extract(month FROM drive_date) AS month, sum(saplings) AS n FROM drives
       WHERE extract(year FROM drive_date) = extract(year FROM now()) GROUP BY 1`,
    )
    const signups = await db.query(
      `SELECT extract(month FROM created_at) AS month, count(*) AS n FROM users
       WHERE extract(year FROM created_at) = extract(year FROM now()) GROUP BY 1`,
    )
    const perMonth = (r) => r.rows.map((x) => ({ month: Number(x.month), value: Number(x.n ?? 0) }))
    const n = Object.fromEntries(Object.entries(rows[0]).map(([k, v]) => [k, Number(v)]))
    res.json({
      volunteers: n.volunteers,
      pendingVolunteers: n.pending_volunteers,
      drives: n.drives,
      saplings: n.saplings,
      adopted: n.adopted,
      raised: n.raised,
      pendingPayments: n.pending_payments,
      proofsToCheck: n.proofs_to_check,
      needsPlot: n.needs_plot,
      users: n.users,
      newUsers: n.new_users,
      drafts: n.drafts,
      plots: n.plots,
      seedlings: n.seedlings,
      surveysToCheck: n.surveys_to_check,
      surveyRequests: n.survey_requests,
      surveysOverdue: n.surveys_overdue,
      tripsThisMonth: n.trips_month,
      seatsComing: n.seats_coming,
      saplingsByMonth: perMonth(saplings),
      signupsByMonth: perMonth(signups),
    })
  }),
)

/* ---------- volunteer requests (SRS VLM) ---------- */

router.get(
  '/volunteer-applications',
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      `SELECT v.id, v.area, v.days, v.boat, v.created_at, u.full_name, u.email, u.phone
       FROM volunteer_applications v JOIN users u ON u.id = v.user_id
       WHERE v.status = 'pending'
       ORDER BY v.created_at`,
    )
    res.json({
      applications: rows.map((r) => ({
        id: r.id,
        name: r.full_name,
        email: r.email,
        phone: r.phone,
        area: r.area,
        days: r.days,
        boat: r.boat,
        createdAt: r.created_at,
      })),
    })
  }),
)

// Approve or decline a request. Approving makes the person a volunteer.
router.post(
  '/volunteer-applications/:id/:decision',
  handle(async (req, res) => {
    const id = readId(req)
    const decision = z.enum(['approve', 'decline']).safeParse(req.params.decision)
    if (!decision.success) throw notFound()

    const db = await getDb()
    await db.tx(async (q) => {
      const status = decision.data === 'approve' ? 'approved' : 'declined'
      const { rows } = await q(`UPDATE volunteer_applications SET status = $2 WHERE id = $1 AND status = 'pending' RETURNING user_id`, [id, status])
      if (!rows[0]) throw notFound('That request was already handled or does not exist.')
      // staff and company accounts keep their role; a visitor becomes a volunteer
      if (status === 'approved') await q(`UPDATE users SET role = 'volunteer' WHERE id = $1 AND role = 'visitor'`, [rows[0].user_id])
      await notify(q, rows[0].user_id, {
        title: status === 'approved' ? 'You are a Timar volunteer' : 'About your volunteer request',
        body:
          status === 'approved'
            ? 'Saltwater Marina approved your request. Photo surveys and drives will appear on your dashboard.'
            : 'Saltwater Marina cannot take on more volunteers right now. You can still join trips and adopt mangroves.',
        link: status === 'approved' ? 'surveys' : '',
      })
    })
    res.status(204).end()
  }),
)

// Every approved volunteer: where and when they can help, and what they have done so far.
router.get(
  '/volunteers',
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.created_at, v.area, v.days, v.boat, v.emergency_phone, v.created_at AS since,
         (SELECT count(*) FROM surveys s WHERE s.volunteer_id = u.id AND s.status IN ('assigned', 'returned')) AS open_surveys,
         (SELECT count(*) FROM surveys s WHERE s.volunteer_id = u.id AND s.status IN ('assigned', 'returned') AND s.due_on < CURRENT_DATE) AS late_surveys
       FROM users u LEFT JOIN LATERAL (SELECT * FROM volunteer_applications WHERE user_id = u.id ORDER BY created_at DESC LIMIT 1) v ON true
       WHERE u.role = 'volunteer' ORDER BY u.full_name`,
    )
    const volunteers = []
    for (const r of rows) {
      const rec = await volunteerRecord(db.query, r.id)
      volunteers.push({
        id: r.id,
        name: r.full_name,
        email: r.email,
        phone: r.phone,
        area: r.area,
        days: r.days ?? [],
        boat: r.boat,
        emergency: r.emergency_phone,
        since: r.since ?? r.created_at,
        openSurveys: Number(r.open_surveys),
        lateSurveys: Number(r.late_surveys),
        surveys: rec.surveys,
        trips: rec.trips,
        plots: rec.plots,
        hours: rec.hours,
      })
    }
    res.json({ volunteers })
  }),
)

router.get(
  '/volunteers/:id',
  handle(async (req, res) => {
    const id = readId(req)
    const db = await getDb()
    const u = (await db.query(`SELECT full_name, role FROM users WHERE id = $1`, [id])).rows[0]
    if (!u || u.role !== 'volunteer') throw notFound('That person is not a volunteer. Reload the list.')
    res.json({ name: u.full_name, record: await volunteerRecord(db.query, id) })
  }),
)

/* ---------- adoptions (SRS 4.9) ---------- */

// userPlots: plots this adopter already has, so staff can plant a new adoption next to the old one
const adoptionOut = (r) => ({
  ...ownAdoption(r),
  user: { id: r.user_id, name: r.full_name, email: r.email, role: r.role },
  userPlots: r.user_plots ?? [],
})

const rs = (n) => `Rs. ${Number(n).toLocaleString('en-US')}`
const mangroves = (n) => `${Number(n).toLocaleString('en-US')} ${Number(n) === 1 ? 'mangrove' : 'mangroves'}`
// the adopter of an adoption, to tell them what happened to it
const adopterOf = async (db, id) =>
  (await db.query('SELECT a.user_id, u.email, u.full_name, a.quantity, a.amount_pkr FROM adoptions a JOIN users u ON u.id = a.user_id WHERE a.id = $1', [id])).rows[0]

router.get(
  '/adoptions',
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      `SELECT a.*, u.full_name, u.email, u.role,
         ARRAY(SELECT DISTINCT x.plot_code FROM adoptions x WHERE x.user_id = a.user_id AND x.plot_code IS NOT NULL ORDER BY x.plot_code) AS user_plots
       FROM adoptions a JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC`,
    )
    res.json({ adoptions: rows.map(adoptionOut) })
  }),
)

// Records that a pending adoption has been paid.
router.post(
  '/adoptions/:id/paid',
  handle(async (req, res) => {
    const db = await getDb()
    const id = readId(req)
    const { rows } = await db.query(`UPDATE adoptions SET status = 'paid', paid_by = 'transfer' WHERE id = $1 AND status = 'pending' RETURNING id`, [id])
    if (!rows[0]) {
      const a = (await db.query('SELECT status FROM adoptions WHERE id = $1', [id])).rows[0]
      if (!a) throw notFound(`There is no adoption ${reference(id)}. The adopter may have cancelled it; reload the list.`)
      throw conflict(`${reference(id)} is already marked ${a.status}, so there is nothing to confirm.`, { code: 'not_pending' })
    }
    const who = await adopterOf(db, id)
    await notify(db.query, who.user_id, { title: `Payment confirmed: ${reference(id)}`, body: `${rs(who.amount_pkr)} received. Your ${mangroves(who.quantity)} are adopted.`, link: 'adopt' })
    await sendNoticeEmail({
      to: who.email,
      name: who.full_name,
      subject: `Payment confirmed: ${reference(id)}`,
      lines: [
        `Saltwater Marina received your payment of ${rs(who.amount_pkr)} for ${reference(id)}. Your ${mangroves(who.quantity)} are adopted.`,
        'We will tell you which plot they are planted in.',
      ],
    })
    res.status(204).end()
  }),
)

// Turns down the proof an adopter sent (wrong amount, no such transaction ...). The adoption stays
// waiting for payment and the adopter sees the reason, so they can check it and send it again.
router.post(
  '/adoptions/:id/reject-proof',
  handle(async (req, res) => {
    const { reason } = z
      .object({ reason: z.string().trim().min(5, 'Say why the proof was not accepted, so the adopter knows what to fix.').max(300) })
      .parse(req.body)
    const id = readId(req)
    const db = await getDb()
    const a = (await db.query('SELECT status, proof_sent_at FROM adoptions WHERE id = $1', [id])).rows[0]
    if (!a) throw notFound(`There is no adoption ${reference(id)}. The adopter may have cancelled it; reload the list.`)
    if (a.status !== 'pending') throw conflict(`${reference(id)} is already ${a.status}, so its proof cannot be turned down.`, { code: 'not_pending' })
    if (!a.proof_sent_at) throw conflict(`The adopter has not sent proof for ${reference(id)} yet, so there is nothing to turn down.`, { code: 'no_proof' })
    await db.query('UPDATE adoptions SET proof_sent_at = NULL, rejected_note = $2 WHERE id = $1', [id, reason])
    const who = await adopterOf(db, id)
    await notify(db.query, who.user_id, { title: `Proof for ${reference(id)} not accepted`, body: reason, link: 'adopt' })
    await sendNoticeEmail({
      to: who.email,
      name: who.full_name,
      subject: `Your payment proof for ${reference(id)} was not accepted`,
      lines: [`Saltwater Marina could not match your payment proof for ${reference(id)}: ${reason}`, 'Please check the transfer and send the proof again from your dashboard.'],
    })
    res.status(204).end()
  }),
)

// The receipt screenshot an adopter sent, for staff checking the payment.
router.get(
  '/adoptions/:id/receipt',
  handle(async (req, res) => {
    const db = await getDb()
    const a = (await db.query('SELECT receipt FROM adoptions WHERE id = $1', [readId(req)])).rows[0]
    if (!a?.receipt) throw notFound('No receipt was sent for this adoption.')
    res.set('Cache-Control', 'private, max-age=3600').sendFile(a.receipt, { root: RECEIPT_DIR })
  }),
)

/*
  Decides where a paid adoption's saplings are planted. Staff either
  - add them to a plot the same adopter already has: the plot's seedling count goes up by the
    adoption's quantity, or
  - give them a new plot nobody has yet.
  A plot never mixes adopters. The adopter gets the plot, staff's note and an email.
*/
router.put(
  '/adoptions/:id/plot',
  handle(async (req, res) => {
    const id = readId(req)
    const { plot, note } = z
      .object({
        plot: z.string().trim().toUpperCase().regex(/^[A-Z]{2}-\d{3}$/, 'Use a plot code like KD-014.'),
        note: z.string().trim().max(300, 'Keep the note to the adopter under 300 characters.').default(''),
      })
      .parse(req.body)
    const db = await getDb()
    const result = await db.tx(async (q) => {
      // lock the adoption and the plot so two staff cannot give the same plot away at once
      const a = (await q('SELECT user_id, status, plot_code, quantity FROM adoptions WHERE id = $1 FOR UPDATE', [id])).rows[0]
      if (!a) throw notFound(`There is no adoption ${reference(id)}. The adopter may have cancelled it; reload the list.`)
      if (a.status !== 'paid') throw badRequest(`${reference(id)} is not paid yet. Mark it paid once the transfer arrives, then choose its plot.`, { field: 'plot' })
      if (a.plot_code) throw conflict(`${reference(id)} is already planted in ${a.plot_code}. Reload the list.`, { code: 'has_plot', field: 'plot' })
      const p = (await q('SELECT code, site FROM plots WHERE code = $1 FOR UPDATE', [plot])).rows[0]
      if (!p) throw badRequest(`There is no plot ${plot}. Add it under Plots first, then choose it here.`, { field: 'plot' })
      const owner = (await q('SELECT user_id FROM adoptions WHERE plot_code = $1 LIMIT 1', [plot])).rows[0]
      if (owner && owner.user_id !== a.user_id) {
        throw conflict(`${plot} belongs to another adopter. Plots are not shared; pick one of this adopter's plots or a free plot.`, { code: 'plot_taken', field: 'plot' })
      }
      const added = Boolean(owner)
      if (added) await q('UPDATE plots SET seedlings = seedlings + $2 WHERE code = $1', [plot, a.quantity])
      await q('UPDATE adoptions SET plot_code = $2, plot_note = NULLIF($3, \'\') WHERE id = $1', [id, plot, note])
      return { added, site: p.site }
    })

    const who = await adopterOf(db, id)
    await notify(db.query, who.user_id, {
      title: `Planted in ${plot}`,
      body: result.added ? `${mangroves(who.quantity)} from ${reference(id)} joined your plot ${plot}.` : `${mangroves(who.quantity)} from ${reference(id)} are in your new plot ${plot}.`,
      link: 'mangroves',
    })
    await sendNoticeEmail({
      to: who.email,
      name: who.full_name,
      subject: `Your mangroves are planted in ${plot}`,
      lines: [
        result.added
          ? `The ${mangroves(who.quantity)} from ${reference(id)} were planted in your plot ${plot} on ${result.site}, next to your earlier ones.`
          : `The ${mangroves(who.quantity)} from ${reference(id)} were planted in a new plot, ${plot} on ${result.site}. It is yours.`,
        ...(note ? [`A note from Saltwater Marina: ${note}`] : []),
        'Survey photos of the plot will appear on your dashboard after each visit.',
      ],
    })
    res.json({ plot, added: result.added })
  }),
)

/* ---------- users and roles (SRS ADM) ---------- */

router.get(
  '/users',
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.email_verified, u.company_name, u.created_at,
         (SELECT COALESCE(sum(quantity), 0) FROM adoptions a WHERE a.user_id = u.id AND a.status = 'paid') AS adopted
       FROM users u ORDER BY u.created_at DESC`,
    )
    res.json({
      users: rows.map((u) => ({
        id: u.id,
        name: u.full_name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        verified: u.email_verified,
        company: u.company_name,
        adopted: Number(u.adopted),
        createdAt: u.created_at,
      })),
    })
  }),
)

router.put(
  '/users/:id/role',
  handle(async (req, res) => {
    if (req.user.role !== 'admin') throw forbidden('Only an admin can change roles.')
    const id = readId(req)
    const { role } = z.object({ role: z.enum(ROLES) }).parse(req.body)
    if (id === req.user.id) throw badRequest('You cannot change your own role.', { field: 'role' })
    const db = await getDb()
    const { rows } = await db.query('UPDATE users SET role = $2 WHERE id = $1 RETURNING id', [id, role])
    if (!rows[0]) throw notFound()
    res.status(204).end()
  }),
)

export default router
