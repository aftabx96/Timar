import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useAuth } from '../lib/auth'
import { plotSite } from '../lib/adoptions'
import { api } from '../lib/api'

/*
  Shown once when Saltwater Marina confirms an adoption's payment or plants it in a plot: a mangrove
  sapling grows out of the mud while the news appears. Planting says which plot, whether it joined the
  adopter's earlier plot or is a new one, and any note from staff. What the person has already seen
  is kept in this browser, so the news also shows the next time they open Timar.
*/

const read = (key) => {
  try {
    const v = localStorage.getItem(key)
    return v ? JSON.parse(v) : null
  } catch {
    return null
  }
}
const write = (key, v) => {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* private window: it just shows again next time */
  }
}

export default function PaymentConfirmed({ adoptions, reload, onSee }) {
  const { user, refreshUser } = useAuth()
  const [news, setNews] = useState(null) // { paid: [...], planted: [...] }
  const paidKey = `timar-paid-seen-${user.id}`
  const plantedKey = `timar-planted-seen-${user.id}`

  useEffect(() => {
    if (!adoptions) return
    const paid = adoptions.filter((a) => a.status === 'paid')
    const planted = paid.filter((a) => a.plot)
    const seenPaid = read(paidKey)
    const seenPlanted = read(plantedKey)
    write(paidKey, paid.map((a) => a.id))
    write(plantedKey, planted.map((a) => a.id))
    // the first visit in this browser has nothing to announce
    const newPaid = seenPaid === null ? [] : paid.filter((a) => !seenPaid.includes(a.id))
    const newPlanted = seenPlanted === null ? [] : planted.filter((a) => !seenPlanted.includes(a.id))
    if (newPaid.length || newPlanted.length) {
      setNews({ paid: newPaid, planted: newPlanted })
      if (newPaid.length) refreshUser() // they may just have become an adopter
    }
  }, [adoptions, paidKey, plantedKey, refreshUser])

  // Back from Stripe's checkout (?checkout=done&adoption=..&session=..): the server asks Stripe
  // whether it was paid and marks the adoption paid, then the list reloads and the news shows.
  const [back, setBack] = useState(null) // { busy } while confirming, or { error } / { cancelled }
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const outcome = q.get('checkout')
    const adoption = q.get('adoption')
    const booking = q.get('booking')
    if (!outcome || (!adoption && !booking)) return
    window.history.replaceState(null, '', window.location.pathname) // a reload does not confirm twice
    if (outcome === 'cancelled') {
      setBack({ cancelled: true })
      return
    }
    setBack({ busy: true })
    if (booking) {
      // trip seats: no sapling, just a note that the seats are confirmed
      api('POST', `/me/bookings/${booking}/checkout/confirm`, { session: q.get('session') ?? '' })
        .then(({ booking: b }) => setBack({ done: `Card payment received. Your ${b.seats === 1 ? 'seat is' : `${b.seats} seats are`} confirmed on ${b.trip.title} (${b.reference}). See you on the boat.` }))
        .catch((e) => setBack({ error: e.message }))
      return
    }
    api('POST', `/me/adoptions/${adoption}/checkout/confirm`, { session: q.get('session') ?? '' })
      .then(() => {
        setBack(null)
        return reload?.()
      })
      .catch((e) => setBack({ error: e.message }))
  }, [reload])

  const close = () => setNews(null)
  const paid = news?.paid ?? []
  const planted = news?.planted ?? []
  const count = paid.reduce((s, a) => s + a.quantity, 0)
  const amount = paid.reduce((s, a) => s + a.amount, 0)
  // planted next to their earlier saplings if an older adoption of theirs is in the same plot
  const joined = (a) => adoptions?.some((x) => x.id !== a.id && x.plot === a.plot && x.createdAt < a.createdAt)
  const refs = [...new Set([...paid, ...planted].map((a) => a.reference))]
  const step = (i) => ({ delay: 1.1 + i * 0.12 })

  return createPortal(
    <AnimatePresence>
      {back ? (
        <motion.div
          key="back"
          role="status"
          className={`fixed inset-x-4 bottom-24 z-[999] mx-auto max-w-md rounded-2xl px-5 py-4 text-sm shadow-[0_20px_40px_-20px_rgba(19,41,29,.5)] lg:bottom-6 ${back.error ? 'bg-rust-pale text-rust' : 'bg-ink text-paper'}`}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
        >
          <p>
            {back.busy
              ? 'Checking your card payment with Stripe...'
              : back.cancelled
                ? 'Card payment cancelled. Nothing was charged, and it still waits for payment.'
                : back.done ?? back.error}
          </p>
          {back.busy ? null : (
            <button onClick={() => setBack(null)} className="mt-2 font-medium underline underline-offset-4">
              Close
            </button>
          )}
        </motion.div>
      ) : null}
      {news ? (
        <motion.div
          className="fixed inset-0 z-[1000] flex overflow-y-auto bg-ink/55 p-4 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(e) => e.target === e.currentTarget && close()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="paid-title"
            className="m-auto w-full max-w-md overflow-hidden rounded-[26px] bg-paper text-center shadow-[0_30px_70px_-30px_rgba(19,41,29,.7)]"
            initial={{ y: 30, scale: 0.94 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          >
            <div className="bg-paper-2 pt-6">
              <Sapling />
            </div>
            <div className="p-6 sm:p-7">
              <motion.p className="font-mono text-xs text-leaf" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={step(0)}>
                {refs.join(', ')}
              </motion.p>
              <motion.h2 id="paid-title" className="mt-2 font-display text-3xl leading-tight" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={step(1)}>
                {paid.length ? 'Payment confirmed' : 'Your mangroves are planted'}
              </motion.h2>
              {paid.length ? (
                <motion.p className="mt-3 text-ink-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={step(2)}>
                  Saltwater Marina received Rs. {amount.toLocaleString()}. Your {count.toLocaleString()} {count === 1 ? 'mangrove is' : 'mangroves are'} adopted.
                  {planted.length ? '' : ' We will tell you which plot they are planted in.'}
                </motion.p>
              ) : null}
              {planted.length ? (
                <motion.ul className="mt-4 space-y-2 text-left" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={step(3)}>
                  {planted.map((a) => (
                    <li key={a.id} className="rounded-2xl bg-paper-2 px-4 py-3">
                      <p className="text-sm">
                        <span className="font-medium">
                          {a.quantity.toLocaleString()} {a.quantity === 1 ? 'mangrove' : 'mangroves'}
                        </span>{' '}
                        planted in <span className="font-mono">{a.plot}</span>
                        {plotSite(a.plot) ? `, ${plotSite(a.plot)}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{joined(a) ? 'Added to your plot, next to your earlier mangroves.' : 'A new plot, yours alone.'}</p>
                      {a.plotNote ? <p className="mt-1 text-xs text-ink-2">Saltwater Marina: {a.plotNote}</p> : null}
                    </li>
                  ))}
                </motion.ul>
              ) : null}
              <motion.div className="mt-6 flex flex-wrap justify-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={step(4)}>
                {onSee ? (
                  <button
                    onClick={() => {
                      close()
                      onSee()
                    }}
                    className="h-11 rounded-full bg-ink px-5 text-sm font-medium text-paper transition-colors hover:bg-leaf"
                  >
                    See my mangroves
                  </button>
                ) : null}
                <button onClick={close} className="h-11 rounded-full px-5 text-sm font-medium ring-1 ring-inset ring-line hover:ring-ink/50">
                  Close
                </button>
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

// A propagule pushed into the mud: the stem grows, roots spread, then the leaves open pair by pair.
function Sapling() {
  const still = useReducedMotion()
  const t = (delay, duration = 0.5) => (still ? { duration: 0 } : { delay, duration, ease: [0.22, 1, 0.36, 1] })
  const leaves = [
    ['M80 96 c -10 -7 -24 -7 -31 0 c 9 6 22 6 31 0 z', 0.75],
    ['M80 96 c 10 -7 24 -7 31 0 c -9 6 -22 6 -31 0 z', 0.82],
    ['M81 72 c -10 -8 -24 -8 -30 0 c 9 6 21 6 30 0 z', 0.95],
    ['M81 72 c 10 -8 24 -8 30 0 c -9 6 -21 6 -30 0 z', 1.02],
    ['M82 52 c -2 -11 2 -20 9 -22 c 1 9 -2 17 -9 22 z', 1.15],
  ]
  return (
    <svg viewBox="0 0 160 140" className="mx-auto h-28 w-32 sm:h-36 sm:w-40" aria-hidden="true">
      {/* water and mud */}
      <motion.path
        d="M0 116 Q 20 110 40 116 T 80 116 T 120 116 T 160 116"
        stroke="var(--color-tide)"
        strokeWidth="2"
        fill="none"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={t(0, 0.6)}
      />
      <rect x="0" y="118" width="160" height="22" fill="var(--color-paper-3)" />
      {/* roots */}
      {['M78 120 q -10 6 -20 8', 'M79 120 q 2 8 -2 14', 'M80 120 q 10 6 20 8'].map((d, i) => (
        <motion.path key={d} d={d} stroke="var(--color-ink-2)" strokeWidth="1.6" fill="none" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(0.3 + i * 0.05, 0.4)} />
      ))}
      {/* stem */}
      <motion.path
        d="M78 120 C 79 100, 82 70, 82 50"
        stroke="var(--color-ink)"
        strokeWidth="3.4"
        fill="none"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={t(0.35, 0.6)}
      />
      {leaves.map(([d, delay], i) => (
        <motion.path
          key={d}
          d={d}
          fill={i % 2 ? 'var(--color-leaf-2)' : 'var(--color-leaf)'}
          style={{ transformOrigin: i === 4 ? '0% 100%' : i % 2 ? '0% 50%' : '100% 50%', transformBox: 'fill-box' }}
          initial={{ scale: still ? 1 : 0 }}
          animate={{ scale: 1 }}
          transition={still ? { duration: 0 } : { delay, type: 'spring', stiffness: 260, damping: 14 }}
        />
      ))}
      {/* a ring that spreads across the water once the sapling stands */}
      {!still ? (
        <motion.ellipse
          cx="80"
          cy="117"
          rx="10"
          ry="2.5"
          fill="none"
          stroke="var(--color-tide)"
          strokeWidth="1.4"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: [0.4, 5], opacity: [0, 0.8, 0] }}
          transition={{ delay: 1.2, duration: 1.4, ease: 'easeOut' }}
          style={{ transformOrigin: '80px 117px' }}
        />
      ) : null}
    </svg>
  )
}
