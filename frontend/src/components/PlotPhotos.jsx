import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from './DashboardShell'
import { Spinner } from './ui'
import { useList } from '../lib/field'

/*
  Adopter overview panels from the checked photo surveys of their own plots (GET /api/me/plots):
  the newest visit's stake photos, and every checked visit so far. Only verified surveys reach
  adopters, so nothing unchecked shows here.
*/

const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// every checked visit across the person's plots, newest first
const visitsOf = (plots) =>
  (plots ?? [])
    .flatMap((p) => p.surveys.map((s) => ({ ...s, code: p.code, site: p.site })))
    .sort((a, b) => (a.dueOn < b.dueOn ? 1 : -1))

export function LatestPlotPhotos({ onOpen, className = '' }) {
  const { list } = useList('/me/plots', 'plots')
  const [open, setOpen] = useState(null)
  const latest = visitsOf(list)[0]
  return (
    <Panel
      className={className}
      title={latest ? `Latest photos, ${latest.code}` : 'Photo timeline'}
      meta={latest ? `${latest.title}, ${day(latest.dueOn)}. Taken from the same marked stakes at every visit.` : 'Photos from each survey visit appear here once a coordinator checks them.'}
      action={onOpen ? <button onClick={() => onOpen(latest?.code)} className="link-grow shrink-0 pb-0.5 text-sm font-medium">Full timeline</button> : null}
    >
      {!list ? (
        <div className="flex justify-center py-8 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : !latest ? (
        <p className="text-sm text-muted">
          {list.length ? 'No checked survey yet. The first one usually comes about a month after planting.' : 'Your plot appears here once your mangroves are planted.'}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {latest.photos
            .slice()
            .sort((a, b) => a.stake - b.stake)
            .map((p) => (
              <li key={p.stake}>
                <motion.button layoutId={`latest-${p.stake}`} onClick={() => setOpen(p)} className="block w-full overflow-hidden rounded-2xl border border-line text-left">
                  <img src={p.src} alt={`${latest.code}, stake ${p.stake}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                </motion.button>
                <p className="mt-1 font-mono text-xs text-muted">stake {p.stake}</p>
              </li>
            ))}
        </ul>
      )}
      <AnimatePresence>
        {open ? (
          <motion.div className="fixed inset-0 z-[900] grid place-items-center bg-ink/70 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            <motion.img layoutId={`latest-${open.stake}`} src={open.src} alt={`Stake ${open.stake}`} className="max-h-[85vh] max-w-full rounded-2xl" />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Panel>
  )
}

export function PlotVisits({ className = '' }) {
  const { list } = useList('/me/plots', 'plots')
  const visits = visitsOf(list)
  return (
    <Panel className={className} title="Survey visits" meta="Every checked visit to your plots, newest first.">
      {!list ? (
        <div className="flex justify-center py-8 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : visits.length === 0 ? (
        <p className="text-sm text-muted">No checked visits yet.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-line pl-5">
          {visits.slice(0, 6).map((v) => (
            <li key={`${v.code}-${v.dueOn}-${v.title}`} className="relative">
              <span className="absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full bg-leaf ring-4 ring-paper" />
              <p className="font-mono text-xs text-muted">{day(v.dueOn)}</p>
              <p className="text-sm">
                <span className="font-medium">{v.title}</span> <span className="text-ink-2">· {v.code}, {v.site}</span>
              </p>
              <p className="text-xs text-muted">{v.photos.length} stake photos, checked</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
