import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { ApiError, conflict, handle } from '../lib/errors.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { readUserId } from '../lib/session.js'

/*
  Plantation plots (SRS plot registry). Anyone can list them; admins and coordinators create, edit
  and delete. A plot's status comes from its latest survey: new, waiting for review, checked or returned.
*/

const router = Router()
const staff = [requireAuth, requireRole('admin', 'coordinator')]
const notFound = () => new ApiError(404, 'There is no plot with that number. It may have been deleted; reload the page to see the current list.', { code: 'not_found' })
const idParam = z.coerce.number().int().positive()

export const PLOT_CODE = /^[A-Z]{2}-\d{3}$/

// Each site's letters in a plot code. A new plot gets the next number on its site: KD-031 is the
// highest on Kaderu Island, so the next one is KD-032. Staff never type the code.
export const SITE_LETTERS = {
  'Kaderu Island': 'KD',
  'Buddo Island': 'BU',
  'Kairi Creek': 'KR',
  'Rehri Goth': 'RG',
  'Ibrahim Hyderi': 'IH',
  'Keti Bandar': 'KB',
}
const lettersOf = (site) => SITE_LETTERS[site] ?? site.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase().padEnd(2, 'X')

async function nextCode(q, site) {
  const letters = lettersOf(site)
  const { rows } = await q(`SELECT COALESCE(max(substring(code from 4)::int), 0) + 1 AS n FROM plots WHERE code ~ $1`, [`^${letters}-[0-9]{3}$`])
  return `${letters}-${String(rows[0].n).padStart(3, '0')}`
}

const body = z.object({
  code: z.string().trim().toUpperCase().regex(PLOT_CODE, 'Use a plot code like KD-014.'),
  site: z.string().trim().min(2, 'Which site is the plot on?').max(80),
  location: z.string().trim().max(80).default(''),
  species: z.string().trim().min(2, 'Which species was planted?').max(80),
  plantedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick the planting date.'),
  seedlings: z.coerce.number().int().min(0).max(1_000_000),
  lat: z.coerce.number().min(-90).max(90).nullable().optional(),
  lng: z.coerce.number().min(-180).max(180).nullable().optional(),
  // the outline drawn on the map: at least four corners, each a [lat, lng] pair
  boundary: z
    .array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]))
    .min(4, 'Draw at least four corners for the outline.')
    .max(100, 'Use at most 100 points for the outline.')
    .nullable()
    .optional(),
})

// each plot with its latest survey and the one adopter it belongs to (they may have several adoptions in it)
const LIST = `
  SELECT p.*, s.status AS survey_status, s.due_on AS survey_due,
    (SELECT CASE WHEN u.role = 'company' AND u.company_name <> '' THEN u.company_name ELSE u.full_name END
     FROM adoptions a JOIN users u ON u.id = a.user_id WHERE a.plot_code = p.code LIMIT 1) AS adopter,
    (SELECT u.role = 'company' FROM adoptions a JOIN users u ON u.id = a.user_id WHERE a.plot_code = p.code LIMIT 1) AS adopter_company
  FROM plots p
  LEFT JOIN LATERAL (
    SELECT status, due_on FROM surveys WHERE plot_id = p.id AND status IN ('submitted', 'verified', 'returned') ORDER BY due_on DESC LIMIT 1
  ) s ON true`

const STATUS = { verified: 'checked', submitted: 'review', returned: 'returned' }

export const plotOut = (r) => ({
  id: r.id,
  code: r.code,
  site: r.site,
  location: r.location,
  species: r.species,
  plantedOn: String(r.planted_on).slice(0, 10),
  seedlings: r.seedlings,
  lat: r.lat,
  lng: r.lng,
  boundary: r.boundary ?? null,
  adopter: r.adopter ?? null,
  adopted: Boolean(r.adopter),
  lastSurvey: r.survey_due ? String(r.survey_due).slice(0, 10) : null,
  status: STATUS[r.survey_status] ?? 'new',
})

// Anyone can see the plots. A person's name is private: outside staff, only a company that adopted
// a plot is named; a plot a private person adopted just shows as adopted.
router.get(
  '/plots',
  handle(async (req, res) => {
    const db = await getDb()
    const uid = readUserId(req)
    const viewer = uid ? (await db.query('SELECT role FROM users WHERE id = $1', [uid])).rows[0] : null
    const staffViewer = ['admin', 'coordinator'].includes(viewer?.role)
    const { rows } = await db.query(`${LIST} ORDER BY p.site, p.code`)
    res.json({ plots: rows.map((r) => ({ ...plotOut(r), adopter: staffViewer || r.adopter_company ? (r.adopter ?? null) : null })) })
  }),
)

// the signed in user's plots: where their paid adoptions were planted, how many are theirs, and the
// surveys a coordinator has verified (only checked photos go out to adopters)
router.get(
  '/me/plots',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      `SELECT x.*, m.mine, m.since FROM (${LIST}) x
       JOIN (SELECT plot_code, sum(quantity) AS mine, min(created_at) AS since FROM adoptions
             WHERE user_id = $1 AND status = 'paid' AND plot_code IS NOT NULL GROUP BY plot_code) m ON m.plot_code = x.code
       ORDER BY m.mine DESC`,
      [req.user.id],
    )
    const surveys = rows.length
      ? await db.query(
          `SELECT plot_id, title, due_on, photos, checked_at FROM surveys
           WHERE plot_id = ANY($1::int[]) AND status = 'verified' ORDER BY due_on`,
          [rows.map((r) => r.id)],
        )
      : { rows: [] }
    // the person's latest survey request for each plot, so the page can say where it stands
    const requests = rows.length
      ? await db.query(
          `SELECT DISTINCT ON (plot_id) id, plot_id, status, request_note, response_note, due_on, created_at FROM surveys
           WHERE plot_id = ANY($1::int[]) AND requested_by = $2 ORDER BY plot_id, created_at DESC`,
          [rows.map((r) => r.id), req.user.id],
        )
      : { rows: [] }
    const requestOf = (id) => {
      const q = requests.rows.find((x) => x.plot_id === id)
      return q
        ? { id: q.id, status: q.status, note: q.request_note, reply: q.response_note, dueOn: String(q.due_on instanceof Date ? q.due_on.toISOString() : q.due_on).slice(0, 10), createdAt: q.created_at }
        : null
    }
    res.json({
      plots: rows.map((r) => ({
        ...plotOut(r),
        request: requestOf(r.id),
        mine: Number(r.mine),
        since: r.since,
        surveys: surveys.rows
          .filter((s) => s.plot_id === r.id)
          .map((s) => ({ title: s.title, dueOn: String(s.due_on).slice(0, 10), photos: s.photos, checkedAt: s.checked_at })),
      })),
    })
  }),
)

// The code a new plot on a site would get, shown in the form before saving.
router.get(
  '/admin/plots/next-code',
  ...staff,
  handle(async (req, res) => {
    const site = z.string().trim().min(2).max(80).parse(req.query.site ?? '')
    const db = await getDb()
    res.json({ code: await nextCode(db.query, site) })
  }),
)

// one plot for staff: the adoption it was given to and every survey with its stake photos
router.get(
  '/admin/plots/:id',
  ...staff,
  handle(async (req, res) => {
    const id = idParam.safeParse(req.params.id)
    if (!id.success) throw notFound()
    const db = await getDb()
    const row = (await db.query(`${LIST} WHERE p.id = $1`, [id.data])).rows[0]
    if (!row) throw notFound()
    const adoptions = await db.query(
      `SELECT a.id, a.quantity, a.status, a.created_at, u.full_name, u.email, u.role, u.company_name
       FROM adoptions a JOIN users u ON u.id = a.user_id
       WHERE a.plot_code = $1 ORDER BY a.created_at`,
      [row.code],
    )
    const surveys = await db.query(
      `SELECT s.*, u.full_name AS volunteer FROM surveys s LEFT JOIN users u ON u.id = s.volunteer_id
       WHERE s.plot_id = $1 ORDER BY s.due_on DESC`,
      [id.data],
    )
    res.json({
      plot: plotOut(row),
      adoptions: adoptions.rows.map((a) => ({
        id: a.id,
        name: a.role === 'company' && a.company_name ? a.company_name : a.full_name,
        email: a.email,
        role: a.role,
        quantity: a.quantity,
        status: a.status,
        createdAt: a.created_at,
      })),
      surveys: surveys.rows.map((s) => ({
        id: s.id,
        title: s.title,
        dueOn: String(s.due_on).slice(0, 10),
        status: s.status,
        volunteer: s.volunteer,
        photos: s.photos,
        notes: s.notes,
        reviewNote: s.review_note,
        submittedAt: s.submitted_at,
        checkedAt: s.checked_at,
      })),
    })
  }),
)

const params = (p) => [p.code, p.site, p.location, p.species, p.plantedOn, p.seedlings, p.lat ?? null, p.lng ?? null, p.boundary ? JSON.stringify(p.boundary) : null]

// a second plot with the same code breaks the unique index; say so instead of a server error
const taken = (e) => {
  if (e.code === '23505') throw conflict('Another plot already uses that code.', { code: 'code_taken', field: 'code' })
  throw e
}

// Adds a plot. Its code is worked out here from the site, so any code sent along is ignored.
router.post(
  '/admin/plots',
  ...staff,
  handle(async (req, res) => {
    const p = body.omit({ code: true }).parse(req.body)
    const db = await getDb()
    const id = await db.tx(async (q) => {
      // two staff adding a plot on the same site at once: the second one simply takes the next number
      for (let tries = 0; ; tries++) {
        const code = await nextCode(q, p.site)
        const taken = (await q('SELECT 1 FROM plots WHERE code = $1', [code])).rows[0]
        if (!taken || tries === 5) {
          const { rows } = await q(
            `INSERT INTO plots (code, site, location, species, planted_on, seedlings, lat, lng, boundary)
             VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9::jsonb) RETURNING id`,
            params({ ...p, code }),
          )
          return rows[0].id
        }
      }
    })
    const plot = (await db.query(`${LIST} WHERE p.id = $1`, [id])).rows[0]
    res.status(201).json({ plot: plotOut(plot) })
  }),
)


router.put(
  '/admin/plots/:id',
  ...staff,
  handle(async (req, res) => {
    const id = idParam.safeParse(req.params.id)
    if (!id.success) throw notFound()
    const p = body.parse(req.body)
    const db = await getDb()
    const plot = await db.tx(async (q) => {
      const old = (await q('SELECT code FROM plots WHERE id = $1', [id.data])).rows[0]
      if (!old) throw notFound()
      await q(
        `UPDATE plots SET code = $1, site = $2, location = $3, species = $4, planted_on = $5::date, seedlings = $6, lat = $7, lng = $8,
           boundary = $9::jsonb
         WHERE id = $10`,
        [...params(p), id.data],
      ).catch(taken)
      // adoptions point at the plot by its code, so a new code is carried over to them
      if (old.code !== p.code) await q('UPDATE adoptions SET plot_code = $1 WHERE plot_code = $2', [p.code, old.code])
      return (await q(`${LIST} WHERE p.id = $1`, [id.data])).rows[0]
    })
    res.json({ plot: plotOut(plot) })
  }),
)

router.delete(
  '/admin/plots/:id',
  ...staff,
  handle(async (req, res) => {
    const id = idParam.safeParse(req.params.id)
    if (!id.success) throw notFound()
    const db = await getDb()
    await db.tx(async (q) => {
      const plot = (await q('SELECT code FROM plots WHERE id = $1', [id.data])).rows[0]
      if (!plot) throw notFound()
      const used = (await q(
        `SELECT (SELECT count(*) FROM adoptions WHERE plot_code = $1) + (SELECT count(*) FROM surveys WHERE plot_id = $2) AS n`,
        [plot.code, id.data],
      )).rows[0]
      // a plot with adoptions or surveys is part of someone's record; it cannot just disappear
      if (Number(used.n) > 0) throw conflict('This plot has adoptions or surveys, so it cannot be deleted.', { code: 'plot_in_use' })
      await q('DELETE FROM plots WHERE id = $1', [id.data])
    })
    res.status(204).end()
  }),
)

export default router
