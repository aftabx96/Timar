import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Button, Field, Pill } from './ui'
import { api, formatDate, readImage } from '../lib/api'
import { STANDARD_DRIVE } from '../lib/sites'
import { CONFIRM_TIME, PAY_TO } from '../lib/payment'
import { useConfirm } from './ConfirmDialog'
import PayChoice from './PayChoice'
import { PHOTOS, src, srcSet } from '../lib/fieldPhotos'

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
const STEP = 5 // adopted in fives: 5, 10, 15 and so on
const rs = (n) => `Rs. ${n.toLocaleString()}`

const PRESETS = [5, 25, 100, 500]

// Choose how many mangroves and place the adoption, beside the photo. Calls onPlaced(adoption).
function AdoptHero({ cards, start = 10, onPlaced }) {
  const [qty, setQty] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialog, confirm] = useConfirm()
  const n = Number(qty) || 0
  const set = (v) => setQty(Math.max(STEP, Math.min(MAX, Math.round(v / STEP) * STEP)))
  const valid = n >= STEP && n % STEP === 0
  const word = n === 1 ? 'mangrove' : 'mangroves'

  const place = async () => {
    const ok = await confirm({
      title: `Adopt ${n.toLocaleString()} ${word}?`,
      body: 'Next you choose how to pay. Nothing is charged now, and you can cancel until it is paid.',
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

  const step = 'grid h-12 w-12 shrink-0 place-items-center rounded-full text-xl ring-1 ring-inset ring-ink/25 transition-colors hover:bg-ink hover:text-paper active:scale-95 disabled:opacity-30'

  return (
    <section className="grid overflow-hidden rounded-[28px] border border-line bg-paper lg:grid-cols-[1fr_1.1fr]">
      <figure className="relative aspect-square lg:aspect-auto">
        <img
          src={src(PHOTOS.seedlingHands, 1600)}
          srcSet={srcSet(PHOTOS.seedlingHands)}
          sizes="(min-width: 1024px) 40vw, 100vw"
          alt={PHOTOS.seedlingHands.alt}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: PHOTOS.seedlingHands.focus }}
        />
      </figure>

      <div className="flex flex-col p-6 sm:p-8 xl:p-10">
        <p className="text-sm text-muted">{rs(PRICE)} a mangrove</p>
        <h2 className="mt-2 font-display text-[2.4rem] leading-[1.05] sm:text-[2.9rem]">
          Put a mangrove
          <br />
          in the mud
        </h2>
        <p className="mt-4 max-w-md text-ink-2">
          Each one is raised in the Rehri Goth nursery, planted by hand on a Saltwater Marina drive, and photographed from the same stake at every visit.
        </p>

        <div className="mt-auto pt-7">
          <div className="flex items-center justify-between gap-4 border-b border-ink pb-4">
            <button onClick={() => set(n - STEP)} disabled={n <= STEP} className={step} aria-label="5 fewer">
              −
            </button>
            <label className="min-w-0 flex-1 text-center">
              <input
                type="number"
                inputMode="numeric"
                min={STEP}
                max={MAX}
                step={STEP}
                value={qty}
                onChange={(e) => setQty(e.target.value === '' ? '' : Math.min(MAX, Math.max(0, Math.floor(Number(e.target.value)))))}
                onBlur={() => set(n)}
                className="w-full bg-transparent text-center font-display text-[3.75rem] leading-none tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                aria-label="How many mangroves"
              />
              <span className="mt-1 block text-sm text-muted">{word}, in fives</span>
            </label>
            <button onClick={() => set(n + STEP)} disabled={n >= MAX} className={step} aria-label="5 more">
              +
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Quick amounts">
            {PRESETS.map((v) => (
              <button
                key={v}
                onClick={() => set(v)}
                aria-pressed={n === v}
                className={`h-10 min-w-14 rounded-full px-4 text-sm tabular-nums transition-colors ${n === v ? 'bg-ink text-paper' : 'ring-1 ring-inset ring-line hover:ring-ink/40'}`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="mt-6 flex items-baseline justify-between gap-4">
            <span className="text-ink-2">To pay</span>
            <motion.span key={n} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl tabular-nums">
              {rs(n * PRICE)}
            </motion.span>
          </div>
          <Button className="mt-5 w-full" arrow loading={busy} disabled={!valid} onClick={place}>
            Adopt {n.toLocaleString()} {word}
          </Button>
          <p className="mt-3 text-center text-sm text-muted">
            {cards ? 'Pay by card or by bank transfer on the next step.' : 'Pay by bank transfer or JazzCash on the next step.'} Nothing is charged here.
          </p>
          {error ? <p className="mt-2 text-sm text-rust">{error}</p> : null}
        </div>
      </div>
      {dialog}
    </section>
  )
}

// What an adoption goes through, from placing it to the photos.
function NextSteps({ cards }) {
  const steps = [
    ['Adopt', 'You get a reference like TMR-0012.'],
    ['Pay', cards ? `By card at once, or by transfer, confirmed ${CONFIRM_TIME}.` : `By bank or JazzCash, confirmed ${CONFIRM_TIME}.`],
    ['Planted', 'They go into a plot on the next drive. You get its code and its place on the map.'],
    ['Photographed', 'A volunteer photographs the plot from its marked stakes at every survey visit.'],
  ]
  return (
    <section>
      <h2 className="font-display text-2xl">What happens next</h2>
      <ol className="mt-5 grid gap-x-8 gap-y-6 border-t border-ink pt-5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([t, d], i) => (
          <li key={t}>
            <p className="font-display text-3xl leading-none text-ink-3">{i + 1}</p>
            <p className="mt-3 font-medium">{t}</p>
            <p className="mt-1 text-sm text-ink-2">{d}</p>
          </li>
        ))}
      </ol>
    </section>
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
    <div className="space-y-10">
      <AdoptHero cards={cards} onPlaced={placed} />

      {waiting.length ? (
        <section>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-2xl">Waiting for payment</h2>
            <p className="text-sm text-muted">
              {waiting.length} {waiting.length === 1 ? 'adoption' : 'adoptions'}
            </p>
          </div>
          <ul className="mt-5 space-y-4">
            <AnimatePresence initial={false}>
              {waiting.map((a) => (
                <motion.li key={a.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <PaymentCard a={a} fresh={a.id === fresh} onCancelled={reload} cards={cards} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ) : null}

      <NextSteps cards={cards} />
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
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-paper-2 px-5 py-4">
          <div>
            <p className="font-medium">Pay {rs(a.amount)} by card</p>
            <p className="mt-0.5 text-sm text-ink-2">On Stripe's secure payment page. Confirmed as soon as it goes through.</p>
          </div>
          <Button loading={paying} onClick={payByCard} arrow>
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
