import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Button, Pill, Spinner } from './ui'
import { useConfirm } from './ConfirmDialog'
import PlotsMap from './PlotsMap'
import StakeCompare from './StakeCompare'
import { api, formatDate } from '../lib/api'
import { googleMapsUrl, useList } from '../lib/field'
import { MIN_CORNERS, area, hectares } from '../lib/measure'

/*
  The plots an adopter or company's paid mangroves went into (GET /api/me/plots): a satellite map
  with each plot's pin and outline, and for the chosen plot its figures and a photo timeline built
  from the surveys a coordinator has verified.
*/

const dayYear = (iso) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })

export default function MyPlots({ start = null }) {
  const { list: plots, error, reload } = useList('/me/plots', 'plots')
  const [openId, setOpenId] = useState(null)

  // open the asked-for plot (or the first) once they load
  useEffect(() => {
    if (plots?.length && openId === null) setOpenId((plots.find((p) => p.code === start) ?? plots[0]).id)
  }, [plots, openId, start])

  if (error) return <p className="text-sm text-rust">Could not load your plots: {error}</p>
  if (!plots) {
    return (
      <div className="flex justify-center py-16 text-ink-3">
        <Spinner className="h-6 w-6" />
      </div>
    )
  }
  if (plots.length === 0) {
    return (
      <p className="border-t border-line py-14 text-center text-sm text-muted">
        Your mangroves have not been given a plot yet. Saltwater Marina adds it after the planting drive, and it will show here.
      </p>
    )
  }

  const plot = plots.find((p) => p.id === openId) ?? plots[0]

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <PlotsMap plots={plots} selectedId={plot.id} onSelect={(p) => setOpenId(p.id)} className="h-[320px]" />

        <ul className="border-t border-ink">
          {plots.map((p) => {
            const on = p.id === plot.id
            return (
              <li key={p.id} className="border-b border-line">
                <button onClick={() => setOpenId(p.id)} aria-pressed={on} className="group flex w-full items-center gap-3 py-3.5 text-left">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? 'bg-leaf' : 'border border-ink-3'}`} />
                  <span className="flex-1">
                    <span className="block font-mono text-sm">{p.code}</span>
                    <span className="block text-xs text-muted">
                      {p.site}
                      {p.location ? `, ${p.location}` : ''}
                    </span>
                  </span>
                  <span className={`font-display text-xl transition-transform duration-300 group-hover:-translate-x-1 ${on ? 'text-ink' : 'text-ink-2'}`}>
                    {p.seedlings.toLocaleString()}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      <motion.section key={plot.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="border-t border-line pt-6">
        <p className="font-mono text-xs text-muted">{plot.lat !== null ? `${plot.lat.toFixed(4)}°N, ${plot.lng.toFixed(4)}°E` : 'Location to be pinned'}</p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="mt-1 font-display text-4xl leading-none">{plot.code}</h2>
            <p className="mt-2 text-ink-2">
              {plot.site}
              {plot.location ? `, ${plot.location}` : ''} · <span className="italic">{plot.species}</span>
            </p>
          </div>
          {plot.lat !== null ? (
            <a href={googleMapsUrl(plot.lat, plot.lng)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-ink/80 transition-colors hover:bg-ink hover:text-paper">
            Open in Google Maps <span aria-hidden="true">↗</span>
          </a>
          ) : null}
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden border-y border-line bg-line sm:grid-cols-4">
          {[
            ['Saplings planted', plot.seedlings.toLocaleString()],
            ['Planted', dayYear(plot.plantedOn)],
            ['Plot area', plot.boundary?.length >= MIN_CORNERS ? hectares(area(plot.boundary)) : 'Not drawn yet'],
            ['Last checked', plot.surveys.length ? dayYear(plot.surveys.at(-1).dueOn) : 'First check due'],
          ].map(([k, v]) => (
            <div key={k} className="bg-paper py-4 pl-5 pr-4 first:pl-0 max-sm:odd:pl-0">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="mt-1 font-display text-2xl leading-tight">{v}</dd>
            </div>
          ))}
        </dl>

        <SurveyRequest key={plot.code} plot={plot} onChanged={reload} />
        <StakeCompare key={`compare-${plot.code}`} plot={plot} />

        <h3 className="mt-8 font-medium">Photo timeline</h3>
        {plot.surveys.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            No checked photos yet. A volunteer photographs the plot from its marked stakes at every survey visit, and the photos appear here once a coordinator has checked them.
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-ink-2">The same stakes at every visit, so you are always looking at the same patch of mud.</p>
            <ol className="mt-4 space-y-6">
              {[...plot.surveys].reverse().map((s) => (
                <li key={`${s.title}-${s.dueOn}`} className="border-t border-line pt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="font-mono text-xs text-muted">{dayYear(s.dueOn)}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {s.photos.map((ph) => (
                      <figure key={`${ph.stake}-${ph.src}`}>
                        <img src={ph.src} alt={`Stake ${ph.stake} of plot ${plot.code}, ${s.title}`} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />
                        <figcaption className="mt-1 font-mono text-[0.65rem] text-muted">Stake {ph.stake}</figcaption>
                      </figure>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </motion.section>
    </div>
  )
}

/*
  Asking for a photo survey of this plot: what the adopter would like to see, then where the
  request stands (waiting, planned with a date, being checked, done or declined with the reason).
*/
const REQUEST = {
  requested: ['muted', 'Waiting for Saltwater Marina'],
  assigned: ['tide', 'Planned'],
  returned: ['tide', 'Planned'],
  submitted: ['tide', 'Photos being checked'],
  verified: ['leaf', 'Done'],
  declined: ['rust', 'Not possible now'],
}
const shortDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

function SurveyRequest({ plot, onChanged }) {
  const r = plot.request
  const open = r && ['requested', 'assigned', 'returned', 'submitted'].includes(r.status)
  const [writing, setWriting] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialog, confirm] = useConfirm()

  const send = async (e) => {
    e.preventDefault()
    const ok = await confirm({
      title: `Ask for a photo survey of ${plot.code}?`,
      body: 'Saltwater Marina plans a visit, a volunteer photographs the plot from its four marked stakes, and the checked photos come to your timeline. You are told at each step.',
      details: [['You asked', note.trim()]],
      yes: 'Send request',
      no: 'Not yet',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      await api('POST', `/me/plots/${plot.code}/survey-request`, { note })
      setWriting(false)
      setNote('')
      await onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-line bg-paper-2/50 p-4 sm:p-5">
      {r && (open || r.status === 'declined' || r.status === 'verified') ? (
        <div className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Your survey request</p>
            <Pill tone={REQUEST[r.status][0]}>{REQUEST[r.status][1]}</Pill>
          </div>
          <p className="mt-1 text-sm text-ink-2">&ldquo;{r.note}&rdquo;</p>
          <p className="mt-1 text-xs text-muted">
            Asked {formatDate(r.createdAt, { day: 'numeric', month: 'short' })}
            {['assigned', 'returned', 'submitted'].includes(r.status) ? ` · photos due ${shortDay(r.dueOn)}` : ''}
          </p>
          {r.reply ? (
            <p className={`mt-2 border-l-2 pl-3 text-sm ${r.status === 'declined' ? 'border-rust' : 'border-leaf'}`}>
              <span className="font-medium">Saltwater Marina: </span>
              {r.reply}
            </p>
          ) : null}
        </div>
      ) : null}

      {open ? null : writing ? (
        <form onSubmit={send}>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">What would you like to see?</span>
            <textarea
              rows={2}
              maxLength={400}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="For example: how the seedlings near stake 3 are doing after last week's storm."
              className="w-full resize-none rounded-xl border border-line bg-white/70 px-4 py-3 text-[0.95rem] outline-none focus:border-ink"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button size="sm" loading={busy} disabled={note.trim().length < 5}>
              Send request
            </Button>
            <button type="button" onClick={() => setWriting(false)} className="link-grow pb-0.5 text-sm font-medium">
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-ink-2">Want to see how {plot.code} is doing now? Ask for a photo survey, and a volunteer photographs it from its marked stakes.</p>
          <Button size="sm" variant="outline" onClick={() => setWriting(true)}>
            Request a photo survey
          </Button>
        </div>
      )}
      {error ? <p className="mt-2 text-sm text-rust">{error}</p> : null}
      {dialog}
    </section>
  )
}
