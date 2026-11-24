import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from '../DashboardShell'
import { Button, Field, Pill, Spinner } from '../ui'
import { api, formatDate } from '../../lib/api'
import { PLOT_STATUS, googleMapsUrl, usePlots } from '../../lib/field'
import PlotsMap from '../PlotsMap'
import PlotPickerMap from '../PlotPickerMap'

/*
  Admin: the plot registry. A satellite map of the plots, the list, and a detail view per plot with
  its adopters and surveys. Staff add plots after a drive, fix their details, and delete a plot that
  was added by mistake (only while nothing points at it yet).
*/

const SITES = ['Kaderu Island', 'Buddo Island', 'Kairi Creek', 'Rehri Goth', 'Ibrahim Hyderi', 'Keti Bandar']
const SPECIES = ['Avicennia marina', 'Rhizophora mucronata', 'Ceriops tagal', 'Aegiceras corniculatum']

const empty = { code: '', site: SITES[0], location: '', species: SPECIES[0], plantedOn: '', seedlings: '', lat: '', lng: '', boundary: null }
const dayYear = (iso) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })

export default function PlotsManager() {
  const { list: plots, error, reload } = usePlots()
  const [editing, setEditing] = useState(null) // null, 'new' or a plot
  const [openId, setOpenId] = useState(null) // the plot shown in detail

  const total = plots?.reduce((n, p) => n + p.seedlings, 0) ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink-2">{plots ? `${plots.length} plots, ${total.toLocaleString()} seedlings` : 'Loading plots'}</p>
        {editing ? null : (
          <Button size="sm" onClick={() => setEditing('new')}>
            Add a plot
          </Button>
        )}
      </div>

      {error ? <p className="text-sm text-rust">{error}</p> : null}

      <AnimatePresence initial={false}>
        {editing ? (
          <motion.div key="form" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <PlotForm
              plot={editing === 'new' ? null : editing}
              onDone={() => {
                setEditing(null)
                reload()
              }}
              onCancel={() => setEditing(null)}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {plots?.length ? <PlotsMap plots={plots} selectedId={openId} onSelect={(p) => setOpenId(p.id)} /> : null}

      {openId ? (
        <PlotDetail
          key={openId}
          id={openId}
          onClose={() => setOpenId(null)}
          onEdit={(p) => {
            setOpenId(null)
            setEditing(p)
          }}
        />
      ) : null}

      <Panel pad={false}>
        {!plots ? (
          <div className="flex justify-center py-16 text-ink-3">
            <Spinner className="h-6 w-6" />
          </div>
        ) : plots.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted">No plots yet. Add the first one after a drive.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="text-left">
                  {['Plot', 'Location', 'Species', 'Planted', 'Seedlings', 'Adopted', 'Last survey', ''].map((h) => (
                    <th key={h} className="eyebrow pb-3 pr-3 pt-5 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plots.map((p) => (
                  <tr key={p.id} className={`border-t border-line ${p.id === openId ? 'bg-paper-2' : ''}`}>
                    <td className="py-3.5 pr-3">
                      <button onClick={() => setOpenId(p.id)} className="link-grow pb-0.5 font-mono text-xs" aria-label={`Open plot ${p.code}`}>
                        {p.code}
                      </button>
                    </td>
                    <td className="py-3.5 pr-3">
                      {p.site}
                      {p.location ? <span className="text-ink-2">, {p.location}</span> : null}
                    </td>
                    <td className="py-3.5 pr-3 italic text-ink-2">{p.species}</td>
                    <td className="py-3.5 pr-3 text-ink-2">{dayYear(p.plantedOn)}</td>
                    <td className="py-3.5 pr-3 tabular-nums">{p.seedlings.toLocaleString()}</td>
                    <td className="py-3.5 pr-3 tabular-nums text-ink-2">{p.adopted ? p.adopted.toLocaleString() : 'None yet'}</td>
                    <td className="py-3.5 pr-3">
                      {p.lastSurvey ? <span className="block text-ink-2">{dayYear(p.lastSurvey)}</span> : null}
                      <Pill tone={PLOT_STATUS[p.status][0]}>{PLOT_STATUS[p.status][1]}</Pill>
                    </td>
                    <td className="py-3.5 text-right">
                      <button onClick={() => setEditing(p)} className="link-grow pb-0.5 text-sm font-medium">
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}

/* ---------------------------------------------------------------- add or edit */

function PlotForm({ plot, onDone, onCancel }) {
  const [data, setData] = useState(plot ? { ...plot, lat: plot.lat ?? '', lng: plot.lng ?? '', seedlings: String(plot.seedlings) } : empty)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k) => (e) => setData((d) => ({ ...d, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setMessage('')
    const body = { ...data, lat: data.lat === '' ? null : data.lat, lng: data.lng === '' ? null : data.lng }
    try {
      if (plot) await api('PUT', `/admin/plots/${plot.id}`, body)
      else await api('POST', '/admin/plots', body)
      onDone()
    } catch (err) {
      setErrors(err.fields ?? {})
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete plot ${plot.code}? This cannot be undone.`)) return
    setBusy(true)
    try {
      await api('DELETE', `/admin/plots/${plot.id}`)
      onDone()
    } catch (err) {
      setMessage(err.message)
      setBusy(false)
    }
  }

  const select = 'h-12 w-full rounded-xl border border-line bg-white/70 px-3 text-[0.95rem] outline-none focus:border-ink'

  return (
    <Panel title={plot ? `Edit plot ${plot.code}` : 'Add a plot'} meta="The plot code starts with the site letters, like KD for Kaderu Island.">
      <form onSubmit={save} className="grid gap-x-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Plot code" value={data.code} onChange={set('code')} placeholder="KD-032" error={errors.code} touched required />
        <div className="pb-[1.375rem]">
          <label className="mb-1.5 block text-sm font-medium">Site</label>
          <select value={data.site} onChange={set('site')} className={select}>
            {(SITES.includes(data.site) ? SITES : [data.site, ...SITES]).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <Field label="Where on the site" value={data.location} onChange={set('location')} placeholder="north shore" error={errors.location} touched />
        <div className="pb-[1.375rem]">
          <label className="mb-1.5 block text-sm font-medium">Species</label>
          <select value={data.species} onChange={set('species')} className={select}>
            {(SPECIES.includes(data.species) ? SPECIES : [data.species, ...SPECIES]).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <Field label="Planting date" type="date" value={data.plantedOn} onChange={set('plantedOn')} error={errors.plantedOn} touched required />
        <Field label="Seedlings planted" type="number" min="0" value={data.seedlings} onChange={set('seedlings')} error={errors.seedlings} touched required />
        <Field label="Latitude" type="number" step="any" value={data.lat} onChange={set('lat')} placeholder="24.7811" hint="Optional, for the map" error={errors.lat} touched />
        <Field label="Longitude" type="number" step="any" value={data.lng} onChange={set('lng')} placeholder="67.2409" hint="Optional, for the map" error={errors.lng} touched />

        <div className="pb-6 sm:col-span-2 lg:col-span-4">
          <PlotPickerMap lat={data.lat} lng={data.lng} boundary={data.boundary} onChange={(v) => setData((d) => ({ ...d, ...v }))} />
          {errors.boundary ? <p className="mt-1 text-[0.8rem] text-rust">{errors.boundary}</p> : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
          <Button type="submit" loading={busy}>
            {plot ? 'Save changes' : 'Add plot'}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          {plot ? (
            <button type="button" onClick={remove} disabled={busy} className="ml-auto text-sm text-rust hover:underline">
              Delete plot
            </button>
          ) : null}
          {message ? <p className="w-full text-sm text-rust">{message}</p> : null}
        </div>
      </form>
    </Panel>
  )
}

/* ---------------------------------------------------------------- one plot */

const SURVEY_STATUS = {
  assigned: ['muted', 'Assigned'],
  submitted: ['tide', 'Waiting for review'],
  verified: ['leaf', 'Verified'],
  returned: ['rust', 'Returned'],
}
const ADOPTION_STATUS = { paid: ['leaf', 'Paid'], pending: ['muted', 'Waiting for payment'], refunded: ['rust', 'Refunded'] }

function PlotDetail({ id, onClose, onEdit }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api('GET', `/admin/plots/${id}`)
      .then(setData)
      .catch((e) => setError(e.message))
  }, [id])

  if (error) return <p className="text-sm text-rust">{error}</p>
  if (!data) {
    return (
      <div className="flex justify-center py-10 text-ink-3">
        <Spinner className="h-6 w-6" />
      </div>
    )
  }

  const { plot, adoptions, surveys } = data
  const people = new Set(adoptions.map((a) => a.email)).size

  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="border-t border-line pt-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-muted">{plot.lat !== null ? `${plot.lat.toFixed(4)}°N, ${plot.lng.toFixed(4)}°E` : 'No pin yet'}</p>
          <h2 className="mt-1 font-display text-4xl leading-none">{plot.code}</h2>
          <p className="mt-2 text-ink-2">
            {plot.site}
            {plot.location ? `, ${plot.location}` : ''} · <span className="italic">{plot.species}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {plot.lat !== null ? (
            <a href={googleMapsUrl(plot.lat, plot.lng)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-ink/80 transition-colors hover:bg-ink hover:text-paper">
            Open in Google Maps <span aria-hidden="true">↗</span>
          </a>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => onEdit(plot)}>
            Edit plot
          </Button>
          <Button size="sm" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden border-y border-line bg-line sm:grid-cols-4">
        {[
          ['Planted', dayYear(plot.plantedOn)],
          ['Seedlings', plot.seedlings.toLocaleString()],
          ['Adopted', `${plot.adopted.toLocaleString()} by ${people} ${people === 1 ? 'adopter' : 'adopters'}`],
          ['Last survey', plot.lastSurvey ? dayYear(plot.lastSurvey) : 'None yet'],
        ].map(([k, v]) => (
          <div key={k} className="bg-paper py-4 pl-5 pr-4 first:pl-0 max-sm:odd:pl-0">
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="mt-1 font-display text-2xl leading-tight">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid gap-10 xl:grid-cols-[1fr_1.6fr]">
        <div>
          <h3 className="font-medium">Adopters</h3>
          {adoptions.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nobody has adopted mangroves in this plot yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {adoptions.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {a.name}
                      {a.role === 'company' ? <span className="ml-2 font-mono text-[0.68rem] text-muted">company</span> : null}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {a.quantity.toLocaleString()} mangroves · {dayYear(a.createdAt)}
                    </p>
                  </div>
                  <Pill tone={ADOPTION_STATUS[a.status][0]}>{ADOPTION_STATUS[a.status][1]}</Pill>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-medium">Surveys</h3>
          {surveys.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No surveys yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {surveys.map((s) => (
                <li key={s.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{s.title}</p>
                      <p className="text-xs text-muted">
                        {dayYear(s.dueOn)} · {s.volunteer ?? 'Not assigned'}
                      </p>
                    </div>
                    <Pill tone={SURVEY_STATUS[s.status][0]}>{SURVEY_STATUS[s.status][1]}</Pill>
                  </div>
                  {s.photos.length ? (
                    <div className="mt-3 grid grid-cols-4 gap-2">
                      {s.photos.map((ph) => (
                        <figure key={`${ph.stake}-${ph.src}`}>
                          <img src={ph.src} alt={`Stake ${ph.stake}, ${s.title}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                          <figcaption className="mt-1 font-mono text-[0.65rem] text-muted">Stake {ph.stake}</figcaption>
                        </figure>
                      ))}
                    </div>
                  ) : null}
                  {s.notes ? <p className="mt-2 text-sm text-ink-2">{s.notes}</p> : null}
                  {s.reviewNote ? <p className="mt-1 text-sm text-rust">Returned: {s.reviewNote}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </motion.section>
  )
}
