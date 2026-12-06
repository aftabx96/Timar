import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { ApiError, badRequest, conflict, handle } from '../lib/errors.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { sendNoticeEmail } from '../lib/mailer.js'
import { UPLOAD_DIR, imageData, saveImage } from './uploads.js'
import { notify, notifyStaff } from '../lib/notify.js'
import { volunteerRecord } from '../lib/hours.js'

/*
  Photo surveys (SRS survival survey management). Nobody counts plants: a volunteer photographs a
  plot from each of its marked stakes, and a coordinator checks the photos.
  1. Staff assign a survey of a plot to a volunteer, with a due date. The volunteer is emailed.
  0. An adopter can ask for a survey of their plot. Staff assign a volunteer to it (step 1) with a
     reply to the adopter, or decline it with a reason.
  2. The volunteer uploads one photo per stake (1 to 4), adds notes, and submits.
  3. Staff verify it, and the photos join the plot's photo timeline (its adopters are emailed),
     or return it with a reason, and the volunteer fixes it and submits again.
*/

export const STAKES = 4 // every plot has four marked stakes, facing N, E, S and W
const router = Router()
const staff = [requireAuth, requireRole('admin', 'coordinator')]
const idOf = (req) => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id)
  return id.success ? id.data : 0
}
const ymd = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))
const day = (d) => new Date(`${ymd(d)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

const LIST = `
  SELECT s.*, p.code, p.site, p.location, p.lat, p.lng, p.planted_on, u.full_name AS volunteer, u.email AS volunteer_email, u.phone AS volunteer_phone,
    s.due_on < CURRENT_DATE AS overdue,
    r.full_name AS requester, r.email AS requester_email, r.role AS requester_role, r.company_name AS requester_company
  FROM surveys s JOIN plots p ON p.id = s.plot_id LEFT JOIN users u ON u.id = s.volunteer_id LEFT JOIN users r ON r.id = s.requested_by`

const surveyOut = (s) => ({
  id: s.id,
  title: s.title,
  dueOn: ymd(s.due_on),
  overdue: Boolean(s.overdue) && ['assigned', 'returned'].includes(s.status),
  instructions: s.instructions,
  status: s.status,
  photos: (s.photos ?? []).slice().sort((a, b) => a.stake - b.stake),
  notes: s.notes,
  reviewNote: s.review_note,
  submittedAt: s.submitted_at,
  checkedAt: s.checked_at,
  plot: { id: s.plot_id, code: s.code, site: s.site, location: s.location, lat: s.lat, lng: s.lng, plantedOn: ymd(s.planted_on) },
  volunteer: s.volunteer_id ? { id: s.volunteer_id, name: s.volunteer, email: s.volunteer_email, phone: s.volunteer_phone } : null,
  // when an adopter asked for it: who, what they want to see, and staff's reply
  request: s.requested_by
    ? { by: s.requester_role === 'company' && s.requester_company ? s.requester_company : s.requester, note: s.request_note, reply: s.response_note, at: s.created_at }
    : null,
})

/* ---------- the volunteer's own surveys ---------- */

router.get(
  '/me/surveys',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(`${LIST} WHERE s.volunteer_id = $1 ORDER BY s.status = 'verified', s.due_on`, [req.user.id])
    // what they have done, for their dashboard
    const trips = (
      await db.query(
        `SELECT count(*) FILTER (WHERE b.attended) AS joined, count(*) FILTER (WHERE t.trip_date >= CURRENT_DATE) AS coming
         FROM trip_bookings b JOIN trips t ON t.id = b.trip_id WHERE b.user_id = $1 AND b.status = 'paid'`,
        [req.user.id],
      )
    ).rows[0]
    const done = rows.filter((s) => ['submitted', 'verified'].includes(s.status))
    res.json({
      surveys: rows.map(surveyOut),
      stats: {
        toDo: rows.filter((s) => ['assigned', 'returned'].includes(s.status)).length,
        submitted: done.length,
        verified: rows.filter((s) => s.status === 'verified').length,
        plots: new Set(done.map((s) => s.plot_id)).size,
        tripsJoined: Number(trips.joined),
        tripsComing: Number(trips.coming),
      },
    })
  }),
)

const mine = async (db, req) => {
  const s = (await db.query(`${LIST} WHERE s.id = $1 AND s.volunteer_id = $2`, [idOf(req), req.user.id])).rows[0]
  if (!s) throw new ApiError(404, 'That survey is not assigned to you. It may have been moved to someone else; reload the page.', { code: 'not_found' })
  return s
}
const editable = (s) => {
  if (s.status === 'submitted') throw conflict(`You already sent ${s.title} for ${s.code}. A coordinator is checking it.`, { code: 'submitted' })
  if (s.status === 'verified') throw conflict(`${s.title} for ${s.code} is already checked and on the plot's timeline.`, { code: 'verified' })
}

// One stake photo (and a note about it). Sending it again for the same stake replaces it.
router.put(
  '/me/surveys/:id/stakes/:stake',
  requireAuth,
  handle(async (req, res) => {
    const stake = z.coerce.number().int().min(1).max(STAKES).safeParse(req.params.stake)
    if (!stake.success) throw badRequest(`Stakes are numbered 1 to ${STAKES}.`, { field: 'stake' })
    const { data, note } = z
      .object({
        data: imageData,
        note: z.string().trim().max(200, 'Keep the note on this stake under 200 characters.').default(''),
      })
      .parse(req.body)
    const db = await getDb()
    const s = await mine(db, req)
    editable(s)
    const src = `/uploads/${saveImage(data, UPLOAD_DIR, 'data')}`
    const photos = (s.photos ?? []).filter((p) => p.stake !== stake.data).concat({ src, stake: stake.data, note })
    await db.query('UPDATE surveys SET photos = $2::jsonb WHERE id = $1', [s.id, JSON.stringify(photos)])
    res.json({ survey: surveyOut((await db.query(`${LIST} WHERE s.id = $1`, [s.id])).rows[0]) })
  }),
)

// Sends the survey for checking, once every stake has a photo.
router.post(
  '/me/surveys/:id/submit',
  requireAuth,
  handle(async (req, res) => {
    const { notes } = z.object({ notes: z.string().trim().max(1000, 'Keep the notes under 1,000 characters.').default('') }).parse(req.body ?? {})
    const db = await getDb()
    const s = await mine(db, req)
    editable(s)
    const have = new Set((s.photos ?? []).map((p) => p.stake))
    const missing = Array.from({ length: STAKES }, (_, i) => i + 1).filter((n) => !have.has(n))
    if (missing.length) {
      throw badRequest(`Add a photo from stake ${missing.join(', ').replace(/, (\d+)$/, ' and $1')} first. Every stake needs one, so the next visit can be compared.`, {
        field: 'photos',
      })
    }
    await db.query(`UPDATE surveys SET status = 'submitted', notes = $2, submitted_at = now() WHERE id = $1`, [s.id, notes])
    await notifyStaff(db.query, { title: `Survey of ${s.code} to check`, body: `${req.user.name} sent ${STAKES} stake photos for "${s.title}".`, link: 'surveys' })
    res.json({ survey: surveyOut((await db.query(`${LIST} WHERE s.id = $1`, [s.id])).rows[0]) })
  }),
)

// The volunteer's hours: every drive they came to and every checked survey, for the Hours page and
// the certificate.
router.get(
  '/me/hours',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const since = (await db.query(`SELECT created_at FROM volunteer_applications WHERE user_id = $1 AND status = 'approved' ORDER BY created_at LIMIT 1`, [req.user.id])).rows[0]
    res.json({ record: await volunteerRecord(db.query, req.user.id), name: req.user.name, since: since?.created_at ?? null })
  }),
)

/* ---------- staff ---------- */

router.get(
  '/admin/surveys',
  ...staff,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(`${LIST} ORDER BY s.status = 'submitted' DESC, s.due_on DESC`)
    res.json({ surveys: rows.map(surveyOut) })
  }),
)

// Who a survey can be given to: approved volunteers, with their area and free days.
router.get(
  '/admin/surveys/volunteers',
  ...staff,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      `SELECT u.id, u.full_name, v.area, v.days,
         (SELECT count(*) FROM surveys s WHERE s.volunteer_id = u.id AND s.status IN ('assigned', 'returned')) AS open
       FROM users u LEFT JOIN LATERAL (SELECT area, days FROM volunteer_applications WHERE user_id = u.id ORDER BY created_at DESC LIMIT 1) v ON true
       WHERE u.role = 'volunteer' ORDER BY u.full_name`,
    )
    res.json({ volunteers: rows.map((v) => ({ id: v.id, name: v.full_name, area: v.area, days: v.days ?? [], open: Number(v.open) })) })
  }),
)

router.post(
  '/admin/surveys',
  ...staff,
  handle(async (req, res) => {
    const b = z
      .object({
        plotId: z.coerce.number().int().positive({ message: 'Choose the plot to survey.' }),
        volunteerId: z.coerce.number().int().positive({ message: 'Choose the volunteer who will go.' }),
        title: z.string().trim().min(4, 'Name the visit, like "Month 3 photo survey".').max(80),
        dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick the date the photos are due.'),
        instructions: z.string().trim().max(600).default(''),
      })
      .parse(req.body)
    const db = await getDb()
    const plot = (await db.query('SELECT code, site FROM plots WHERE id = $1', [b.plotId])).rows[0]
    if (!plot) throw badRequest('That plot does not exist any more. Reload the page.', { field: 'plotId' })
    const v = (await db.query(`SELECT full_name, email, role FROM users WHERE id = $1`, [b.volunteerId])).rows[0]
    if (!v || v.role !== 'volunteer') throw badRequest('Surveys go to approved volunteers only. Approve their request under Volunteers first.', { field: 'volunteerId' })
    const past = (await db.query('SELECT $1::date < CURRENT_DATE AS past', [b.dueOn])).rows[0].past
    if (past) throw badRequest('The due date has already passed. Pick today or a later day.', { field: 'dueOn' })
    const { rows } = await db.query(
      `INSERT INTO surveys (plot_id, volunteer_id, title, due_on, instructions) VALUES ($1, $2, $3, $4::date, $5) RETURNING id`,
      [b.plotId, b.volunteerId, b.title, b.dueOn, b.instructions],
    )
    await notify(db.query, b.volunteerId, { title: `New photo survey: ${plot.code}`, body: `"${b.title}" on ${plot.site}, due ${day(b.dueOn)}.`, link: 'surveys' })
    await sendNoticeEmail({
      to: v.email,
      name: v.full_name,
      subject: `New photo survey: ${plot.code}, due ${day(b.dueOn)}`,
      lines: [
        `Saltwater Marina has asked you to do "${b.title}" for plot ${plot.code} on ${plot.site}, by ${day(b.dueOn)}.`,
        `Photograph the plot from each of its ${STAKES} marked stakes and upload the photos from your dashboard.`,
        ...(b.instructions ? [`Notes from the coordinator: ${b.instructions}`] : []),
      ],
    })
    res.status(201).json({ survey: surveyOut((await db.query(`${LIST} WHERE s.id = $1`, [rows[0].id])).rows[0]) })
  }),
)

const oneSurvey = async (db, req) => {
  const s = (await db.query(`${LIST} WHERE s.id = $1`, [idOf(req)])).rows[0]
  if (!s) throw new ApiError(404, 'That survey does not exist any more. Reload the list.', { code: 'not_found' })
  return s
}

// The photos are right: they join the plot's timeline, and everyone who adopted the plot is told.
router.post(
  '/admin/surveys/:id/verify',
  ...staff,
  handle(async (req, res) => {
    const db = await getDb()
    const s = await oneSurvey(db, req)
    if (s.status !== 'submitted') throw conflict(`${s.title} for ${s.code} is ${s.status}, not waiting to be checked.`, { code: 'not_submitted' })
    await db.query(`UPDATE surveys SET status = 'verified', checked_at = now(), review_note = '' WHERE id = $1`, [s.id])
    const adopters = (
      await db.query(`SELECT DISTINCT u.id, u.email, u.full_name FROM adoptions a JOIN users u ON u.id = a.user_id WHERE a.plot_code = $1 AND a.status = 'paid'`, [s.code])
    ).rows
    await notify(
      db.query,
      adopters.map((a) => a.id),
      { title: `New photos of ${s.code}`, body: `The ${s.title.toLowerCase()} is checked: ${STAKES} new stake photos on the timeline.`, link: 'mangroves' },
    )
    await notify(db.query, s.volunteer_id, { title: `Your ${s.code} survey is checked`, body: `"${s.title}" is accepted and on the plot's timeline. Thank you.`, link: 'surveys' })
    for (const a of adopters) {
      await sendNoticeEmail({
        to: a.email,
        name: a.full_name,
        subject: `New photos of your plot ${s.code}`,
        lines: [`The ${s.title.toLowerCase()} of ${s.code} on ${s.site} is checked: ${STAKES} new photos, one from each marked stake.`, 'They are on the plot\'s photo timeline.'],
      })
    }
    res.json({ survey: surveyOut((await db.query(`${LIST} WHERE s.id = $1`, [s.id])).rows[0]), told: adopters.length })
  }),
)

// Something is wrong with the photos: back to the volunteer with the reason.
router.post(
  '/admin/surveys/:id/return',
  ...staff,
  handle(async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(5, 'Say what needs fixing, so the volunteer knows what to redo.').max(300) }).parse(req.body)
    const db = await getDb()
    const s = await oneSurvey(db, req)
    if (s.status !== 'submitted') throw conflict(`${s.title} for ${s.code} is ${s.status}, not waiting to be checked.`, { code: 'not_submitted' })
    await db.query(`UPDATE surveys SET status = 'returned', review_note = $2 WHERE id = $1`, [s.id, reason])
    await notify(db.query, s.volunteer_id, { title: `Please redo part of the ${s.code} survey`, body: reason, link: 'surveys' })
    if (s.volunteer_email) {
      await sendNoticeEmail({
        to: s.volunteer_email,
        name: s.volunteer,
        subject: `Please redo part of the ${s.code} survey`,
        lines: [`A coordinator looked at "${s.title}" for ${s.code} and sent it back: ${reason}`, 'Replace the photos that need it on your dashboard and send it again.'],
      })
    }
    res.status(204).end()
  }),
)

/* ---------- survey requests from adopters ---------- */

const OPEN = ['requested', 'assigned', 'submitted', 'returned']

// An adopter asks for a photo survey of their own plot, saying what they would like to see.
router.post(
  '/me/plots/:code/survey-request',
  requireAuth,
  handle(async (req, res) => {
    const code = String(req.params.code).toUpperCase()
    const { note } = z
      .object({ note: z.string().trim().min(5, 'Say what you would like to see, for example "how the seedlings near stake 3 are doing after the storm".').max(400) })
      .parse(req.body ?? {})
    const db = await getDb()
    const plot = (
      await db.query(
        `SELECT p.id, p.code, p.site FROM plots p WHERE p.code = $1 AND EXISTS (SELECT 1 FROM adoptions a WHERE a.plot_code = p.code AND a.user_id = $2 AND a.status = 'paid')`,
        [code, req.user.id],
      )
    ).rows[0]
    if (!plot) throw new ApiError(404, 'You can ask for a survey of your own plots only.', { code: 'not_found' })
    const open = (await db.query(`SELECT status, created_at FROM surveys WHERE plot_id = $1 AND requested_by = $2 AND status = ANY($3::text[])`, [plot.id, req.user.id, OPEN])).rows[0]
    if (open) {
      throw conflict(
        open.status === 'requested'
          ? `You already asked for a survey of ${plot.code}. Saltwater Marina will answer it soon.`
          : `A survey of ${plot.code} you asked for is already under way. Its photos will come to your timeline.`,
        { code: 'already_requested' },
      )
    }
    const { rows } = await db.query(
      `INSERT INTO surveys (plot_id, title, due_on, status, requested_by, request_note) VALUES ($1, 'Photo survey you asked for', CURRENT_DATE, 'requested', $2, $3) RETURNING id`,
      [plot.id, req.user.id, note],
    )
    await notifyStaff(db.query, { title: `Survey request for ${plot.code}`, body: `${req.user.name}: "${note}"`, link: 'surveys' })
    res.status(201).json({ survey: surveyOut((await db.query(`${LIST} WHERE s.id = $1`, [rows[0].id])).rows[0]) })
  }),
)

const requestOf = async (db, req) => {
  const s = (await db.query(`${LIST} WHERE s.id = $1`, [idOf(req)])).rows[0]
  if (!s) throw new ApiError(404, 'That request does not exist any more. Reload the list.', { code: 'not_found' })
  if (s.status !== 'requested') throw conflict(`This request is already answered (${s.status}).`, { code: 'answered' })
  return s
}

// Staff take a request on: a volunteer, a due date and a reply to the adopter.
router.post(
  '/admin/surveys/:id/accept',
  ...staff,
  handle(async (req, res) => {
    const b = z
      .object({
        volunteerId: z.coerce.number().int().positive({ message: 'Choose the volunteer who will go.' }),
        title: z.string().trim().min(4, 'Name the visit, like "Photo survey you asked for".').max(80),
        dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick the date the photos are due.'),
        instructions: z.string().trim().max(600).default(''),
        reply: z.string().trim().max(400).default(''),
      })
      .parse(req.body)
    const db = await getDb()
    const s = await requestOf(db, req)
    const v = (await db.query('SELECT full_name, email, role FROM users WHERE id = $1', [b.volunteerId])).rows[0]
    if (!v || v.role !== 'volunteer') throw badRequest('Surveys go to approved volunteers only. Approve their request under Volunteers first.', { field: 'volunteerId' })
    if ((await db.query('SELECT $1::date < CURRENT_DATE AS past', [b.dueOn])).rows[0].past) throw badRequest('The due date has already passed. Pick today or a later day.', { field: 'dueOn' })
    // what the adopter asked to see goes to the volunteer too
    const instructions = [b.instructions, s.request_note ? `The adopter asked: ${s.request_note}` : ''].filter(Boolean).join(' ')
    await db.query(
      `UPDATE surveys SET status = 'assigned', volunteer_id = $2, title = $3, due_on = $4::date, instructions = $5, response_note = $6 WHERE id = $1`,
      [s.id, b.volunteerId, b.title, b.dueOn, instructions, b.reply],
    )
    await notify(db.query, b.volunteerId, { title: `New photo survey: ${s.code}`, body: `"${b.title}" on ${s.site}, due ${day(b.dueOn)}. An adopter asked for it.`, link: 'surveys' })
    await notify(db.query, s.requested_by, {
      title: `Your survey of ${s.code} is planned`,
      body: `A volunteer will photograph it by ${day(b.dueOn)}.${b.reply ? ` ${b.reply}` : ''}`,
      link: 'mangroves',
    })
    await sendNoticeEmail({
      to: v.email,
      name: v.full_name,
      subject: `New photo survey: ${s.code}, due ${day(b.dueOn)}`,
      lines: [`Saltwater Marina has asked you to do "${b.title}" for plot ${s.code} on ${s.site}, by ${day(b.dueOn)}.`, ...(instructions ? [`Notes: ${instructions}`] : [])],
    })
    if (s.requester_email) {
      await sendNoticeEmail({
        to: s.requester_email,
        name: s.requester,
        subject: `Your photo survey of ${s.code} is planned`,
        lines: [`A volunteer will photograph ${s.code} by ${day(b.dueOn)}. The photos come to your timeline once a coordinator checks them.`, ...(b.reply ? [`Saltwater Marina: ${b.reply}`] : [])],
      })
    }
    res.json({ survey: surveyOut((await db.query(`${LIST} WHERE s.id = $1`, [s.id])).rows[0]) })
  }),
)

// Staff cannot take a request on now: the adopter gets the reason.
router.post(
  '/admin/surveys/:id/decline',
  ...staff,
  handle(async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(5, 'Tell the adopter why, for example "the next visit to Kaderu is already on 12 December".').max(400) }).parse(req.body)
    const db = await getDb()
    const s = await requestOf(db, req)
    await db.query(`UPDATE surveys SET status = 'declined', response_note = $2 WHERE id = $1`, [s.id, reason])
    await notify(db.query, s.requested_by, { title: `About your survey request for ${s.code}`, body: reason, link: 'mangroves' })
    if (s.requester_email) {
      await sendNoticeEmail({ to: s.requester_email, name: s.requester, subject: `About your survey request for ${s.code}`, lines: [reason] })
    }
    res.status(204).end()
  }),
)

// Removes a survey that was assigned by mistake, before any photo is in.
router.delete(
  '/admin/surveys/:id',
  ...staff,
  handle(async (req, res) => {
    const db = await getDb()
    const s = await oneSurvey(db, req)
    if (s.status !== 'assigned' || (s.photos ?? []).length) {
      throw conflict('Only a survey with no photos yet can be removed. Photos are part of the plot record.', { code: 'survey_in_use' })
    }
    await db.query('DELETE FROM surveys WHERE id = $1', [s.id])
    res.status(204).end()
  }),
)

export default router
