import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from '../DashboardShell'
import { Button, Field, Pill, Spinner } from '../ui'
import { useConfirm } from '../ConfirmDialog'
import { api } from '../../lib/api'
import { KIND } from '../../lib/trips'

/*
  Admin: trips. Add and edit plantation drives and Mangrove Safaris (date, boat time, seats,
  price), open a trip to see who booked with their phone numbers, mark transfers paid, and tick
  who came on the day. A trip with bookings is cancelled rather than deleted, and everyone who
  booked it is emailed.
*/

const STATUS = { open: ['leaf', 'Open'], closed: ['muted', 'Booking closed'], cancelled: ['rust', 'Cancelled'] }
const BOOKING = { paid: ['leaf', 'Confirmed'], pending: ['muted', 'Waiting for payment'], cancelled: ['rust', 'Cancelled'] }
const rs = (n) => `Rs. ${n.toLocaleString()}`
const today = () => new Date().toISOString().slice(0, 10)
const sum = (list, key) => list.reduce((n, t) => n + (t[key] ?? 0), 0)
const empty = { title: '', kind: 'drive', date: '', leavesAt: '07:00', from: 'Rehri Goth jetty', seats: '40', price: '2000', hours: '4', summary: '', status: 'open' }

export default function TripsManager() {
  const [trips, setTrips] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // null, 'new' or a trip
  const [openId, setOpenId] = useState(null)
  const [show, setShow] = useState('upcoming')

  const load = useCallback(async () => {
    try {
      setTrips((await api('GET', '/admin/trips')).trips)
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const shown = (trips ?? [])
    .filter((t) => (show === 'upcoming' ? t.date >= today() : t.date < today()))
    .sort((a, b) => (show === 'upcoming' ? (a.date < b.date ? -1 : 1) : a.date < b.date ? 1 : -1))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-full bg-paper-2 p-1" role="tablist" aria-label="Show trips">
          {[
            ['upcoming', 'Upcoming'],
            ['past', 'Past'],
          ].map(([k, label]) => (
            <button key={k} role="tab" aria-selected={show === k} onClick={() => setShow(k)} className={`rounded-full px-4 py-2 text-sm font-medium ${show === k ? 'bg-ink text-paper' : 'text-ink-2'}`}>
              {label}
            </button>
          ))}
        </div>
        {editing ? null : (
          <Button size="sm" onClick={() => setEditing('new')}>
            Add a trip
          </Button>
        )}
      </div>
      {error ? <p className="text-sm text-rust">{error}</p> : null}

      <AnimatePresence initial={false}>
        {editing ? (
          <motion.div key="form" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <TripForm
              trip={editing === 'new' ? null : editing}
              onDone={() => {
                setEditing(null)
                load()
              }}
              onCancel={() => setEditing(null)}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {trips && shown.length ? (
        <dl className="grid grid-cols-2 gap-px overflow-hidden border-y border-line bg-line sm:grid-cols-4">
          {[
            [show === 'upcoming' ? 'Upcoming trips' : 'Past trips', String(shown.length)],
            ['Seats booked', `${sum(shown, 'booked')} of ${sum(shown, 'seats')}`],
            ['Received', rs(sum(shown, 'collected'))],
            ['Still to come', `${rs(sum(shown, 'due'))}${sum(shown, 'proofs') ? ` · ${sum(shown, 'proofs')} proof to check` : ''}`],
          ].map(([k, v]) => (
            <div key={k} className="bg-paper py-4 pl-5 pr-4 first:pl-0 max-sm:odd:pl-0">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="mt-1 font-display text-2xl leading-tight">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {!trips ? (
        <div className="flex justify-center py-16 text-ink-3">
          <Spinner className="h-6 w-6" />
        </div>
      ) : shown.length === 0 ? (
        <p className="py-14 text-center text-sm text-muted">{show === 'upcoming' ? 'No upcoming trips. Add the next drive or safari.' : 'No past trips yet.'}</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((t) => {
            const on = t.id === openId
            const full = t.left <= 0
            const d = new Date(`${t.date}T00:00:00`)
            return (
              <li key={t.id} className={`overflow-hidden rounded-[20px] border bg-paper transition-colors ${on ? 'border-ink' : 'border-line'}`}>
                <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-[4.5rem_1fr_11rem_11rem_auto] md:items-center">
                  {/* the date as a small calendar leaf */}
                  <div className="flex items-center gap-3 md:block md:text-center">
                    <div className="w-16 overflow-hidden rounded-xl border border-line text-center">
                      <p className="bg-ink py-0.5 font-mono text-[0.65rem] uppercase text-paper">{d.toLocaleDateString('en-GB', { month: 'short' })}</p>
                      <p className="font-display text-2xl leading-tight">{d.getDate()}</p>
                      <p className="pb-1 font-mono text-[0.65rem] text-muted">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</p>
                    </div>
                    <p className="text-xs text-muted md:mt-1">boat {t.leavesAt}</p>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{t.title}</p>
                      <Pill tone={STATUS[t.status][0]}>{STATUS[t.status][1]}</Pill>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {KIND[t.kind]} · from {t.from} · {t.price ? `${rs(t.price)} a seat` : 'free'}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm tabular-nums">
                      <span className="font-medium">{t.booked}</span>
                      <span className="text-muted"> of {t.seats} seats</span>
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-3">
                      <div className={`h-full rounded-full ${full ? 'bg-rust' : 'bg-leaf'}`} style={{ width: `${Math.min(100, (t.booked / t.seats) * 100)}%` }} />
                    </div>
                    <p className={`mt-1 text-xs ${full ? 'text-rust' : 'text-muted'}`}>{full ? 'Full' : `${t.left} left`}</p>
                  </div>

                  <div className="text-sm">
                    <p className="tabular-nums">
                      <span className="font-medium">{rs(t.collected ?? 0)}</span> <span className="text-muted">received</span>
                    </p>
                    {/* money from booked seats that is not in yet, so booked seats never look like Rs. 0 */}
                    {t.due ? (
                      <p className="tabular-nums text-xs">
                        <span className="font-medium">{rs(t.due)}</span>{' '}
                        <span className="text-muted">
                          to come from {t.waiting} unpaid {t.waiting === 1 ? 'booking' : 'bookings'}
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-muted">{t.waiting === undefined ? '' : !t.bookings ? 'no bookings' : t.collected ? 'all paid' : 'free seats only'}</p>
                    )}
                    {t.proofs ? <p className="mt-1 inline-block rounded-full bg-tide-pale px-2 py-0.5 text-xs font-medium">{t.proofs} proof to check</p> : null}
                  </div>

                  <div className="flex items-center gap-2 md:justify-end">
                    <Button size="sm" variant={on ? 'primary' : 'outline'} onClick={() => setOpenId(on ? null : t.id)} aria-expanded={on}>
                      {on ? 'Hide bookings' : `Bookings (${t.bookings})`}
                    </Button>
                    <button onClick={() => setEditing(t)} className="link-grow pb-0.5 text-sm font-medium">
                      Edit
                    </button>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {on ? (
                    <motion.div key="bookings" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <TripBookings trip={t} onChanged={load} />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function TripForm({ trip, onDone, onCancel }) {
  const [data, setData] = useState(trip ? { ...trip, seats: String(trip.seats), price: String(trip.price), hours: String(trip.hours ?? 4) } : empty)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, confirm] = useConfirm()
  const set = (k) => (e) => setData((d) => ({ ...d, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    const cancelling = trip && data.status === 'cancelled' && trip.status !== 'cancelled'
    if (cancelling) {
      const ok = await confirm({
        title: `Cancel ${trip.title}?`,
        body: `${trip.bookings} ${trip.bookings === 1 ? 'booking' : 'bookings'} (${trip.booked} seats) are affected. Everyone who booked gets an email, and paid seats need refunding.`,
        yes: 'Cancel the trip',
        no: 'Go back',
        tone: 'danger',
      })
      if (!ok) return
    }
    setBusy(true)
    setErrors({})
    setMessage('')
    try {
      if (trip) await api('PUT', `/admin/trips/${trip.id}`, data)
      else await api('POST', '/admin/trips', data)
      onDone()
    } catch (err) {
      setErrors(err.fields ?? (err.field ? { [err.field]: err.message } : {}))
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const ok = await confirm({ title: `Delete ${trip.title}?`, body: 'Only for a trip added by mistake. It is removed for good.', yes: 'Delete trip', no: 'Keep it', tone: 'danger' })
    if (!ok) return
    setBusy(true)
    try {
      await api('DELETE', `/admin/trips/${trip.id}`)
      onDone()
    } catch (err) {
      setMessage(err.message)
      setBusy(false)
    }
  }

  const select = 'h-12 w-full rounded-xl border border-line bg-white/70 px-3 text-[0.95rem] outline-none focus:border-ink'

  return (
    <Panel title={trip ? `Edit ${trip.title}` : 'Add a trip'} meta={trip ? `${trip.booked} of ${trip.seats} seats booked.` : 'People can book it as soon as it is saved.'}>
      <form onSubmit={save} className="grid gap-x-5 sm:grid-cols-2 lg:grid-cols-4" noValidate>
        <Field label="Trip name" value={data.title} onChange={set('title')} placeholder="Plantation drive, Kaderu Island" error={errors.title} touched className="sm:col-span-2" />
        <div className="pb-[1.375rem]">
          <label className="mb-1.5 block text-sm font-medium">Kind</label>
          <select value={data.kind} onChange={set('kind')} className={select}>
            {Object.entries(KIND).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <Field label="Date" type="date" value={data.date} onChange={set('date')} error={errors.date} touched />
        <Field label="Boat leaves at" type="time" value={data.leavesAt} onChange={set('leavesAt')} error={errors.leavesAt} touched />
        <Field label="Leaves from" value={data.from} onChange={set('from')} error={errors.from} touched />
        <Field label="Seats" type="number" min="1" value={data.seats} onChange={set('seats')} error={errors.seats} touched hint={trip ? `At least ${trip.booked}, already booked` : null} />
        <Field label="Price a seat (Rs.)" type="number" min="0" value={data.price} onChange={set('price')} error={errors.price} touched hint="0 makes it free" />
        <Field label="How long it takes (hours)" type="number" min="0.5" step="0.5" value={data.hours} onChange={set('hours')} error={errors.hours} touched hint="Counted as volunteer hours for crew who came" />
        <div className="pb-[1.375rem] sm:col-span-2 lg:col-span-3">
          <label htmlFor="trip-summary" className="mb-1.5 block text-sm font-medium">
            What to expect (optional)
          </label>
          <textarea
            id="trip-summary"
            rows={2}
            maxLength={600}
            value={data.summary}
            onChange={set('summary')}
            placeholder="Two hours planting at low tide, lunch on the boat. Bring shoes that can get muddy."
            className="w-full resize-none rounded-xl border border-line bg-white/70 px-4 py-3 text-[0.95rem] outline-none focus:border-ink"
          />
        </div>
        {trip ? (
          <div className="pb-[1.375rem]">
            <label className="mb-1.5 block text-sm font-medium">Status</label>
            <select value={data.status} onChange={set('status')} className={select}>
              <option value="open">Open for booking</option>
              <option value="closed">Booking closed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
          <Button type="submit" loading={busy}>
            {trip ? 'Save changes' : 'Add trip'}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          {trip && trip.bookings === 0 ? (
            <button type="button" onClick={remove} disabled={busy} className="ml-auto text-sm text-rust hover:underline">
              Delete trip
            </button>
          ) : null}
          {message ? <p className="w-full text-sm text-rust">{message}</p> : null}
        </div>
      </form>
      {dialog}
    </Panel>
  )
}

// Everyone booked on one trip, grouped by what needs doing: proof to check, not paid yet,
// confirmed (with attendance from the trip day), and cancelled at the end.
const GROUPS = [
  ['proof', 'Proof to check', 'They sent a transaction ID and receipt. Check the account, then mark it paid.', (b) => b.status === 'pending' && b.proof?.sentAt],
  ['waiting', 'Not paid yet', 'Seats are held. Mark paid when the transfer arrives.', (b) => b.status === 'pending' && !b.proof?.sentAt],
  ['paid', 'Confirmed', null, (b) => b.status === 'paid'],
  ['cancelled', 'Cancelled', null, (b) => b.status === 'cancelled'],
]

function TripBookings({ trip, onChanged }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [dialog, confirm] = useConfirm()
  const started = trip.date <= today()

  const load = useCallback(async () => {
    try {
      setList((await api('GET', `/admin/trips/${trip.id}/bookings`)).bookings)
    } catch (e) {
      setError(e.message)
    }
  }, [trip.id])
  useEffect(() => {
    load()
  }, [load])

  const act = async (fn) => {
    setError('')
    try {
      await fn()
      await load()
      onChanged()
    } catch (e) {
      setError(e.message)
    }
  }

  const markPaid = async (b) => {
    const ok = await confirm({
      title: `Mark ${b.reference} as paid?`,
      body: `Only if ${rs(b.amount)} with reference ${b.reference} has reached Saltwater Marina's account. ${b.user.name} gets an email that the seats are confirmed.`,
      details: [
        ['Booked by', b.user.name],
        ['Seats', String(b.seats)],
        ['Amount', rs(b.amount)],
        ...(b.proof?.transactionId ? [['Transaction ID', b.proof.transactionId]] : []),
      ],
      yes: 'Mark as paid',
    })
    if (ok) act(() => api('POST', `/admin/bookings/${b.id}/paid`))
  }

  const confirmed = (list ?? []).filter((b) => b.status === 'paid')
  const came = confirmed.filter((b) => b.attended).reduce((n, b) => n + b.seats, 0)
  const seatsOf = (rows) => rows.reduce((n, b) => n + b.seats, 0)

  return (
    <div className="border-t border-line bg-paper-2/50 px-4 py-5 sm:px-5">
      {trip.summary ? <p className="mb-4 max-w-3xl text-sm text-ink-2">{trip.summary}</p> : null}
      {error ? <p className="mb-3 text-sm text-rust">{error}</p> : null}
      {!list ? (
        <div className="flex justify-center py-8 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">No bookings yet. People see this trip on their Trips page and can book it now.</p>
      ) : (
        <div className="space-y-6">
          {started && confirmed.length ? (
            <p className="text-sm">
              <span className="font-medium">
                {came} of {seatsOf(confirmed)}
              </span>{' '}
              <span className="text-muted">confirmed seats came on the day. Tick each booking that showed up.</span>
            </p>
          ) : null}
          {GROUPS.map(([key, title, hint, test]) => {
            const rows = list.filter(test)
            if (!rows.length) return null
            return (
              <section key={key}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-medium">
                    {title} <span className="font-mono text-xs text-muted">{rows.length} · {seatsOf(rows)} seats</span>
                  </h3>
                  {hint ? <p className="text-xs text-muted">{hint}</p> : null}
                </div>
                <ul className={`mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper ${key === 'cancelled' ? 'opacity-60' : ''}`}>
                  {rows.map((b) => (
                    <li key={b.id} className="grid gap-3 px-4 py-3 text-sm md:grid-cols-[1.3fr_1fr_1.2fr_auto] md:items-center">
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {b.user.name}
                          {b.user.role === 'volunteer' ? <span className="ml-2 font-mono text-[0.68rem] text-muted">crew</span> : null}
                          {b.user.role === 'company' ? <span className="ml-2 font-mono text-[0.68rem] text-muted">company</span> : null}
                        </p>
                        <p className="truncate text-xs text-muted">
                          <a href={`tel:${b.user.phone.replace(/\s/g, '')}`} className="hover:underline">
                            {b.user.phone}
                          </a>{' '}
                          · {b.user.email}
                        </p>
                      </div>
                      <div>
                        <p className="tabular-nums">
                          {b.seats} {b.seats === 1 ? 'seat' : 'seats'} · {b.amount ? rs(b.amount) : 'free'}
                        </p>
                        <p className="font-mono text-xs text-muted">
                          {b.reference}
                          {b.paidBy === 'card' ? ' · card' : b.paidBy === 'transfer' ? ' · transfer' : b.paidBy === 'free' ? ' · crew' : ''}
                        </p>
                      </div>
                      <div className="text-xs">
                        {b.proof?.sentAt && b.status === 'pending' ? (
                          <>
                            <p>
                              <span className="text-muted">Transaction</span> <span className="font-mono">{b.proof.transactionId}</span>
                            </p>
                            {b.proof.hasReceipt ? (
                              <a href={`/api/admin/bookings/${b.id}/receipt`} target="_blank" rel="noreferrer" className="link-grow mt-0.5 inline-block pb-0.5 font-medium">
                                Open receipt
                              </a>
                            ) : null}
                          </>
                        ) : (
                          <Pill tone={BOOKING[b.status][0]}>{BOOKING[b.status][1]}</Pill>
                        )}
                      </div>
                      <div className="flex items-center gap-3 md:justify-end">
                        {b.status === 'pending' ? (
                          <button onClick={() => markPaid(b)} className="h-8 rounded-full bg-ink px-3.5 text-xs font-medium text-paper transition-colors hover:bg-leaf">
                            Mark as paid
                          </button>
                        ) : null}
                        {b.status === 'paid' ? (
                          started ? (
                            <label className="flex cursor-pointer items-center gap-2 text-xs">
                              <input type="checkbox" checked={b.attended} onChange={(e) => act(() => api('PUT', `/admin/bookings/${b.id}/attended`, { attended: e.target.checked }))} className="h-4 w-4 accent-[var(--color-leaf)]" />
                              Came
                            </label>
                          ) : (
                            <span className="text-xs text-muted">Attendance on the day</span>
                          )
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
      {dialog}
    </div>
  )
}
