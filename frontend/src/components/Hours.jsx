import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Panel, Stat } from './DashboardShell'
import { Button, LogoMark, Spinner } from './ui'
import { Columns } from './charts'
import { formatDate } from '../lib/api'
import { useMyHours } from '../lib/hours'

/*
  A volunteer's hours, counted from their record (GET /api/me/hours): every drive they were marked
  as there for (its length) and every photo survey a coordinator checked. The Hours page lists all of
  it and prints a certificate; HoursChart is the small monthly chart on the overview.
*/

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const h = (n) => `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${Number(n) === 1 ? 'hour' : 'hours'}`
const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// months of this year up to now
const months = (r) => r.byMonth.slice(0, new Date().getMonth() + 1).map((m) => ({ label: MONTHS[m.month - 1], value: m.hours }))

export function HoursChart({ className = '' }) {
  const { data } = useMyHours()
  return (
    <Panel className={className} title="Hours by month" meta={data ? `${data.record.year}, ${h(data.record.hours)} in all` : 'Counted from your drives and surveys'}>
      {!data ? (
        <div className="flex justify-center py-8 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : data.record.hours === 0 ? (
        <p className="text-sm text-muted">No hours yet. Drives you come to and surveys that are checked are counted here.</p>
      ) : (
        <Columns unit="hours" data={months(data.record)} />
      )}
    </Panel>
  )
}

export function HoursPage() {
  const { data, error } = useMyHours()
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    if (!printing) return
    // let the certificate render, open the print window, and take it away again afterwards
    const t = setTimeout(() => window.print(), 150)
    const done = () => setPrinting(false)
    window.addEventListener('afterprint', done)
    return () => {
      clearTimeout(t)
      window.removeEventListener('afterprint', done)
    }
  }, [printing])

  if (error) return <p className="text-sm text-rust">{error}</p>
  if (!data) {
    return (
      <div className="flex justify-center py-16 text-ink-3">
        <Spinner className="h-6 w-6" />
      </div>
    )
  }
  const r = data.record

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <Stat label="Hours in all" value={r.hours.toLocaleString()} note={data.since ? `Volunteer since ${formatDate(data.since, { month: 'long', year: 'numeric' })}` : 'Counted from your record'} />
        <Stat label="On drives and trips" value={r.tripHours.toLocaleString()} note={`${r.trips} ${r.trips === 1 ? 'trip' : 'trips'} you came to`} />
        <Stat label="On photo surveys" value={r.surveyHours.toLocaleString()} note={`${r.surveys} checked ${r.surveys === 1 ? 'survey' : 'surveys'}`} />
        <Stat label="Plots photographed" value={r.plots} note="Different plots" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Hours by month" meta={`${r.year}`}>
          <Columns unit="hours" data={months(r)} />
        </Panel>
        <Panel title="Your certificate" meta="A record of your hours with Saltwater Marina, to print or save as a PDF.">
          <p className="text-sm text-ink-2">
            It lists your total hours, your drives and your checked photo surveys. In the print window, choose &ldquo;Save as PDF&rdquo; to keep a copy.
          </p>
          <Button className="mt-4" arrow onClick={() => setPrinting(true)} disabled={r.hours === 0}>
            Print certificate
          </Button>
          {r.hours === 0 ? <p className="mt-2 text-xs text-muted">Available once you have some hours.</p> : null}
        </Panel>
      </div>

      <section>
        <h2 className="font-medium">Everything counted</h2>
        <p className="mt-0.5 text-sm text-muted">
          A drive or trip counts its length when the coordinator marks you as there. A photo survey counts {r.surveyHoursEach} hours once it is checked.
        </p>
        {r.entries.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Nothing yet. Join a drive under Trips, or send a photo survey.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {r.entries.map((e, i) => (
              <li key={`${e.date}-${i}`} className="grid gap-1 py-3 text-sm sm:grid-cols-[8rem_1fr_6rem] sm:items-center">
                <span className="font-mono text-xs text-muted">{day(e.date)}</span>
                <span>
                  {e.title} <span className="text-muted">· {e.kind === 'trip' ? 'drive' : 'photo survey'}, {e.place}</span>
                </span>
                <span className="tabular-nums sm:text-right">{h(e.hours)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {printing ? createPortal(<Certificate name={data.name} since={data.since} r={r} />, document.body) : null}
    </div>
  )
}

// The printed page. Only this shows when printing (see #print-sheet in index.css).
function Certificate({ name, since, r }) {
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div id="print-sheet">
      <div className="mx-auto max-w-[180mm] px-[12mm] py-[14mm] text-ink">
        <div className="flex items-center gap-3">
          <LogoMark className="h-10 w-10" />
          <p className="font-display text-2xl">Timar</p>
          <p className="ml-auto font-mono text-xs text-muted">with Saltwater Marina, Rehri Goth, Karachi</p>
        </div>
        <p className="mt-16 font-mono text-xs uppercase tracking-wide text-muted">Certificate of volunteer hours</p>
        <h1 className="mt-3 font-display text-5xl leading-tight">{name}</h1>
        <p className="mt-6 max-w-[140mm] text-lg leading-relaxed">
          gave <strong>{h(r.hours)}</strong> to mangrove restoration on the Karachi coast
          {since ? ` as a Saltwater Marina volunteer since ${formatDate(since, { month: 'long', year: 'numeric' })}` : ''}: {r.trips} plantation{' '}
          {r.trips === 1 ? 'drive' : 'drives'} and {r.surveys} photo {r.surveys === 1 ? 'survey' : 'surveys'} of {r.plots} {r.plots === 1 ? 'plot' : 'plots'}.
        </p>
        <table className="mt-10 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-ink text-left">
              <th className="py-2 font-medium">Date</th>
              <th className="py-2 font-medium">What</th>
              <th className="py-2 text-right font-medium">Hours</th>
            </tr>
          </thead>
          <tbody>
            {r.entries.map((e, i) => (
              <tr key={i} className="border-b border-line">
                <td className="py-1.5 pr-4 font-mono text-xs">{day(e.date)}</td>
                <td className="py-1.5 pr-4">
                  {e.title}, {e.place}
                </td>
                <td className="py-1.5 text-right tabular-nums">{e.hours}</td>
              </tr>
            ))}
            <tr>
              <td />
              <td className="py-2 text-right font-medium">Total</td>
              <td className="py-2 text-right font-medium tabular-nums">{r.hours}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-8 text-xs text-muted">
          Counted from Timar&apos;s records: drives count their length when the coordinator marked the volunteer as there; checked photo surveys count{' '}
          {r.surveyHoursEach} hours each. Issued {today}.
        </p>
      </div>
    </div>
  )
}
