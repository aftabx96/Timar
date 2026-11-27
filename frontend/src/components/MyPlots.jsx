import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Spinner } from './ui'
import PlotsMap from './PlotsMap'
import { formatDate } from '../lib/api'
import { googleMapsUrl, useList } from '../lib/field'
import { MIN_CORNERS, area, hectares } from '../lib/measure'

/*
  The plots an adopter or company's paid mangroves went into (GET /api/me/plots): a satellite map
  with each plot's pin and outline, and for the chosen plot its figures and a photo timeline built
  from the surveys a coordinator has verified.
*/

const dayYear = (iso) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })

export default function MyPlots() {
  const { list: plots, error } = useList('/me/plots', 'plots')
  const [openId, setOpenId] = useState(null)

  // open the first plot once they load
  useEffect(() => {
    if (plots?.length && openId === null) setOpenId(plots[0].id)
  }, [plots, openId])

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
        <PlotsMap plots={plots} selectedId={plot.id} onSelect={(p) => setOpenId(p.id)} className="h-[380px]" />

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
