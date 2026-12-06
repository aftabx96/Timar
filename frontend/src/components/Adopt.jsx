import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from './DashboardShell'
import { Button, Field, Pill } from './ui'
import { api, formatDate, readImage } from '../lib/api'
import { STANDARD_DRIVE } from '../lib/sites'
import { CONFIRM_TIME, PAY_TO } from '../lib/payment'
import { useConfirm } from './ConfirmDialog'
import PayChoice from './PayChoice'

/*
  Adopting mangroves. The adopter picks how many and places the adoption; it then waits for
  payment. Two ways to pay:
  - by card through Stripe (test mode, no real money): paid as soon as Stripe confirms it;
  - by bank or JazzCash transfer with the adoption's reference, then the transaction ID and a
    receipt screenshot as proof, which Saltwater Marina checks.
  Unpaid adoptions can be cancelled.
*/

export const PRICE = STANDARD_DRIVE.saplingCost
const MAX = 10000
const rs = (n) => `Rs. ${n.toLocaleString()}`

// Choose how many mangroves and place the adoption. Calls onPlaced(adoption) once it is saved.
export function AdoptPanel({ title = 'Choose how many', meta = 'Each adoption gets its own plot once planted.', start = 10, onPlaced, className = '' }) {
  const [qty, setQty] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialog, confirm] = useConfirm()
  const n = Number(qty) || 0
  const set = (v) => setQty(Math.max(1, Math.min(MAX, v)))

  const place = async () => {
    const ok = await confirm({
      title: `Adopt ${n.toLocaleString()} ${n === 1 ? 'mangrove' : 'mangroves'}?`,
      body: 'Next you get a reference and the account details to pay by bank transfer or JazzCash. Nothing is charged now, and you can cancel until it is paid.',
      details: [
        ['Mangroves', n.toLocaleString()],
        ['Price each', rs(PRICE)],
        ['To pay', rs(n * PRICE)],
      ],
      yes: 'Yes, adopt',
      no: 'Not yet',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      const { adoption } = await api('POST', '/me/adoptions', { quantity: n })
      onPlaced?.(adoption)
      setQty(start)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title={title} meta={meta} className={className}>
      <div className="flex items-center justify-between rounded-2xl bg-paper-2 p-2">
        <button onClick={() => set(n - 1)} className="h-12 w-12 rounded-xl bg-paper text-xl transition-transform active:scale-90" aria-label="Fewer">
          −
        </button>
        <label className="text-center">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX}
            value={qty}
            onChange={(e) => setQty(e.target.value === '' ? '' : Math.min(MAX, Math.max(0, Math.floor(Number(e.target.value)))))}
            onBlur={() => set(n)}
            className="w-28 bg-transparent text-center font-display text-4xl tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            aria-label="How many mangroves"
          />
          <span className="block text-xs text-muted">{n === 1 ? 'mangrove' : 'mangroves'}</span>
        </label>
        <button onClick={() => set(n + 1)} className="h-12 w-12 rounded-xl bg-paper text-xl transition-transform active:scale-90" aria-label="More">
          +
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[5, 25, 100, 500].map((v) => (
          <button key={v} onClick={() => set(v)} className={`rounded-full px-3 py-1 text-xs tabular-nums transition-colors ${n === v ? 'bg-ink text-paper' : 'bg-paper-2 text-ink-2 hover:text-ink'}`}>
            {v}
          </button>
        ))}
      </div>
      <div className="mt-5 flex items-baseline justify-between text-sm">
        <span className="text-muted">{rs(PRICE)} each</span>
        <span className="font-display text-2xl">{rs(n * PRICE)}</span>
      </div>
      <Button className="mt-5 w-full" arrow loading={busy} disabled={n < 1} onClick={place}>
        Adopt {n.toLocaleString()} {n === 1 ? 'mangrove' : 'mangroves'}
      </Button>
      <p className="mt-3 text-xs leading-relaxed text-muted">Next you choose how to pay: by card, or by bank transfer or JazzCash. Nothing is charged here.</p>
      {error ? <p className="mt-2 text-sm text-rust">{error}</p> : null}
      {dialog}
    </Panel>
  )
}

// The Adopt tab: place an adoption, and pay for the ones waiting for payment.
export function AdoptPage({ adoptions, reload, cards }) {
  const [fresh, setFresh] = useState(null)
  const waiting = (adoptions ?? []).filter((a) => a.status === 'pending')

  const placed = async (a) => {
    setFresh(a.id)
    await reload()
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <AdoptPanel onPlaced={placed} />

      <Panel
        className="xl:col-span-2"
        title="How paying works"
        meta={cards ? 'Pay by card and it is done straight away, or send the money by bank or JazzCash.' : 'You send the money yourself, the way you pay any bill.'}
      >
        <ol className="grid gap-px overflow-hidden border-y border-line bg-line sm:grid-cols-3">
          {[
            ['Adopt', 'Pick how many mangroves. Your adoption gets a reference like TMR-0012.'],
            cards
              ? ['Pay', 'By card on Stripe\'s secure page, or by bank or JazzCash with the reference in the note.']
              : ['Transfer', 'Send the amount by bank or JazzCash and write the reference in the note.'],
            ['Confirmed', cards ? `Card payments are confirmed at once; transfers ${CONFIRM_TIME}. Your plot appears once planted.` : `Saltwater Marina marks it paid ${CONFIRM_TIME}. Your plot appears once it is planted.`],
          ].map(([t, d], i) => (
            <li key={t} className="bg-paper py-5 pr-5 sm:pl-5 sm:first:pl-0">
              <p className="font-mono text-xs text-muted">0{i + 1}</p>
              <p className="mt-2 font-medium">{t}</p>
              <p className="mt-1 text-sm text-ink-2">{d}</p>
            </li>
          ))}
        </ol>
      </Panel>

      <section className="xl:col-span-3">
        <h2 className="font-medium">Waiting for payment</h2>
        {adoptions && waiting.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing waiting. Adoptions you place show up here with the details to pay.</p> : null}
        <ul className="mt-4 space-y-4">
          <AnimatePresence initial={false}>
            {waiting.map((a) => (
              <motion.li key={a.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <PaymentCard a={a} fresh={a.id === fresh} onCancelled={reload} cards={cards} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </section>
    </div>
  )
}

function PaymentCard({ a, fresh, onCancelled, cards }) {
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState(false)
  // card unless cards are off, or they already sent proof of a transfer
  const [method, setMethod] = useState(cards && !a.proof.sentAt ? 'card' : 'transfer')
  const byCard = cards && method === 'card'

  // off to Stripe's checkout page; Stripe sends the adopter back to the dashboard afterwards
  const payByCard = async () => {
    const ok = await confirm({
      title: `Pay ${rs(a.amount)} by card?`,
      body: 'You go to Stripe\'s secure checkout page and come back here when it is done.',
      details: [
        ['Adoption', a.reference],
        ['Mangroves', a.quantity.toLocaleString()],
        ['Amount', rs(a.amount)],
      ],
      yes: 'Go to Stripe',
      no: 'Not now',
    })
    if (!ok) return
    setPaying(true)
    setError('')
    try {
      const { url } = await api('POST', `/me/adoptions/${a.id}/checkout`)
      window.location.assign(url)
    } catch (e) {
      setError(e.message)
      setPaying(false)
    }
  }
  const [error, setError] = useState('')
  const [dialog, confirm] = useConfirm()

  const cancel = async () => {
    const ok = await confirm({
      title: `Cancel ${a.reference}?`,
      body: a.proof.sentAt
        ? 'You already sent proof of payment for this one. If you did pay, do not cancel; Saltwater Marina is checking it.'
        : 'Only cancel if you have not sent the money. To adopt again later, start a new adoption.',
      details: [
        ['Mangroves', a.quantity.toLocaleString()],
        ['Amount', rs(a.amount)],
      ],
      yes: 'Cancel adoption',
      no: 'Keep it',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      await api('DELETE', `/me/adoptions/${a.id}`)
      await onCancelled()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <article className={`rounded-[22px] border p-5 sm:p-6 ${fresh ? 'border-leaf bg-paper' : 'border-line bg-paper'}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {fresh ? <p className="mb-2 text-sm text-leaf">Adoption placed. Send the payment to finish it.</p> : null}
          <p className="text-sm text-muted">
            {a.quantity.toLocaleString()} {a.quantity === 1 ? 'mangrove' : 'mangroves'} · placed {formatDate(a.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
          <p className="mt-1 font-display text-4xl leading-none">{rs(a.amount)}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-sm text-muted">Reference</p>
          <p className="mt-1 font-mono text-2xl tracking-wide">{a.reference}</p>
        </div>
      </div>

      {cards ? <PayChoice value={method} onChange={setMethod} name={`pay-${a.id}`} /> : null}

      {byCard ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-ink px-5 py-4 text-paper">
          <div>
            <p className="font-medium">Pay {rs(a.amount)} by card</p>
            <p className="mt-0.5 text-sm text-paper/75">On Stripe's secure payment page. Confirmed as soon as it goes through.</p>
          </div>
          <Button variant="light" loading={paying} onClick={payByCard} arrow>
            Pay {rs(a.amount)}
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-px overflow-hidden border-y border-line bg-line md:grid-cols-2">
            {PAY_TO.map((p) => (
              <dl key={p.way} className="bg-paper py-4 md:pr-5 md:[&+dl]:pl-5">
                <p className="mb-2 font-medium">{p.way}</p>
                {p.rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-0.5 text-sm">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-mono text-[0.82rem]">{v}</dd>
                  </div>
                ))}
              </dl>
            ))}
          </div>

          <p className="mt-4 text-sm text-ink-2">
            Write <span className="font-mono">{a.reference}</span> in the transfer note, then send your proof below.
          </p>

          <Proof a={a} onSent={onCancelled} />
        </>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        <div className="flex items-center gap-3">
          {a.proof.sentAt ? <Pill tone="tide">Proof being checked</Pill> : <Pill tone="muted">Waiting for payment</Pill>}
          <button onClick={cancel} disabled={busy} className="link-grow pb-0.5 text-sm font-medium text-ink-2 disabled:opacity-50">
            Cancel adoption
          </button>
        </div>
      </div>
      {error ? <p className="mt-2 text-sm text-rust">{error}</p> : null}
      {dialog}
    </article>
  )
}

// After paying: the transaction ID and an optional receipt screenshot. Once sent, it shows what was
// sent until staff accept it (the adoption becomes paid) or turn it down with a reason.
// kind: 'adoptions' or 'bookings', the API path the proof goes to
export function Proof({ a, onSent, kind = 'adoptions' }) {
  const proof = a.proof ?? {} // older data may have no proof details yet
  const sent = proof.sentAt
  const [editing, setEditing] = useState(false)
  const [tid, setTid] = useState(proof.transactionId ?? '')
  const [file, setFile] = useState(null)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [dialog, confirm] = useConfirm()

  const pick = (e) => {
    const f = e.target.files?.[0] ?? null
    setErrors((x) => ({ ...x, receipt: '' }))
    setFile(f)
  }

  const send = async (e) => {
    e.preventDefault()
    const id = tid.trim()
    const missing = {}
    if (id.length < 4) missing.transactionId = 'Enter the transaction ID from your bank or JazzCash message. It is usually 8 to 20 letters and numbers.'
    if (!file) missing.receipt = 'Attach a screenshot of the payment receipt from your bank or JazzCash app.'
    if (missing.transactionId || missing.receipt) return setErrors(missing)
    const ok = await confirm({
      title: 'Send this proof?',
      body: `Saltwater Marina will check that ${rs(a.amount)} with reference ${a.reference} reached their account. Make sure the transaction ID matches your receipt.`,
      details: [
        ['Transaction ID', id.toUpperCase()],
        ['Receipt', file.name],
        ['Amount', rs(a.amount)],
      ],
      yes: 'Send proof',
      no: 'Check again',
    })
    if (!ok) return
    setBusy(true)
    setErrors({})
    try {
      const receipt = await readImage(file).catch((err) => Promise.reject(Object.assign(err, { fields: { receipt: err.message } })))
      await api('PUT', `/me/${kind}/${a.id}/proof`, { transactionId: id, receipt })
      setEditing(false)
      setFile(null)
      await onSent()
    } catch (err) {
      setErrors({ ...err.fields, form: err.fields?.transactionId || err.fields?.receipt ? '' : err.message })
    } finally {
      setBusy(false)
    }
  }

  if (sent && !editing) {
    return (
      <div className="mt-5 rounded-2xl bg-paper-2 p-4 sm:p-5">
        <p className="font-medium">Proof sent {formatDate(sent, { day: 'numeric', month: 'short' })}</p>
        <p className="mt-1 text-sm text-ink-2">
          Transaction ID <span className="font-mono">{proof.transactionId}</span>
          {proof.hasReceipt ? (
            <>
              {' '}
              ·{' '}
              <a href={`/api/me/${kind}/${a.id}/receipt`} target="_blank" rel="noreferrer" className="link-grow pb-0.5 font-medium">
                Your receipt
              </a>
            </>
          ) : null}
        </p>
        <p className="mt-2 text-sm text-muted">
          Saltwater Marina is checking it against their account and usually confirms {CONFIRM_TIME}. You will see it here as paid.{' '}
          <button onClick={() => setEditing(true)} className="link-grow pb-0.5 font-medium text-ink">
            Change proof
          </button>
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={send} className="mt-5 rounded-2xl bg-paper-2 p-4 sm:p-5" noValidate>
      {proof.rejectedNote ? (
        <div className="mb-4 border-l-2 border-rust pl-3 text-sm">
          <p className="font-medium text-rust">Your last proof was not accepted</p>
          <p className="mt-0.5 text-ink-2">
            {proof.rejectedNote} Check the transfer and send the proof again.
          </p>
        </div>
      ) : null}
      <p className="font-medium">Paid already? Send your proof</p>
      <p className="mt-0.5 text-sm text-muted">The transaction ID is in the SMS or app message you got after paying.</p>
      <div className="mt-4 grid gap-x-4 md:grid-cols-2">
        <Field
          label="Transaction ID"
          value={tid}
          onChange={(e) => setTid(e.target.value)}
          placeholder="like 0123456789 or FT24331XYZ"
          error={errors.transactionId}
          touched
          autoComplete="off"
        />
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">
            Receipt screenshot
          </p>
          <label className={`flex h-12 cursor-pointer items-center gap-3 rounded-xl border bg-white/70 px-4 text-sm ${errors.receipt ? 'border-rust' : 'border-line hover:border-ink'}`}>
            <span className="rounded-full bg-paper-2 px-3 py-1 text-xs font-medium">Choose image</span>
            <span className="truncate text-ink-2">{file ? file.name : 'Photo or screenshot of the receipt, any size'}</span>
            <input type="file" accept="image/*" onChange={pick} className="sr-only" />
          </label>
          <p className="min-h-[1.375rem] pt-1 text-[0.8rem] text-rust" aria-live="polite">
            {errors.receipt}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" loading={busy}>
          Send proof
        </Button>
        {editing ? (
          <button type="button" onClick={() => setEditing(false)} className="link-grow pb-0.5 text-sm font-medium">
            Keep the one I sent
          </button>
        ) : null}
      </div>
      {errors.form ? <p className="mt-3 text-sm text-rust">{errors.form}</p> : null}
      {dialog}
    </form>
  )
}
