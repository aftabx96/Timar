import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../lib/api'

/*
  The bell in every dashboard's top bar: unread count, and the newest notifications in a list.
  Opening one marks it read and goes to the dashboard section it is about (its link), when this
  dashboard has that section. Checks again every 30 seconds while the tab is open.
*/

// a link names a section; a company calls its plots "plots" where an adopter has "mangroves"
const ALIAS = { mangroves: ['mangroves', 'plots'], plots: ['plots', 'mangroves'], adopt: ['adopt'], trips: ['trips'] }

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} ${Math.floor(s / 86400) === 1 ? 'day' : 'days'} ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export default function NotificationBell({ nav, onOpen }) {
  const [data, setData] = useState({ unread: 0, notifications: null })
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  const load = useCallback(
    () =>
      api('GET', '/me/notifications')
        .then(setData)
        .catch(() => {}),
    [],
  )
  useEffect(() => {
    load()
    const again = () => document.visibilityState === 'visible' && load()
    const timer = setInterval(again, 30000)
    window.addEventListener('focus', again)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', again)
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const sectionFor = (link) => (ALIAS[link] ?? [link]).find((k) => nav.some((n) => n.key === k))

  const openOne = async (n) => {
    setOpen(false)
    if (!n.read) {
      setData((d) => ({ unread: Math.max(0, d.unread - 1), notifications: d.notifications.map((x) => (x.id === n.id ? { ...x, read: true } : x)) }))
      api('POST', '/me/notifications/read', { ids: [n.id] }).catch(() => {})
    }
    const key = n.link && sectionFor(n.link)
    if (key) onOpen(key)
  }

  const readAll = async () => {
    setData((d) => ({ unread: 0, notifications: (d.notifications ?? []).map((x) => ({ ...x, read: true })) }))
    await api('POST', '/me/notifications/read', {}).catch(() => {})
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => {
          setOpen((v) => !v)
          if (!open) load()
        }}
        aria-expanded={open}
        aria-label={data.unread ? `Notifications, ${data.unread} unread` : 'Notifications'}
        className="relative grid h-9 w-9 place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </svg>
        <AnimatePresence>
          {data.unread ? (
            <motion.span
              key={data.unread}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rust px-1 font-mono text-[0.62rem] text-paper"
            >
              {data.unread > 9 ? '9+' : data.unread}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-x-3 top-16 z-50 origin-top overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_20px_40px_-20px_rgba(19,41,29,.45)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[24rem] sm:origin-top-right"
            role="dialog"
            aria-label="Notifications"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-medium">Notifications</p>
              {data.unread ? (
                <button onClick={readAll} className="link-grow pb-0.5 text-xs font-medium">
                  Mark all read
                </button>
              ) : null}
            </div>
            <div className="max-h-[min(28rem,70vh)] overflow-y-auto">
              {!data.notifications ? (
                <p className="px-4 py-8 text-center text-sm text-muted">Loading...</p>
              ) : data.notifications.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">Nothing yet. Payments, plots, trips and surveys show up here.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.notifications.map((n) => (
                    <li key={n.id}>
                      <button onClick={() => openOne(n)} className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-paper-2 ${n.read ? '' : 'bg-leaf-pale/40'}`}>
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-leaf'}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm ${n.read ? 'text-ink-2' : 'font-medium text-ink'}`}>{n.title}</span>
                          {n.body ? <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{n.body}</span> : null}
                          <span className="mt-1 block font-mono text-[0.65rem] text-muted">{ago(n.createdAt)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
