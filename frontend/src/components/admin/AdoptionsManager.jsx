import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from '../DashboardShell'
import { Pill, Spinner } from '../ui'
import { api, formatDate } from '../../lib/api'
import { plotSite } from '../../lib/adoptions'
import { usePlots } from '../../lib/field'
import { useConfirm } from '../ConfirmDialog'

/*
  Admin, in two parts:
  - Payments: match bank and JazzCash transfers by the adoption's reference and the proof the
    adopter sent, then mark them paid or turn the proof down.
  - Adoptions: for each paid adoption, decide where its saplings are planted: in a plot the same
    adopter already has (its seedling count goes up), or in a new plot. A plot never mixes adopters.
  A visitor becomes an adopter once one of their adoptions is marked paid. The adopter is told by
  email and on their dashboard.
*/

const MODES = {
  payments: [
    ['proof', 'Proof to check', (a) => a.status === 'pending' && a.proof.sentAt],
    ['pending', 'Waiting for payment', (a) => a.status === 'pending' && !a.proof.sentAt],
    ['paid', 'Confirmed', (a) => a.status === 'paid'],
  ],
  adoptions: [
    ['needs-plot', 'Needs a plot', (a) => a.status === 'paid' && !a.plot],
    ['planted', 'Planted', (a) => a.status === 'paid' && a.plot],
    ['all', 'All paid', (a) => a.status === 'paid'],
  ],
}

const STATUS = { paid: ['leaf', 'Paid'], pending: ['muted', 'Waiting for payment'], refunded: ['rust', 'Refunded'] }
const rs = (n) => `Rs. ${n.toLocaleString()}`

export default function AdoptionsManager({ mode = 'payments', start, notice, onChanged, onCreatePlot }) {
  const filters = MODES[mode]
  const [adoptions, setAdoptions] = useState(null)
  const [filter, setFilter] = useState(filters.some((f) => f[0] === start) ? start : filters[0][0])
  const [error, setError] = useState('')
  const plots = usePlots()

  const load = useCallback(async () => {
    try {
      setAdoptions((await api('GET', '/admin/adoptions')).adoptions)
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const changed = () => {
    load()
    plots.reload()
    onChanged?.()
  }

  const shown = adoptions?.filter(filters.find((f) => f[0] === filter)[2]) ?? []

  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-ink-2">
        {mode === 'payments'
          ? 'Check each transfer against the bank or JazzCash account using its reference and the proof the adopter sent, then mark it paid.'
          : 'Paid adoptions waiting to be planted. Decide whether the saplings join a plot the adopter already has or start a new plot.'}
      </p>
      <div className="flex flex-wrap gap-1 rounded-[22px] bg-paper-2 p-1 sm:inline-flex sm:rounded-full" role="tablist" aria-label="Show adoptions">
        {filters.map(([k, label, test]) => (
          <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className="relative rounded-full px-4 py-2 text-sm font-medium">
            {filter === k ? <motion.span layoutId={`filter-${mode}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 420, damping: 34 }} /> : null}
            <span className={`relative ${filter === k ? 'text-paper' : 'text-ink-2'}`}>
              {label} {adoptions ? <span className="ml-1 font-mono text-xs opacity-70">{adoptions.filter(test).length}</span> : null}
            </span>
          </button>
        ))}
      </div>

      {error ? <p className="text-sm text-rust">{error}</p> : null}
      {notice ? (
        <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="status" className="rounded-2xl bg-leaf-pale px-4 py-3 text-sm text-ink">
          {notice}
        </motion.p>
      ) : null}

      <Panel pad={false}>
        {!adoptions ? (
          <div className="flex justify-center py-16 text-ink-3">
            <Spinner className="h-6 w-6" />
          </div>
        ) : shown.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">
            {filter === 'proof' ? 'No proof waiting to be checked.' : filter === 'needs-plot' ? 'Every paid adoption has a plot.' : 'Nothing here.'}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            <AnimatePresence initial={false}>
              {shown.map((a) => (
                <motion.li key={a.id} layout exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <AdoptionRow a={a} mode={mode} plots={plots.list ?? []} onChanged={changed} onCreatePlot={onCreatePlot} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Panel>
    </div>
  )
}

function AdoptionRow({ a, mode, plots, onChanged, onCreatePlot }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('') // 'paid' or 'planted': a tick shows before the row moves on
  const [dialog, confirm] = useConfirm()

  const run = async (fn, tick) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      if (tick) {
        setDone(tick)
        setTimeout(onChanged, 1400) // let the tick finish before the row moves
      } else onChanged()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="px-5 py-4 sm:px-6">
      <div className="grid gap-3 sm:grid-cols-[1.4fr_0.8fr_1fr_14rem] sm:items-center">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {a.user.name}
            {a.user.role === 'company' ? <span className="ml-2 font-mono text-[0.68rem] text-muted">company</span> : null}
          </p>
          <p className="truncate text-xs text-muted">
            {a.user.email} / {formatDate(a.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
          <p className="mt-0.5 font-mono text-xs text-ink-2">{a.reference}</p>
        </div>
        <div>
          <p className="text-sm tabular-nums">{a.quantity.toLocaleString()} mangroves</p>
          <p className="text-xs tabular-nums text-muted">
            {rs(a.amount)}
            {a.paidBy === 'card' ? ' · card (Stripe test)' : a.paidBy === 'transfer' ? ' · transfer' : ''}
          </p>
        </div>
        <div className="text-sm">
          {a.plot ? (
            <>
              <span className="font-mono text-xs">{a.plot}</span> <span className="text-muted">{plotSite(a.plot)}</span>
              {a.plotNote ? <p className="mt-0.5 truncate text-xs text-muted">Note: {a.plotNote}</p> : null}
            </>
          ) : a.status === 'paid' ? (
            <span className="text-muted">{mode === 'payments' ? 'Plot chosen under Adoptions' : 'Choose a plot below'}</span>
          ) : (
            <span className="text-muted">Plot after payment</span>
          )}
        </div>
        <div className="flex items-center gap-2 sm:justify-end">
          {done ? (
            <Tick label={done === 'paid' ? 'Paid' : 'Planted'} />
          ) : (
            <>
              {a.status === 'pending' && a.proof.sentAt ? <Pill tone="tide">Proof sent</Pill> : <Pill tone={STATUS[a.status][0]}>{STATUS[a.status][1]}</Pill>}
            </>
          )}
        </div>
      </div>

      {mode === 'payments' && a.status === 'pending' && !done ? <PaymentCheck a={a} busy={busy} run={run} confirm={confirm} /> : null}
      {mode === 'adoptions' && a.status === 'paid' && !a.plot && !done ? <PlotChoice a={a} plots={plots} busy={busy} run={run} confirm={confirm} onCreatePlot={onCreatePlot} /> : null}
      {error ? <p className="mt-2 text-sm text-rust">{error}</p> : null}
      {dialog}
    </div>
  )
}

// Payments: the proof the adopter sent, and the buttons to accept or turn it down.
function PaymentCheck({ a, busy, run, confirm }) {
  const [turningDown, setTurningDown] = useState(false)
  const [reason, setReason] = useState('')

  const markPaid = async () => {
    const ok = await confirm({
      title: `Mark ${a.reference} as paid?`,
      body: a.proof.sentAt
        ? `Only if ${rs(a.amount)} with reference ${a.reference} has reached Saltwater Marina's account. ${a.user.name} is told straight away by email and on their dashboard, and this cannot be undone here.`
        : `${a.user.name} has not sent proof yet. Only mark it paid if you can see ${rs(a.amount)} with reference ${a.reference} in the account. This cannot be undone here.`,
      details: [
        ['Adopter', a.user.name],
        ['Mangroves', a.quantity.toLocaleString()],
        ['Amount', rs(a.amount)],
        ...(a.proof.transactionId ? [['Transaction ID', a.proof.transactionId]] : []),
      ],
      yes: 'Mark as paid',
    })
    if (ok) run(() => api('POST', `/admin/adoptions/${a.id}/paid`), 'paid')
  }

  const turnDown = async (e) => {
    e.preventDefault()
    const ok = await confirm({
      title: 'Turn down this proof?',
      body: `${a.user.name} gets your reason by email and on their dashboard, and can send the proof again. The adoption stays waiting for payment.`,
      details: [
        ['Reference', a.reference],
        ['Transaction ID', a.proof.transactionId ?? 'none'],
        ['Reason', reason.trim()],
      ],
      yes: 'Turn down',
      no: 'Go back',
      tone: 'danger',
    })
    if (ok) run(() => api('POST', `/admin/adoptions/${a.id}/reject-proof`, { reason }))
  }

  return (
    <div className="mt-3 rounded-xl bg-paper-2/70 px-4 py-3 text-sm">
      {a.proof.sentAt ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span>
            <span className="text-muted">Transaction ID</span> <span className="font-mono">{a.proof.transactionId}</span>
          </span>
          {a.proof.hasReceipt ? (
            <a href={`/api/admin/adoptions/${a.id}/receipt`} target="_blank" rel="noreferrer" className="link-grow pb-0.5 font-medium">
              Open receipt
            </a>
          ) : (
            <span className="text-muted">No receipt attached</span>
          )}
          <span className="text-muted">Sent {formatDate(a.proof.sentAt, { day: 'numeric', month: 'short' })}</span>
        </div>
      ) : a.proof.rejectedNote ? (
        <p className="text-ink-2">
          <span className="text-rust">Proof turned down:</span> {a.proof.rejectedNote} Waiting for the adopter to send it again.
        </p>
      ) : (
        <p className="text-muted">No proof sent yet. The adopter sends the transaction ID and receipt after paying.</p>
      )}

      {turningDown ? (
        <form onSubmit={turnDown} className="mt-3 flex flex-wrap gap-2">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why, for example: no transfer with this ID reached our account"
            aria-label="Why the proof is turned down"
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-ink"
          />
          <button disabled={busy || reason.trim().length < 5} className="h-9 rounded-full bg-rust px-3.5 text-xs text-paper disabled:opacity-50">
            Turn down
          </button>
          <button type="button" onClick={() => setTurningDown(false)} className="link-grow pb-0.5 text-xs font-medium">
            Keep it
          </button>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button onClick={markPaid} disabled={busy} className="h-9 rounded-full bg-ink px-4 text-xs font-medium text-paper transition-colors hover:bg-leaf disabled:opacity-50">
            Mark as paid
          </button>
          {a.proof.sentAt ? (
            <button onClick={() => setTurningDown(true)} className="link-grow pb-0.5 text-xs font-medium text-rust">
              Turn down proof
            </button>
          ) : null}
          <span className="text-xs text-muted">
            Check that {rs(a.amount)} with {a.reference} reached the account first.
          </span>
        </div>
      )}
    </div>
  )
}

// Adoptions: where this paid adoption's saplings are planted.
function PlotChoice({ a, plots, busy, run, confirm, onCreatePlot }) {
  const own = plots.filter((p) => a.userPlots.includes(p.code))
  const free = plots.filter((p) => !p.adopter)
  // the plot list may still be loading on first render, so the defaults are worked out each time
  const [picked, setWhere] = useState(null)
  const where = picked ?? (own.length ? 'own' : 'new')
  const [ownChoice, setOwnPlot] = useState('')
  const ownPlot = ownChoice || own[0]?.code || ''
  const [newPlot, setNewPlot] = useState('')
  const [note, setNote] = useState('')
  const plot = where === 'own' ? ownPlot : newPlot
  const chosen = plots.find((p) => p.code === plot)

  const save = async (e) => {
    e.preventDefault()
    const adding = where === 'own'
    const ok = await confirm({
      title: adding ? `Add to ${a.user.name}'s plot ${plot}?` : `Give ${a.user.name} the new plot ${plot}?`,
      body: adding
        ? `The ${a.quantity.toLocaleString()} saplings join their earlier ones, and ${plot}'s count goes up to ${(chosen.seedlings + a.quantity).toLocaleString()}.`
        : `${plot} becomes ${a.user.name}'s plot. Only their adoptions can be planted there from now on.`,
      details: [
        ['Adoption', `${a.reference}, ${a.quantity.toLocaleString()} mangroves`],
        ['Plot', chosen ? `${chosen.code}, ${chosen.site}${chosen.location ? `, ${chosen.location}` : ''}` : plot],
        ['Seedlings in plot', chosen ? (adding ? `${chosen.seedlings.toLocaleString()} → ${(chosen.seedlings + a.quantity).toLocaleString()}` : chosen.seedlings.toLocaleString()) : '-'],
        ...(note.trim() ? [['Note to adopter', note.trim()]] : []),
      ],
      yes: adding ? 'Add to their plot' : 'Give new plot',
    })
    if (ok) run(() => api('PUT', `/admin/adoptions/${a.id}/plot`, { plot, note }), 'planted')
  }

  const option = (value, title, sub, disabled) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${where === value ? 'border-ink bg-paper' : 'border-line'} ${disabled ? 'cursor-not-allowed opacity-55' : ''}`}>
      <input type="radio" name={`where-${a.id}`} value={value} checked={where === value} onChange={() => setWhere(value)} disabled={disabled} className="mt-1 accent-[var(--color-ink)]" />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-xs text-muted">{sub}</span>
      </span>
    </label>
  )

  const select = (value, onChange, list, empty) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-full rounded-lg border border-line bg-white px-2 font-mono text-xs outline-none focus:border-ink">
      {empty ? <option value="">{empty}</option> : null}
      {list.map((p) => (
        <option key={p.id} value={p.code}>
          {p.code} · {p.site}
          {p.location ? `, ${p.location}` : ''} · {p.seedlings.toLocaleString()} planted
        </option>
      ))}
    </select>
  )

  return (
    <form onSubmit={save} className="mt-3 rounded-xl bg-paper-2/70 p-4 text-sm">
      <p className="font-medium">Where are these {a.quantity.toLocaleString()} saplings planted?</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          {option(
            'own',
            'In their existing plot',
            own.length ? `${a.user.name} has ${own.length === 1 ? 'one plot' : `${own.length} plots`}. The new saplings join the earlier ones.` : `${a.user.name} has no plot yet.`,
            !own.length,
          )}
          {where === 'own' && own.length ? select(ownPlot, setOwnPlot, own) : null}
        </div>
        <div className="space-y-2">
          {option('new', 'In a new plot', free.length ? `${free.length} free ${free.length === 1 ? 'plot' : 'plots'}, or make one. It becomes theirs alone.` : 'Make a plot for these saplings. It becomes theirs alone.')}
          {where === 'new' && free.length ? select(newPlot, setNewPlot, free, 'Choose a free plot') : null}
          {where === 'new' ? (
            <button type="button" onClick={() => onCreatePlot?.(a)} className={free.length ? 'link-grow pb-0.5 text-xs font-medium' : 'h-9 rounded-full bg-ink px-4 text-xs font-medium text-paper transition-colors hover:bg-leaf'}>
              {free.length ? 'Or create a new plot for it' : 'Create a new plot for it'}
            </button>
          ) : null}
        </div>
      </div>
      {where === 'new' && !free.length ? null : (
        <>
      <label className="mt-3 block">
        <span className="mb-1 block text-xs text-muted">Note to the adopter (optional, sent with the email)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          placeholder="For example: planted along the north edge on the 5 December drive"
          className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-ink"
        />
      </label>
      <button disabled={busy || !plot} className="mt-3 h-9 rounded-full bg-ink px-4 text-xs font-medium text-paper transition-colors hover:bg-leaf disabled:opacity-50">
        {where === 'own' ? 'Add to their plot' : 'Give new plot'}
      </button>
        </>
      )}
    </form>
  )
}

// a tick drawn in a green circle when a payment is confirmed or a plot is chosen
function Tick({ label }) {
  return (
    <motion.span className="inline-flex items-center gap-2 text-sm font-medium text-leaf" initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} role="status">
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
        <motion.circle cx="12" cy="12" r="10.5" fill="var(--color-leaf)" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} style={{ transformOrigin: 'center' }} />
        <motion.path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="var(--color-paper)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.2, duration: 0.4 }} />
      </svg>
      {label}
    </motion.span>
  )
}
