import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { handle } from '../lib/errors.js'
import { requireAuth } from '../middleware/auth.js'

/*
  The signed in person's notifications, for the bell: the newest 30 and how many are unread.
  Opening one, or "Mark all read", marks them read.
*/

const router = Router()

router.get(
  '/me/notifications',
  requireAuth,
  handle(async (req, res) => {
    const db = await getDb()
    const { rows } = await db.query(
      'SELECT id, title, body, link, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 30',
      [req.user.id],
    )
    const unread = (await db.query('SELECT count(*) AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [req.user.id])).rows[0].n
    res.json({
      unread: Number(unread),
      notifications: rows.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: Boolean(n.read_at), createdAt: n.created_at })),
    })
  }),
)

// ids: the ones opened; leave it out to mark all read
router.post(
  '/me/notifications/read',
  requireAuth,
  handle(async (req, res) => {
    const { ids } = z.object({ ids: z.array(z.number().int().positive()).max(100).optional() }).parse(req.body ?? {})
    const db = await getDb()
    if (ids?.length) {
      await db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL AND id = ANY($2::int[])', [req.user.id, ids])
    } else {
      await db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [req.user.id])
    }
    res.status(204).end()
  }),
)

export default router
