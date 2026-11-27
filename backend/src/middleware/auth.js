import { getDb } from '../db/index.js'
import { clearSessionCookie, readUserId } from '../lib/session.js'
import { loadUser } from '../lib/users.js'
import { forbidden, handle, unauthorized } from '../lib/errors.js'

// Requires a signed in user (SI-2). Puts the user on req.user.
export const requireAuth = handle(async (req, res, next) => {
  const id = readUserId(req)
  if (!id) throw unauthorized('Sign in to do this. If you were signed in, your session has ended.')

  const db = await getDb()
  const user = await loadUser(db.query, id)
  if (!user) {
    clearSessionCookie(res)
    throw unauthorized('Your session has ended. Please sign in again.', { code: 'session_ended' })
  }

  req.user = user
  next()
})

const ROLE_NAMES = { visitor: 'visitors', company: 'companies', volunteer: 'volunteers', coordinator: 'field coordinators', admin: 'admins' }
const ROLE_ONE = { visitor: 'a visitor', company: 'a company', volunteer: 'a volunteer', coordinator: 'a field coordinator', admin: 'an admin' }
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

// Lets only the given roles through, and tells everyone else who it is for and who they are.
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : next(
          forbidden(`Only ${list(roles.map((r) => ROLE_NAMES[r]))} can do this. You are signed in as ${ROLE_ONE[req.user?.role] ?? 'someone else'}.`, {
            code: 'wrong_role',
          }),
        )

/*
  SI: delay further attempts after five consecutive failures from the same source.
  Kept in memory, which is enough for a single server.
*/
const failures = new Map()

export function loginThrottle(maxFailures, lockSec) {
  const key = (req) => req.ip
  return {
    check(req) {
      const f = failures.get(key(req))
      if (f?.until && f.until > Date.now()) return Math.ceil((f.until - Date.now()) / 1000)
      return 0
    },
    fail(req) {
      const k = key(req)
      const f = failures.get(k) ?? { count: 0, until: 0 }
      f.count += 1
      if (f.count >= maxFailures) {
        f.until = Date.now() + lockSec * 1000
        f.count = 0
      }
      failures.set(k, f)
    },
    reset(req) {
      failures.delete(key(req))
    },
  }
}
