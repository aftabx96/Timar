import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { ApiError, badRequest, handle } from '../lib/errors.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

/*
  Uploaded pictures: staff photos for drives and articles, volunteers' survey photos, and payment
  receipts. The browser sends a data URL; the file is checked by its first bytes (not just the
  claimed type) and saved in the images table, because a free host wipes its disk on every restart.
  Public ones are served at /uploads/<name>; receipts are private and only sent by the routes that
  check who is asking.
*/

// the browser shrinks photos before sending (lib/api.js readImage), so this is only a safety net
const MAX_BYTES = 5 * 1024 * 1024

const signatures = [
  { ext: 'jpg', type: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', type: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', type: 'image/webp', test: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
]
const typeOf = (name) => signatures.find((s) => name.endsWith(`.${s.ext}`))?.type ?? 'application/octet-stream'

const body = z.object({
  data: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Use a JPG, PNG or WebP image.'),
})

// Checks an image data URL and saves it under a random name; returns the name.
// q is db.query (or the q of a transaction). Receipts are saved with hidden: true.
export async function saveImage(q, data, { field = 'data', hidden = false } = {}) {
  const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64')
  if (bytes.length > MAX_BYTES) throw badRequest(`That image is ${(bytes.length / 1024 / 1024).toFixed(1)} MB. Please use one under 5 MB.`, { field })
  const kind = signatures.find((s) => s.test(bytes))
  if (!kind) throw badRequest('That file is not a real JPG, PNG or WebP image. Take a new screenshot and try again.', { field })
  const name = `${randomUUID()}.${kind.ext}`
  await q('INSERT INTO images (name, data, private) VALUES ($1, $2, $3)', [name, bytes, hidden])
  return name
}

// Sends one saved image. Routes for receipts call this after checking the person may see it.
export async function sendImage(res, name, { hidden = false } = {}) {
  const db = await getDb()
  const row = (await db.query('SELECT data FROM images WHERE name = $1 AND private = $2', [name, hidden])).rows[0]
  if (!row) throw new ApiError(404, 'That picture could not be found.', { code: 'not_found' })
  res
    .set('Content-Type', typeOf(name))
    .set('Cache-Control', hidden ? 'private, max-age=3600' : 'public, max-age=604800, immutable')
    .send(Buffer.from(row.data))
}

export const imageData = body.shape.data

// public pictures, at /uploads/<name>
export const publicImages = handle(async (req, res) => sendImage(res, req.params.name))

const router = Router()

router.post(
  '/',
  requireAuth,
  requireRole('admin', 'coordinator'),
  handle(async (req, res) => {
    const { data } = body.parse(req.body)
    const db = await getDb()
    res.status(201).json({ url: `/uploads/${await saveImage(db.query, data)}` })
  }),
)

export default router
