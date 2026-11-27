import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from '../DashboardShell'
import { Button, Field, Pill, Spinner } from '../ui'
import { api, formatDate } from '../../lib/api'
import { PLOT_STATUS, googleMapsUrl, usePlots } from '../../lib/field'
import PlotsMap from '../PlotsMap'
import PlotPickerMap from '../PlotPickerMap'
import { useConfirm } from '../ConfirmDialog'

/*
  Admin: the plot registry. A satellite map of the plots, the list, and a detail view per plot with
  its adopters and surveys. Staff add plots after a drive, fix their details, and delete a plot that
  was added by mistake (only while nothing points at it yet).
  forAdoption: opened from Adoptions to make a new plot for one paid adoption. The form starts with
  its seedlings, and saving gives the plot to that adoption.
  Plot codes are given by the server from the site (KD-032 on Kaderu Island and so on); the form
  only shows the code the new plot will get.
*/

const SITES = ['Kaderu Island', 'Buddo Island', 'Kairi Creek', 'Rehri Goth', 'Ibrahim Hyderi', 'Keti Bandar']
const SPECIES = ['Avicennia marina', 'Rhizophora mucronata', 'Ceriops tagal', 'Aegiceras corniculatum']

const empty = { code: '', site: SITES[0], location: '', species: SPECIES[0], plantedOn: '', seedlings: '', lat: '', lng: '', boundary: null }
const dayYear = (iso) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })
export default function PlotsManager({ forAdoption, onForDone, onForCancel }) {
  const { list: plots, error, reload } = usePlots()
  const [editing, setEditing] = useState(forAdoption ? 'new' : null) // null, 'new' or a plot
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
        {/* a plot made for an adoption waits for the list, so its suggested code is really free */}
        {editing && (!forAdoption || plots) ? (
          <motion.div key="form" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <PlotForm
              plot={editing === 'new' ? null : editing}
              plots={plots ?? []}
              forAdoption={editing === 'new' ? forAdoption : null}
              onDone={(made) => {
                setEditing(null)
                reload()
                if (forAdoption && made) onForDone?.(made)
              }}
              onCancel={() => {
                setEditing(null)
                if (forAdoption) onForCancel?.()
              }}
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
                  {['Plot', 'Location', 'Species', 'Planted', 'Seedlings', 'Given to', 'Last survey', ''].map((h) => (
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
                    <td className="py-3.5 pr-3 text-ink-2">{p.adopter ?? 'Free'}</td>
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

function PlotForm({ plot, plots, forAdoption, onDone, onCancel }) {
  const [data, setData] = useState(() =>
    plot
      ? { ...plot, lat: plot.lat ?? '', lng: plot.lng ?? '', seedlings: String(plot.seedlings) }
      : forAdoption
        ? { ...empty, seedlings: String(forAdoption.quantity), plantedOn: new Date().toISOString().slice(0, 10) }
        : empty,
  )
  const [note, setNote] = useState('')
  // a new plot: the code it will get on the chosen site, asked from the server
  const [nextCode, setNextCode] = useState('')
  useEffect(() => {
    if (plot) return
    let current = true
    setNextCode('')
    api('GET', `/admin/plots/next-code?site=${encodeURIComponent(data.site)}`)
      .then((r) => current && setNextCode(r.code))
      .catch(() => current && setNextCode(''))
    return () => {
      current = false
    }
  }, [plot, data.site, plots.length])
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, confirm] = useConfirm()

  const set = (k) => (e) => setData((d) => ({ ...d, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setMessage('')
    const body = { ...data, lat: data.lat === '' ? null : data.lat, lng: data.lng === '' ? null : data.lng }
    let made = null
    try {
      if (plot) await api('PUT', `/admin/plots/${plot.id}`, body)
      else made = (await api('POST', '/admin/plots', body)).plot
    } catch (err) {
      setErrors(err.fields ?? {})
      setMessage(err.message)
      setBusy(false)
      return
    }
    // made for an adoption: give it the new plot straight away, and the adopter is told
    if (made && forAdoption) {
      try {
        await api('PUT', `/admin/adoptions/${forAdoption.id}/plot`, { plot: made.code, note })
      } catch (err) {
        setMessage(`Plot ${made.code} was saved, but could not be given to ${forAdoption.reference}: ${err.message} Choose it under Adoptions instead.`)
        setBusy(false)
        return
      }
    }
    setBusy(false)
    onDone(made)
  }

  const remove = async () => {
    const ok = await confirm({
      title: `Delete plot ${plot.code}?`,
      body: 'The plot, its pin and its outline are removed for good. Plots with adoptions or surveys cannot be deleted.',
      yes: 'Delete plot',
      no: 'Keep it',
      tone: 'danger',
    })
    if (!ok) return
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
    <Panel
      title={plot ? `Edit plot ${plot.code}` : forAdoption ? `New plot for ${forAdoption.user.name}` : 'Add a plot'}
      meta="The plot code is given from the site, like KD-032 for a new plot on Kaderu Island."
    >
      {forAdoption ? (
        <div className="mb-6 rounded-2xl bg-tide-pale px-4 py-3 text-sm">
          <p>
            For <span className="font-medium">{forAdoption.user.name}</span>, adoption <span className="font-mono">{forAdoption.reference}</span>,{' '}
            {forAdoption.quantity.toLocaleString()} mangroves. When you save, this plot is theirs and they get an email and a notice on their dashboard.
          </p>
          <label className="mt-3 block">
            <span className="mb-1 block text-xs text-ink-2">Note to the adopter (optional)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="For example: planted on the 5 December drive, near the channel mouth"
              className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-ink"
            />
          </label>
        </div>
      ) : null}
      <form onSubmit={save} className="grid gap-x-5 sm:grid-cols-2 lg:grid-cols-4">
        {/* the code is never typed: the server numbers plots by site */}
        <div className="pb-[1.375rem]">
          <p className="mb-1.5 text-sm font-medium">Plot code</p>
          <p className="flex h-12 items-center rounded-xl border border-dashed border-line bg-paper-2/60 px-4 font-mono text-[0.95rem]">
            {plot ? plot.code : nextCode || '...'}
          </p>
          <p className="pt-1 text-[0.8rem] text-muted">{plot ? 'Plot codes do not change.' : 'Set from the site, the next free number.'}</p>
        </div>
        <div className="pb-[1.375rem]">
          <label className="mb-1.5 block text-sm font-medium">Site</label>
          <select
            value={data.site}
            onChange={set('site')}
            className={select}
          >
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
            {plot ? 'Save changes' : forAdoption ? `Add plot and give it to ${forAdoption.user.name.split(' ')[0]}` : 'Add plot'}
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
      {dialog}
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
          ['Given to', plot.adopter ?? 'Free'],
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
          <h3 className="font-medium">Adopter</h3>
          {adoptions.length === 0 ? (
            <p className="mt-3 text-sm text-muted">This plot is free. Give it to a paid adoption under Adoptions.</p>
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
