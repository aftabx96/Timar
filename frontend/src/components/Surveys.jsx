import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from './DashboardShell'
import { Button, Pill, Spinner } from './ui'
import { useConfirm } from './ConfirmDialog'
import { api, formatDate, readImage } from '../lib/api'
import { googleMapsUrl } from '../lib/field'
import { STAKES, SURVEY_STATUS, dueDay, dueIn, useMySurveys } from '../lib/surveys'

/*
  The volunteer's photo surveys. Each survey asks for one photo from each of the plot's four marked
  stakes (N, E, S, W), so every visit can be compared with the last. Made for a phone in the field:
  big tap targets, the camera opens straight away, photos are shrunk before they are sent.
  Sent back surveys show the coordinator's reason and can be fixed and sent again.
*/

export function SurveysPage() {
  const { surveys, error, reload } = useMySurveys()
  if (!surveys) {
    return (
      <div className="flex justify-center py-16 text-ink-3">
        <Spinner className="h-6 w-6" />
      </div>
    )
  }
  const todo = surveys.filter((s) => ['assigned', 'returned'].includes(s.status)).sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1))
  const waiting = surveys.filter((s) => s.status === 'submitted')
  const done = surveys.filter((s) => s.status === 'verified').sort((a, b) => (a.dueOn < b.dueOn ? 1 : -1))

  return (
    <div className="space-y-10">
      {error ? <p className="text-sm text-rust">{error}</p> : null}
      <section>
        <h2 className="font-medium">To do</h2>
        {todo.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing to do right now. A coordinator assigns surveys before each field visit, and you get an email.</p>
        ) : (
          <ul className="mt-4 space-y-5">
            {todo.map((s) => (
              <li key={s.id}>
                <SurveyCard s={s} onChanged={reload} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {waiting.length ? (
        <section>
          <h2 className="font-medium">Being checked</h2>
          <p className="mt-0.5 text-sm text-muted">A coordinator looks at the photos before they reach the people who adopted the plot.</p>
          <ul className="mt-3 space-y-3">
            {waiting.map((s) => (
              <li key={s.id}>
                <SentSurvey s={s} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {done.length ? (
        <section>
          <h2 className="font-medium">Checked</h2>
          <ul className="mt-3 space-y-3">
            {done.map((s) => (
              <li key={s.id}>
                <SentSurvey s={s} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

// A survey to do: the plot, the due date, four stake slots, notes and Send.
function SurveyCard({ s, onChanged }) {
  const [busy, setBusy] = useState(null) // the stake being uploaded
  const [notes, setNotes] = useState(s.notes ?? '')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [dialog, confirm] = useConfirm()
  const photoOf = (n) => s.photos.find((p) => p.stake === n)
  const count = STAKES.filter((k) => photoOf(k.n)).length
  const late = s.overdue

  const upload = async (n, file, note) => {
    if (!file) return
    setBusy(n)
    setError('')
    try {
      const data = await readImage(file, { maxSide: 1600 })
      await api('PUT', `/me/surveys/${s.id}/stakes/${n}`, { data, note })
      await onChanged()
    } catch (e) {
      setError(`Stake ${n}: ${e.message}`)
    } finally {
      setBusy(null)
    }
  }

  const send = async () => {
    const ok = await confirm({
      title: `Send the ${s.plot.code} survey?`,
      body: 'A coordinator checks the photos. You cannot change them while they are being checked; if anything needs redoing, it comes back to you.',
      details: [
        ['Plot', `${s.plot.code}, ${s.plot.site}`],
        ['Photos', `${count} of ${STAKES.length} stakes`],
        ['Notes', notes.trim() ? 'Added' : 'None'],
      ],
      yes: 'Send for checking',
      no: 'Not yet',
    })
    if (!ok) return
    setSending(true)
    setError('')
    try {
      await api('POST', `/me/surveys/${s.id}/submit`, { notes })
      await onChanged()
    } catch (e) {
      setError(e.message)
      setSending(false)
    }
  }

  return (
    <article className={`rounded-[22px] border bg-paper p-5 sm:p-6 ${s.status === 'returned' ? 'border-rust/60' : 'border-line'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-muted">{s.title}</p>
          <h3 className="mt-1 font-display text-3xl leading-tight">{s.plot.code}</h3>
          <p className="text-sm text-ink-2">
            {s.plot.site}
            {s.plot.location ? `, ${s.plot.location}` : ''}
          </p>
        </div>
        <div className="text-right">
          <Pill tone={SURVEY_STATUS[s.status][0]}>{SURVEY_STATUS[s.status][1]}</Pill>
          <p className={`mt-2 text-sm ${late ? 'font-medium text-rust' : 'text-ink-2'}`}>{dueDay(s.dueOn)}</p>
          <p className={`text-xs ${late ? 'text-rust' : 'text-muted'}`}>{dueIn(s.dueOn)}</p>
        </div>
      </div>

      {s.status === 'returned' && s.reviewNote ? (
        <div className="mt-4 border-l-2 border-rust pl-3 text-sm">
          <p className="font-medium text-rust">Sent back by the coordinator</p>
          <p className="mt-0.5 text-ink-2">{s.reviewNote}</p>
        </div>
      ) : null}
      {s.instructions ? (
        <p className="mt-4 rounded-xl bg-paper-2 px-3 py-2 text-sm text-ink-2">
          <span className="font-medium text-ink">Coordinator: </span>
          {s.instructions}
        </p>
      ) : null}
      {s.plot.lat !== null ? (
        <a href={googleMapsUrl(s.plot.lat, s.plot.lng)} target="_blank" rel="noreferrer" className="link-grow mt-3 inline-block pb-0.5 text-sm font-medium">
          Find the plot in Google Maps ↗
        </a>
      ) : null}

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">One photo from each stake</p>
        <p className="font-mono text-xs text-muted">
          {count}/{STAKES.length}
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {STAKES.map((k) => (
          <StakeSlot key={k.n} stake={k} photo={photoOf(k.n)} busy={busy === k.n} disabled={busy !== null || sending} onPick={(file, note) => upload(k.n, file, note)} />
        ))}
      </ul>

      <label className="mt-5 block">
        <span className="mb-1.5 block text-sm font-medium">What you saw (optional)</span>
        <textarea
          rows={2}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Anything unusual: camels browsing, cut stems, a washed out patch, rubbish in the plot."
          className="w-full resize-none rounded-xl border border-line bg-white/70 px-4 py-3 text-[0.95rem] outline-none focus:border-ink"
        />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={send} loading={sending} disabled={count < STAKES.length || busy !== null} arrow>
          Send for checking
        </Button>
        {count < STAKES.length ? <p className="text-sm text-muted">{STAKES.length - count} more {STAKES.length - count === 1 ? 'stake' : 'stakes'} to photograph.</p> : null}
      </div>
      {error ? <p className="mt-3 text-sm text-rust">{error}</p> : null}
      {dialog}
    </article>
  )
}

// One stake: the photo once taken, or a big button that opens the camera.
function StakeSlot({ stake, photo, busy, disabled, onPick }) {
  const [note, setNote] = useState(photo?.note ?? '')
  return (
    <li className="overflow-hidden rounded-2xl border border-line bg-paper-2/60">
      <label className={`relative block aspect-[4/3] ${disabled ? 'cursor-wait' : 'cursor-pointer'}`}>
        {photo ? (
          <img src={photo.src} alt={`Stake ${stake.n}, facing ${stake.word}`} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-ink font-mono text-paper">{stake.facing}</span>
            <span className="text-sm font-medium">Take photo</span>
          </span>
        )}
        {busy ? (
          <span className="absolute inset-0 grid place-items-center bg-paper/75">
            <Spinner className="h-6 w-6" />
          </span>
        ) : null}
        {photo && !busy ? <span className="absolute bottom-2 right-2 rounded-full bg-ink/80 px-2.5 py-1 text-xs text-paper">Retake</span> : null}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            onPick(e.target.files?.[0], note)
            e.target.value = ''
          }}
        />
      </label>
      <div className="px-3 py-2">
        <p className="font-mono text-xs">
          Stake {stake.n} · facing {stake.word}
        </p>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder="Note on this stake"
          aria-label={`Note on stake ${stake.n}`}
          className="mt-1 h-8 w-full rounded-lg border border-line bg-white/70 px-2 text-xs outline-none focus:border-ink"
        />
      </div>
    </li>
  )
}

// A survey that was sent: what is happening to it, with its photos small.
function SentSurvey({ s }) {
  const [open, setOpen] = useState(false)
  return (
    <article className="rounded-2xl border border-line bg-paper p-4">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full flex-wrap items-center justify-between gap-3 text-left" aria-expanded={open}>
        <span>
          <span className="font-mono text-sm">{s.plot.code}</span> <span className="text-sm text-ink-2">· {s.title}</span>
          <span className="block text-xs text-muted">
            {s.status === 'verified' && s.checkedAt
              ? `Checked ${formatDate(s.checkedAt, { day: 'numeric', month: 'short', year: 'numeric' })}`
              : s.submittedAt
                ? `Sent ${formatDate(s.submittedAt, { day: 'numeric', month: 'short' })}`
                : dueDay(s.dueOn)}
          </span>
        </span>
        <Pill tone={SURVEY_STATUS[s.status][0]}>{SURVEY_STATUS[s.status][1]}</Pill>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <ul className="mt-3 grid grid-cols-4 gap-2">
              {s.photos.map((p) => (
                <li key={p.stake}>
                  <img src={p.src} alt={`Stake ${p.stake}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
                  <p className="mt-0.5 font-mono text-[0.65rem] text-muted">stake {p.stake}</p>
                </li>
              ))}
            </ul>
            {s.notes ? <p className="mt-2 text-sm text-ink-2">{s.notes}</p> : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  )
}

// Overview card: the next survey to do, or that there is none.
export function NextSurvey({ surveys, onOpen, className = '' }) {
  const next = (surveys ?? []).filter((s) => ['assigned', 'returned'].includes(s.status)).sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1))[0]
  if (!surveys) return null
  if (!next) {
    return (
      <Panel className={className} title="Next survey" meta="Photo surveys assigned to you appear here.">
        <p className="text-sm text-ink-2">Nothing to do right now.</p>
      </Panel>
    )
  }
  return (
    <button onClick={onOpen} className={`block rounded-[22px] bg-ink p-6 text-left text-paper ${className}`}>
      <p className="eyebrow !text-paper/70">{next.status === 'returned' ? 'Sent back to you' : 'Next survey'}</p>
      <p className="mt-3 font-display text-4xl leading-none">{next.plot.code}</p>
      <p className="mt-2 text-paper/80">
        {next.plot.site}
        {next.plot.location ? `, ${next.plot.location}` : ''}
      </p>
      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-paper/65">Due</dt>
          <dd className={`mt-0.5 font-medium ${next.overdue ? 'text-rust-pale' : ''}`}>{dueDay(next.dueOn)}</dd>
        </div>
        <div>
          <dt className="text-paper/65">Photos</dt>
          <dd className="mt-0.5 font-medium">
            {next.photos.length} of {STAKES.length} stakes
          </dd>
        </div>
      </dl>
      <p className="mt-5 text-sm underline underline-offset-4">Open the survey</p>
    </button>
  )
}
