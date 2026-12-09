import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import { ZodError } from 'zod'
import { config } from './config.js'
import { getDb } from './db/index.js'
import { ApiError } from './lib/errors.js'
import { label } from './lib/formErrors.js'
import authRoutes from './routes/auth.js'
import profileRoutes from './routes/profile.js'
import { adminContent, publicContent } from './routes/content.js'
import uploadRoutes, { publicImages } from './routes/uploads.js'
import adminRoutes from './routes/admin.js'
import plotRoutes from './routes/plots.js'
import tripRoutes from './routes/trips.js'
import surveyRoutes from './routes/surveys.js'
import notificationRoutes from './routes/notifications.js'

// the form field an issue belongs to: the last named key in its path, not an array index
const fieldOf = (path) => [...path].reverse().find((k) => typeof k === 'string')

export function createApp() {
  const app = express()

  // in development the Vite proxy sits on loopback; in production Vercel's proxy sits in front
  app.set('trust proxy', config.isProd ? 1 : 'loopback')
  app.disable('x-powered-by')
  app.use(
    helmet({
      contentSecurityPolicy: {
        // helmet's defaults, plus the two satellite tile servers the maps load their images from
        directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https://tiles.maps.eox.at', 'https://server.arcgisonline.com'] },
      },
    }),
  )
  app.use(express.json({ limit: '8mb' }))
  app.use(cookieParser())

  // The client calls /api through its own origin (Vite proxy in dev), so cookies stay first party.
  // This header check stops other sites from posting to the API with the user's cookie.
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next()
    const origin = req.get('origin')
    const devOrigin = !config.isProd && origin?.startsWith('http://localhost:')
    if (origin && origin !== config.clientOrigin && !devOrigin) {
      return next(new ApiError(403, 'Request blocked.', { code: 'bad_origin' }))
    }
    next()
  })

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.isTest ? 10_000 : 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { message: 'Too many requests. Please slow down and try again shortly.', code: 'rate_limited' } },
  })

  // For monitors and the /status page: is the API up, and does the database answer (and how fast)?
  app.get('/api/health', async (req, res) => {
    const started = Date.now()
    let database = 'ok'
    try {
      await (await getDb()).query('SELECT 1')
    } catch {
      database = 'down'
    }
    res
      .status(database === 'ok' ? 200 : 503)
      .set('Cache-Control', 'no-store')
      .json({ ok: database === 'ok', database, databaseMs: Date.now() - started, checkedAt: new Date().toISOString() })
  })
  app.use('/api/auth', authLimiter, authRoutes)
  app.use('/api/me', profileRoutes)
  app.use('/api', plotRoutes)
  app.use('/api', tripRoutes)
  app.use('/api', surveyRoutes)
  app.use('/api', notificationRoutes)
  app.use('/api', publicContent)
  app.use('/api/admin', adminContent)
  app.use('/api/admin', adminRoutes)
  app.use('/api/uploads', uploadRoutes)
  app.get('/uploads/:name', publicImages)

  app.use('/api', (req, res) =>
    res.status(404).json({ error: { message: `The server has no ${req.method} ${req.originalUrl.split('?')[0]}. The page may be out of date; reload it.`, code: 'not_found' } }),
  )

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ZodError) {
      // the first problem in full, and the names of any other fields that need fixing
      const first = err.issues[0]
      const others = [...new Set(err.issues.slice(1).map((i) => label(i.path)))].filter((n) => n !== label(first.path))
      return res.status(400).json({
        error: {
          message: others.length ? `${first.message} Also check: ${others.join(', ')}.` : first.message,
          code: 'invalid_input',
          field: fieldOf(first.path),
          // one message per form field (the first); a bad corner of an outline belongs to "boundary"
          fields: Object.fromEntries(err.issues.toReversed().map((i) => [fieldOf(i.path), i.message])),
        },
      })
    }
    if (err instanceof ApiError) {
      if (err.details?.retryAfter) res.set('Retry-After', String(err.details.retryAfter))
      return res.status(err.status).json({ error: { message: err.message, code: err.code, field: err.field, ...err.details } })
    }
    if (err.status === 404 || err.statusCode === 404) {
      return res.status(404).json({ error: { message: 'That file or page does not exist.', code: 'not_found' } })
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: { message: 'That upload is too large, even after shrinking. Try a different photo or a screenshot.', code: 'too_large' } })
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { message: 'The request could not be read, so nothing was saved. Reload the page and try again.', code: 'bad_json' } })
    }
    // The database did not answer (Neon can take a few seconds to wake up): say so, it is worth a retry.
    if (/timeout|terminated|ECONNREFUSED|ECONNRESET|ENOTFOUND/i.test(`${err.code} ${err.message}`)) {
      console.error(err)
      return res.status(503).json({
        error: { message: 'The database is not answering right now, so nothing was saved. Wait a few seconds and try again.', code: 'db_unavailable' },
      })
    }
    // Anything else: log it with a short code the user can pass on, and keep the details out of the reply.
    const ref = `E-${Date.now().toString(36).slice(-6)}`
    console.error(ref, err)
    res.status(500).json({
      error: { message: `Something went wrong on our side, so nothing was saved. Try again in a minute. If it keeps happening, tell Saltwater Marina the code ${ref}.`, code: 'server_error', ref },
    })
  })

  return app
}
