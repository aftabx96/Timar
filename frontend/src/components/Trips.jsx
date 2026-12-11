import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from './DashboardShell'
import { Button, Pill, Spinner } from './ui'
import { useFinish } from '../lib/useFinish'
import { useConfirm } from './ConfirmDialog'
import PayChoice from './PayChoice'
import { Proof } from './Adopt'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { PAY_TO } from '../lib/payment'
import { KIND, tripDay, upcoming, useBookings, useTrips } from '../lib/trips'

/*
  The Trips tab: upcoming plantation drives and Mangrove Safaris with the seats left, booking
  seats, and the person's own bookings with how to pay and how to cancel. Volunteers join drives
  as crew, free. Paying works like adoptions: by card through Stripe (test mode) or by transfer
  with the booking's reference, which Saltwater Marina marks paid.
*/

const rs = (n) => `Rs. ${n.toLocaleString()}`
const seatsWord = (n) => `${n} ${n === 1 ? 'seat' : 'seats'}`
const STATUS = { paid: ['leaf', 'Confirmed'], pending: ['muted', 'Waiting for payment'], cancelled: ['rust', 'Cancelled'] }

export function TripsPage() {
  const { user } = useAuth()
  const crew = user.role === 'volunteer'
  const trips = useTrips()
  const mine = useBookings()
  const [notice, setNotice] = useState('')
  const reload = () => Promise.all([trips.reload(), mine.reload()])

  const next = upcoming(mine.bookings)
  const bookedTrip = (id) => next.find((b) => b.trip.id === id)
  const past = (mine.bookings ?? []).filter((b) => !next.includes(b))

  return (
    <div className="space-y-10">
      {notice ? (
        <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="status" className="rounded-2xl bg-leaf-pale px-4 py-3 text-sm">
          {notice}
        </motion.p>
      ) : null}

      {next.length ? (
        <section>
          <h2 className="font-medium">Your bookings</h2>
          <ul className="mt-4 grid gap-4 xl:grid-cols-2">
            <AnimatePresence initial={false}>
              {next.map((b) => (
                <motion.li key={b.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }}>
                  <BookingTicket b={b} cards={mine.cards} onChanged={reload} onNotice={setNotice} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className="font-medium">Upcoming trips</h2>
        <p className="mt-0.5 text-sm text-muted">
          {crew ? 'Join a plantation drive as crew. Volunteers go free; Saltwater Marina gives you the day plan on the jetty.' : 'Book seats on a plantation drive or a Mangrove Safari. Prices are per person.'}
        </p>
        {trips.error ? <p className="mt-3 text-sm text-rust">{trips.error}</p> : null}
        {!trips.list ? (
          <div className="flex justify-center py-12 text-ink-3">
            <Spinner className="h-6 w-6" />
          </div>
        ) : trips.list.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No trips planned right now. New drives are added here as soon as Saltwater Marina sets the date.</p>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {trips.list
              .filter((t) => !crew || t.kind === 'drive')
              .map((t, i) => (
                <TripCard key={t.id} t={t} i={i} crew={crew} booked={bookedTrip(t.id)} onBooked={async (b) => {
                  await reload()
                  setNotice(
                    b.status === 'paid'
                      ? `You are on the crew for ${b.trip.title}, ${tripDay(b.trip.date, true)}. Reference ${b.reference}.`
                      : `${seatsWord(b.seats)} held on ${b.trip.title} as ${b.reference}. Pay below to confirm them.`,
                  )
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }} />
              ))}
          </ul>
        )}
      </section>

      {past.length ? (
        <section>
          <h2 className="font-medium">Past and cancelled</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {past.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="font-medium">{b.trip.title}</span> <span className="text-muted">· {tripDay(b.trip.date)} · {seatsWord(b.seats)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted">{b.reference}</span>
                  {b.trip.status === 'cancelled' ? (
                    <Pill tone="rust">Trip cancelled</Pill>
                  ) : b.status === 'cancelled' ? (
                    <Pill tone="rust">Cancelled</Pill>
                  ) : b.attended ? (
                    <Pill tone="leaf">Attended</Pill>
                  ) : (
                    <Pill tone="muted">{b.status === 'paid' ? 'Trip done' : 'Not paid'}</Pill>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

// One trip: when, where from, price, a bar of the seats, and booking.
function TripCard({ t, i, crew, booked, onBooked }) {
  const [seats, setSeats] = useState(1)
  const [status, run] = useFinish()
  const [error, setError] = useState('')
  const [dialog, confirm] = useConfirm()
  const full = t.left <= 0
  const closed = t.status !== 'open'
  const most = Math.min(t.left, 20)
  const pct = Math.min(100, Math.round((t.booked / t.seats) * 100))

  const book = async () => {
    const amount = crew ? 0 : seats * t.price
    const ok = await confirm({
      title: crew ? `Join ${t.title} as crew?` : `Book ${seatsWord(seats)}?`,
      body: crew
        ? 'Volunteers go free. Your place is confirmed straight away, and you can cancel until the day before.'
        : 'Your seats are held and you pay next, by card or by transfer. You can cancel until the day before the trip.',
      details: [
        ['Trip', t.title],
        ['Date', `${tripDay(t.date, true)}, boat at ${t.leavesAt}`],
        ['From', t.from],
        ...(crew ? [] : [['Seats', `${seats} × ${rs(t.price)}`], ['To pay', rs(amount)]]),
      ],
      yes: crew ? 'Join as crew' : 'Book seats',
      no: 'Not now',
    })
    if (!ok) return
    setError('')
    try {
      const { booking } = await run(() => api('POST', '/me/bookings', { tripId: t.id, seats: crew ? 1 : seats }))
      await onBooked(booking)
      setSeats(1)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.05 }}
      className="flex flex-col rounded-[22px] border border-line bg-paper p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-xs text-muted">{KIND[t.kind] ?? t.kind}</p>
        <p className="font-mono text-xs">{tripDay(t.date)}</p>
      </div>
      <h3 className="mt-2 font-display text-2xl leading-tight">{t.title}</h3>
      <p className="mt-1 text-sm text-ink-2">
        Boat at {t.leavesAt} from {t.from}
      </p>
      {t.summary ? <p className="mt-3 text-sm text-ink-2">{t.summary}</p> : null}

      <div className="mt-auto pt-5">
        <div className="flex items-baseline justify-between text-sm">
          <span className={full ? 'text-rust' : 'text-ink-2'}>{full ? 'Full' : `${seatsWord(t.left)} left of ${t.seats}`}</span>
          <span className="font-medium">{crew ? 'Free for crew' : `${rs(t.price)} a seat`}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-3" aria-hidden="true">
          <motion.div className={`h-full rounded-full ${full ? 'bg-rust' : 'bg-leaf'}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, delay: 0.2 + i * 0.05 }} />
        </div>

        {booked ? (
          <p className="mt-4 rounded-xl bg-leaf-pale px-3 py-2 text-sm">
            You booked {seatsWord(booked.seats)}: <span className="font-mono">{booked.reference}</span>
          </p>
        ) : closed || full ? (
          <p className="mt-4 text-sm text-muted">{full ? 'No seats left on this trip.' : 'Booking is closed for this trip.'}</p>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {crew ? null : (
              <div className="flex items-center rounded-full bg-paper-2 p-1">
                <button onClick={() => setSeats((n) => Math.max(1, n - 1))} className="h-8 w-8 rounded-full bg-paper" aria-label="One seat fewer">
                  −
                </button>
                <span className="w-16 text-center text-sm tabular-nums">{seatsWord(seats)}</span>
                <button onClick={() => setSeats((n) => Math.min(most, n + 1))} disabled={seats >= most} className="h-8 w-8 rounded-full bg-paper disabled:opacity-40" aria-label="One seat more">
                  +
                </button>
              </div>
            )}
            <Button size="sm" status={status} doneLabel={crew ? 'Joined' : 'Booked'} onClick={book} className="ml-auto">
              {crew ? 'Join as crew' : `Book · ${rs(seats * t.price)}`}
            </Button>
          </div>
        )}
        {error ? <p className="mt-2 text-sm text-rust">{error}</p> : null}
      </div>
      {dialog}
    </motion.li>
  )
}

// A booking for a trip still to come: a ticket with the details, how to pay, and cancelling.
function BookingTicket({ b, cards, onChanged, onNotice }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // card unless cards are off, or they already sent proof of a transfer
  const [method, setMethod] = useState(cards && !b.proof?.sentAt ? 'card' : 'transfer')
  const byCard = cards && method === 'card'
  const [dialog, confirm] = useConfirm()
  const pending = b.status === 'pending'

  const payByCard = async () => {
    const ok = await confirm({
      title: `Pay ${rs(b.amount)} by card?`,
      body: "You go to Stripe's secure checkout page and come back here when it is done.",
      details: [
        ['Booking', b.reference],
        ['Trip', `${b.trip.title}, ${tripDay(b.trip.date)}`],
        ['Seats', String(b.seats)],
      ],
      yes: 'Go to Stripe',
      no: 'Not now',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      window.location.assign((await api('POST', `/me/bookings/${b.id}/checkout`)).url)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  const cancel = async () => {
    const ok = await confirm({
      title: `Cancel ${b.reference}?`,
      body:
        b.status === 'paid' && b.amount > 0
          ? `Your ${seatsWord(b.seats)} go back on sale, and Saltwater Marina refunds ${rs(b.amount)} within a week.`
          : `Your ${seatsWord(b.seats)} go back on sale for others.`,
      details: [
        ['Trip', `${b.trip.title}, ${tripDay(b.trip.date)}`],
        ['Seats', String(b.seats)],
      ],
      yes: 'Cancel booking',
      no: 'Keep it',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      const { message } = await api('DELETE', `/me/bookings/${b.id}`)
      onNotice(message)
      await onChanged()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <article className="overflow-hidden rounded-[22px] bg-ink text-paper">
      <div className="p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="font-mono text-xs text-paper/70">{KIND[b.trip.kind] ?? b.trip.kind}</p>
          <Pill tone={b.status === 'pending' && b.proof?.sentAt ? 'tide' : STATUS[b.status][0]}>
            {b.amount === 0 && b.status === 'paid' ? 'Crew, confirmed' : b.status === 'pending' && b.proof?.sentAt ? 'Proof being checked' : STATUS[b.status][1]}
          </Pill>
        </div>
        <p className="mt-2 font-display text-2xl leading-tight">{b.trip.title}</p>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          {[
            ['Date', tripDay(b.trip.date)],
            ['Boat leaves', b.trip.leavesAt],
            ['From', b.trip.from],
            ['Seats', String(b.seats)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-paper/65">{k}</dt>
              <dd className="mt-0.5 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="relative flex items-center" aria-hidden="true">
        <span className="absolute -left-3 h-6 w-6 rounded-full bg-paper" />
        <span className="mx-6 flex-1 border-t-2 border-dashed border-paper/25" />
        <span className="absolute -right-3 h-6 w-6 rounded-full bg-paper" />
      </div>
      <div className="p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-paper/65">Booking</p>
            <p className="font-mono text-lg tracking-wider">{b.reference}</p>
          </div>
          {b.amount > 0 ? <p className="font-display text-2xl">{rs(b.amount)}</p> : null}
        </div>

        {pending ? (
          <div className="space-y-3">
            {cards ? <PayChoice value={method} onChange={setMethod} dark name={`trip-pay-${b.id}`} /> : null}
            {byCard ? (
              <Button variant="light" loading={busy} onClick={payByCard} arrow className="mt-2 w-full">
                Pay {rs(b.amount)} by card
              </Button>
            ) : (
              <div className="mt-2 rounded-2xl bg-paper/10 p-4 text-sm">
                <p>
                  Send {rs(b.amount)} with <span className="font-mono">{b.reference}</span> in the note, then send your proof below. Saltwater Marina confirms your seats once
                  it arrives.
                </p>
                {PAY_TO.map((p) => (
                  <dl key={p.way} className="mt-3">
                    <p className="font-medium">{p.way}</p>
                    {p.rows.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 text-paper/80">
                        <dt>{k}</dt>
                        <dd className="text-right font-mono text-[0.8rem]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                ))}
                <div className="text-ink">
                  <Proof a={b} kind="bookings" onSent={onChanged} />
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-paper/80">Be at the jetty 15 minutes before the boat leaves and show {b.reference}. Bring water, a hat and shoes that can get muddy.</p>
        )}

        <button onClick={cancel} disabled={busy} className="mt-5 text-sm text-paper/70 underline underline-offset-4 hover:text-paper disabled:opacity-50">
          Cancel booking
        </button>
        {error ? <p className="mt-2 rounded-xl bg-rust-pale px-3 py-2 text-sm text-rust">{error}</p> : null}
      </div>
      {dialog}
    </article>
  )
}

// Overview panel: the next few trips with a seat bar; "Book" opens the Trips tab.
export function UpcomingTrips({ title = 'Upcoming trips', meta, limit = 3, onOpen, className = '' }) {
  const { list, error } = useTrips()
  const trips = (list ?? []).slice(0, limit)
  return (
    <Panel className={className} title={title} meta={meta} action={onOpen ? <button onClick={onOpen} className="link-grow shrink-0 pb-0.5 text-sm font-medium">All trips</button> : null}>
      {!list ? (
        <div className="flex justify-center py-6 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : trips.length === 0 ? (
        <p className="text-sm text-muted">No trips planned right now.</p>
      ) : (
        <ul className="space-y-5">
          {trips.map((t, i) => {
            const full = t.left <= 0
            return (
              <li key={t.id}>
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{t.title}</span>
                    <span className="font-mono text-xs text-muted">
                      {tripDay(t.date)}, boat {t.leavesAt} / {t.price ? `Rs. ${t.price.toLocaleString()} a person` : 'free'}
                    </span>
                  </span>
                  {onOpen && !full ? (
                    <button onClick={onOpen} className="h-8 shrink-0 rounded-full bg-ink px-3.5 text-xs text-paper transition-colors hover:bg-leaf">
                      Book
                    </button>
                  ) : (
                    <span className={`shrink-0 tabular-nums ${full ? 'text-rust' : 'text-ink-2'}`}>
                      {t.booked}/{t.seats}
                      {full ? ' full' : ''}
                    </span>
                  )}
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-3">
                  <motion.div className={`h-full rounded-full ${full ? 'bg-rust' : 'bg-ink-2'}`} initial={{ width: 0 }} animate={{ width: `${Math.round((t.booked / t.seats) * 100)}%` }} transition={{ duration: 0.7, delay: i * 0.08 }} />
                </div>
                {!full ? <p className="mt-1 text-xs text-muted">{seatsWord(t.left)} left</p> : null}
              </li>
            )
          })}
        </ul>
      )}
      {error ? <p className="mt-2 text-sm text-rust">{error}</p> : null}
    </Panel>
  )
}

// Overview card: the person's next booked trip as a ticket, or a nudge to book one.
export function NextTrip({ onOpen, className = '' }) {
  const { bookings } = useBookings()
  const b = upcoming(bookings)[0]
  if (!bookings) return null
  if (!b) {
    return (
      <Panel className={className} title="Your next trip" meta="Plantation drives and Mangrove Safaris from Rehri Goth.">
        <p className="text-sm text-ink-2">You have no trip booked.</p>
        {onOpen ? (
          <Button size="sm" className="mt-4" arrow onClick={onOpen}>
            See trips
          </Button>
        ) : null}
      </Panel>
    )
  }
  return (
    <button onClick={onOpen} className={`block overflow-hidden rounded-[22px] bg-paper-2 p-6 text-left transition-colors hover:bg-paper-3 ${className}`}>
      <p className="text-sm text-muted">Your next trip</p>
      <p className="mt-3 font-display text-2xl leading-tight">{b.trip.title}</p>
      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
        {[
          ['Date', tripDay(b.trip.date)],
          ['Boat leaves', b.trip.leavesAt],
          ['From', b.trip.from],
          ['Seats', `${b.seats} ${b.status === 'paid' ? 'confirmed' : 'held'}`],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="mt-0.5 font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 font-mono text-sm tracking-wider">{b.reference}</p>
      {b.status === 'pending' ? <p className="mt-1 text-xs text-muted">Waiting for payment</p> : null}
    </button>
  )
}
