import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from '../DashboardShell'
import { Button, Field, Pill, Spinner } from '../ui'
import { useConfirm } from '../ConfirmDialog'
import { api, formatDate } from '../../lib/api'
import { usePlots } from '../../lib/field'
import { STAKES, SURVEY_STATUS, dueDay, dueIn } from '../../lib/surveys'

/*
  Admin: photo surveys. Adopters can ask for one of their plot (Requests): plan a visit with a
  volunteer and a reply to the adopter, or decline it with a reason. Staff can also assign a
  survey themselves. Then check what comes back:
  the four stake photos and the volunteer's notes. Verify it (the photos join the plot's timeline
  and its adopters are emailed) or send it back with what to fix.
*/

const FILTERS = [
  ['requests', 'Requests', (s) => s.status === 'requested'],
  ['check', 'To check', (s) => s.status === 'submitted'],
  ['todo', 'With volunteers', (s) => ['assigned', 'returned'].includes(s.status)],
  ['done', 'Checked', (s) => s.status === 'verified'],
]
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)

export default function SurveysManager({ onChanged }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('check')
  const [assigning, setAssigning] = useState(false)
  const [openId, setOpenId] = useState(null)

  const load = useCallback(async () => {
    try {
      const surveys = (await api('GET', '/admin/surveys')).surveys
      setList((old) => {
        // the first time, open on requests when adopters are waiting for an answer
        if (!old && surveys.some((s) => s.status === 'requested')) setFilter('requests')
        return surveys
      })
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])
  const changed = async () => {
    await load()
    onChanged?.()
  }

  const test = FILTERS.find((f) => f[0] === filter)[2]
  const shown = (list ?? []).filter(test).sort((a, b) => (filter === 'done' ? (a.dueOn < b.dueOn ? 1 : -1) : a.dueOn < b.dueOn ? -1 : 1))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1 rounded-[22px] bg-paper-2 p-1 sm:inline-flex sm:rounded-full" role="tablist" aria-label="Show surveys">
          {FILTERS.map(([k, label, t]) => (
            <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className="relative rounded-full px-4 py-2 text-sm font-medium">
              {filter === k ? <motion.span layoutId="survey-filter" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 420, damping: 34 }} /> : null}
              <span className={`relative ${filter === k ? 'text-paper' : 'text-ink-2'}`}>
                {label} {list ? <span className="ml-1 font-mono text-xs opacity-70">{list.filter(t).length}</span> : null}
              </span>
            </button>
          ))}
        </div>
        {assigning ? null : (
          <Button size="sm" onClick={() => setAssigning(true)}>
            Assign a survey
          </Button>
        )}
      </div>
      {error ? <p className="text-sm text-rust">{error}</p> : null}

      <AnimatePresence initial={false}>
        {assigning ? (
          <motion.div key="assign" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <AssignForm
              onDone={() => {
                setAssigning(false)
                setFilter('todo')
                changed()
              }}
              onCancel={() => setAssigning(false)}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {!list ? (
        <div className="flex justify-center py-16 text-ink-3">
          <Spinner className="h-6 w-6" />
        </div>
      ) : shown.length === 0 ? (
        <p className="py-14 text-center text-sm text-muted">
          {filter === 'requests' ? 'No requests from adopters right now.' : filter === 'check' ? 'Nothing waiting to be checked.' : filter === 'todo' ? 'No surveys out with volunteers. Assign one for the next field visit.' : 'No checked surveys yet.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((s) =>
            s.status === 'requested' ? (
              <RequestRow key={s.id} s={s} onChanged={changed} />
            ) : (
              <SurveyRow key={s.id} s={s} open={openId === s.id} onToggle={() => setOpenId(openId === s.id ? null : s.id)} onChanged={changed} />
            ),
          )}
        </ul>
      )}
    </div>
  )
}

function SurveyRow({ s, open, onToggle, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const [sendingBack, setSendingBack] = useState(false)
  const [dialog, confirm] = useConfirm()
  const late = s.overdue

  const act = async (fn) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      await onChanged()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const verify = async () => {
    const ok = await confirm({
      title: `Verify the ${s.plot.code} survey?`,
      body: "The four photos join the plot's photo timeline, and everyone who adopted the plot gets an email that there are new photos.",
      details: [
        ['Visit', s.title],
        ['By', s.volunteer?.name ?? 'Unknown'],
        ['Photos', `${s.photos.length} of ${STAKES.length} stakes`],
      ],
      yes: 'Verify photos',
    })
    if (ok) act(() => api('POST', `/admin/surveys/${s.id}/verify`))
  }
  const sendBack = async (e) => {
    e.preventDefault()
    const ok = await confirm({
      title: `Send the ${s.plot.code} survey back?`,
      body: `${s.volunteer?.name ?? 'The volunteer'} gets your reason by email and on their dashboard, fixes it and sends it again.`,
      details: [['Reason', reason.trim()]],
      yes: 'Send back',
      no: 'Go back',
      tone: 'danger',
    })
    if (ok) act(() => api('POST', `/admin/surveys/${s.id}/return`, { reason }))
  }
  const remove = async () => {
    const ok = await confirm({ title: `Remove this survey of ${s.plot.code}?`, body: 'Only for a survey assigned by mistake. The volunteer will no longer see it.', yes: 'Remove', no: 'Keep it', tone: 'danger' })
    if (ok) act(() => api('DELETE', `/admin/surveys/${s.id}`))
  }

  return (
    <li className={`overflow-hidden rounded-[20px] border bg-paper ${open ? 'border-ink' : 'border-line'}`}>
      <div className="grid gap-3 p-4 sm:p-5 md:grid-cols-[1.2fr_1fr_0.9fr_auto] md:items-center">
        <div className="min-w-0">
          <p className="font-mono text-sm">{s.plot.code}</p>
          <p className="truncate text-sm text-ink-2">
            {s.title} · {s.plot.site}
          </p>
        </div>
        <div className="min-w-0 text-sm">
          <p className="truncate">{s.volunteer?.name ?? 'No volunteer'}</p>
          <p className="truncate text-xs text-muted">{s.volunteer?.phone}</p>
        </div>
        <div className="text-sm">
          {s.status === 'verified' ? (
            <p className="text-ink-2">Checked {s.checkedAt ? formatDate(s.checkedAt, { day: 'numeric', month: 'short' }) : ''}</p>
          ) : s.status === 'submitted' ? (
            <p className="text-ink-2">Sent {s.submittedAt ? formatDate(s.submittedAt, { day: 'numeric', month: 'short' }) : ''}</p>
          ) : (
            <>
              <p className={late ? 'font-medium text-rust' : 'text-ink-2'}>Due {dueDay(s.dueOn)}</p>
              <p className={`text-xs ${late ? 'text-rust' : 'text-muted'}`}>
                {dueIn(s.dueOn)} · {s.photos.length}/{STAKES.length} photos
              </p>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 md:justify-end">
          <Pill tone={SURVEY_STATUS[s.status][0]}>{s.status === 'assigned' ? 'With volunteer' : SURVEY_STATUS[s.status][1]}</Pill>
          {s.photos.length || s.status !== 'assigned' ? (
            <Button size="sm" variant={open ? 'primary' : 'outline'} onClick={onToggle} aria-expanded={open}>
              {open ? 'Close' : s.status === 'submitted' ? 'Check photos' : 'Open'}
            </Button>
          ) : (
            <button onClick={remove} disabled={busy} className="text-xs text-rust hover:underline">
              Remove
            </button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="border-t border-line bg-paper-2/50 p-4 sm:p-5">
              {s.instructions ? <p className="mb-3 text-sm text-muted">Instructions given: {s.instructions}</p> : null}
              <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {STAKES.map((k) => {
                  const p = s.photos.find((x) => x.stake === k.n)
                  return (
                    <li key={k.n} className="overflow-hidden rounded-2xl border border-line bg-paper">
                      {p ? (
                        <a href={p.src} target="_blank" rel="noreferrer">
                          <img src={p.src} alt={`${s.plot.code}, stake ${k.n}`} className="aspect-[4/3] w-full object-cover" />
                        </a>
                      ) : (
                        <div className="grid aspect-[4/3] place-items-center text-sm text-muted">No photo yet</div>
                      )}
                      <div className="px-3 py-2">
                        <p className="font-mono text-xs">
                          Stake {k.n} · facing {k.word}
                        </p>
                        {p?.note ? <p className="mt-0.5 text-xs text-ink-2">{p.note}</p> : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
              {s.notes ? (
                <p className="mt-4 text-sm">
                  <span className="font-medium">Volunteer&apos;s notes: </span>
                  <span className="text-ink-2">{s.notes}</span>
                </p>
              ) : null}
              {s.status === 'returned' && s.reviewNote ? (
                <p className="mt-3 text-sm">
                  <span className="text-rust">Sent back: </span>
                  {s.reviewNote}
                </p>
              ) : null}

              {s.status === 'submitted' ? (
                sendingBack ? (
                  <form onSubmit={sendBack} className="mt-5 flex flex-wrap gap-2">
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="What to fix, for example: stake 2 photo is blurred, please retake it"
                      aria-label="Why the survey goes back"
                      className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-ink"
                    />
                    <button disabled={busy || reason.trim().length < 5} className="h-10 rounded-full bg-rust px-4 text-sm text-paper disabled:opacity-50">
                      Send back
                    </button>
                    <button type="button" onClick={() => setSendingBack(false)} className="link-grow pb-0.5 text-sm font-medium">
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Button loading={busy} onClick={verify}>
                      Verify photos
                    </Button>
                    <button onClick={() => setSendingBack(true)} className="link-grow pb-0.5 text-sm font-medium text-rust">
                      Send back to fix
                    </button>
                  </div>
                )
              ) : null}
              {error ? <p className="mt-3 text-sm text-rust">{error}</p> : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {dialog}
    </li>
  )
}

// An adopter's request: plan a visit (volunteer, date, a reply to them) or decline it with a reason.
function RequestRow({ s, onChanged }) {
  const [mode, setMode] = useState(null) // 'plan' or 'decline'
  const [volunteers, setVolunteers] = useState(null)
  const [data, setData] = useState({ volunteerId: '', title: 'Photo survey you asked for', dueOn: inDays(5), instructions: '', reply: '' })
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, confirm] = useConfirm()

  useEffect(() => {
    if (mode !== 'plan' || volunteers) return
    api('GET', '/admin/surveys/volunteers')
      .then((d) => setVolunteers(d.volunteers))
      .catch((e) => setMessage(e.message))
  }, [mode, volunteers])

  const run = async (fn) => {
    setBusy(true)
    setErrors({})
    setMessage('')
    try {
      await fn()
      await onChanged()
    } catch (err) {
      setErrors(err.fields ?? (err.field ? { [err.field]: err.message } : {}))
      setMessage(err.message)
      setBusy(false)
    }
  }

  const plan = async (e) => {
    e.preventDefault()
    const v = volunteers?.find((x) => String(x.id) === String(data.volunteerId))
    const ok = await confirm({
      title: `Plan the ${s.plot.code} survey?`,
      body: `${v?.name ?? 'The volunteer'} gets the survey with what the adopter asked to see, and ${s.request.by} is told it is planned.`,
      details: [
        ['Volunteer', v?.name ?? 'Choose one'],
        ['Photos due', dueDay(data.dueOn, true)],
        ...(data.reply.trim() ? [['Reply to adopter', data.reply.trim()]] : []),
      ],
      yes: 'Plan the visit',
    })
    if (ok) run(() => api('POST', `/admin/surveys/${s.id}/accept`, data))
  }
  const decline = async (e) => {
    e.preventDefault()
    const ok = await confirm({
      title: `Decline the request for ${s.plot.code}?`,
      body: `${s.request.by} gets your reason on their dashboard and by email.`,
      details: [['Reason', reason.trim()]],
      yes: 'Decline request',
      no: 'Go back',
      tone: 'danger',
    })
    if (ok) run(() => api('POST', `/admin/surveys/${s.id}/decline`, { reason }))
  }

  const field = 'h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-ink'

  return (
    <li className={`overflow-hidden rounded-[20px] border bg-paper ${mode ? 'border-ink' : 'border-line'}`}>
      <div className="grid gap-3 p-4 sm:p-5 md:grid-cols-[0.8fr_2fr_auto] md:items-center">
        <div>
          <p className="font-mono text-sm">{s.plot.code}</p>
          <p className="text-sm text-ink-2">{s.plot.site}</p>
        </div>
        <div className="min-w-0 text-sm">
          <p className="text-ink">&ldquo;{s.request.note}&rdquo;</p>
          <p className="mt-0.5 text-xs text-muted">
            {s.request.by} · asked {formatDate(s.request.at, { day: 'numeric', month: 'short' })}
          </p>
        </div>
        <div className="flex items-center gap-3 md:justify-end">
          {mode ? null : (
            <>
              <Button size="sm" onClick={() => setMode('plan')}>
                Plan a visit
              </Button>
              <button onClick={() => setMode('decline')} className="link-grow pb-0.5 text-sm font-medium text-rust">
                Decline
              </button>
            </>
          )}
        </div>
      </div>

      {mode === 'plan' ? (
        <form onSubmit={plan} className="grid gap-3 border-t border-line bg-paper-2/50 p-4 sm:grid-cols-2 sm:p-5" noValidate>
          <label className="block">
            <span className="mb-1 block text-xs text-muted">Volunteer</span>
            <select value={data.volunteerId} onChange={(e) => setData((d) => ({ ...d, volunteerId: e.target.value }))} className={`${field} ${errors.volunteerId ? 'border-rust' : 'border-line'}`}>
              <option value="">{volunteers?.length === 0 ? 'No approved volunteers yet' : 'Choose a volunteer'}</option>
              {(volunteers ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.area ? ` · ${v.area}` : ''} · {v.open} open
                </option>
              ))}
            </select>
            {errors.volunteerId ? <span className="mt-1 block text-xs text-rust">{errors.volunteerId}</span> : null}
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted">Photos due by</span>
            <input type="date" value={data.dueOn} onChange={(e) => setData((d) => ({ ...d, dueOn: e.target.value }))} className={`${field} ${errors.dueOn ? 'border-rust' : 'border-line'}`} />
            {errors.dueOn ? <span className="mt-1 block text-xs text-rust">{errors.dueOn}</span> : null}
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted">Name of the visit</span>
            <input value={data.title} onChange={(e) => setData((d) => ({ ...d, title: e.target.value }))} className={`${field} border-line`} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted">Instructions for the volunteer (optional)</span>
            <input value={data.instructions} onChange={(e) => setData((d) => ({ ...d, instructions: e.target.value }))} placeholder="Low tide at 10:00" className={`${field} border-line`} />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs text-muted">Reply to {s.request.by} (optional)</span>
            <input
              value={data.reply}
              onChange={(e) => setData((d) => ({ ...d, reply: e.target.value }))}
              maxLength={400}
              placeholder="For example: we will go at low tide on Saturday"
              className={`${field} border-line`}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button size="sm" loading={busy}>
              Plan the visit
            </Button>
            <button type="button" onClick={() => setMode(null)} className="link-grow pb-0.5 text-sm font-medium">
              Cancel
            </button>
          </div>
        </form>
      ) : mode === 'decline' ? (
        <form onSubmit={decline} className="flex flex-wrap gap-2 border-t border-line bg-paper-2/50 p-4 sm:p-5">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={400}
            placeholder="Why, for example: the next visit to Kaderu is already on 12 December"
            aria-label="Why the request is declined"
            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-ink"
          />
          <button disabled={busy || reason.trim().length < 5} className="h-10 rounded-full bg-rust px-4 text-sm text-paper disabled:opacity-50">
            Decline
          </button>
          <button type="button" onClick={() => setMode(null)} className="link-grow pb-0.5 text-sm font-medium">
            Cancel
          </button>
        </form>
      ) : null}
      {message ? <p className="px-5 pb-4 text-sm text-rust">{message}</p> : null}
      {dialog}
    </li>
  )
}

// Assign a survey: plot, volunteer, a name for the visit, the due date and instructions.
function AssignForm({ onDone, onCancel }) {
  const plots = usePlots()
  const [volunteers, setVolunteers] = useState(null)
  const [data, setData] = useState({ plotId: '', volunteerId: '', title: '', dueOn: inDays(7), instructions: '' })
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api('GET', '/admin/surveys/volunteers')
      .then((d) => setVolunteers(d.volunteers))
      .catch((e) => setMessage(e.message))
  }, [])

  // a name for the visit from how long ago the plot was planted: "Month 3 photo survey"
  const pickPlot = (id) => {
    const p = plots.list?.find((x) => String(x.id) === id)
    const months = p ? Math.max(1, Math.round((new Date(data.dueOn) - new Date(p.plantedOn)) / (30.4 * 86400000))) : null
    setData((d) => ({ ...d, plotId: id, title: d.title && !/^Month \d+ photo survey$/.test(d.title) ? d.title : months ? `Month ${months} photo survey` : '' }))
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    setMessage('')
    try {
      await api('POST', '/admin/surveys', data)
      onDone()
    } catch (err) {
      setErrors(err.fields ?? (err.field ? { [err.field]: err.message } : {}))
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  const select = (err) => `h-12 w-full rounded-xl border bg-white/70 px-3 text-[0.95rem] outline-none focus:border-ink ${err ? 'border-rust' : 'border-line'}`

  return (
    <Panel title="Assign a photo survey" meta="The volunteer gets an email and sees it on their dashboard.">
      <form onSubmit={save} className="grid gap-x-5 sm:grid-cols-2" noValidate>
        <div className="pb-[1.375rem]">
          <label className="mb-1.5 block text-sm font-medium">Plot</label>
          <select value={data.plotId} onChange={(e) => pickPlot(e.target.value)} className={select(errors.plotId)}>
            <option value="">Choose a plot</option>
            {(plots.list ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.site}
                {p.lastSurvey ? ` · last checked ${p.lastSurvey}` : ' · never checked'}
              </option>
            ))}
          </select>
          {errors.plotId ? <p className="pt-1 text-[0.8rem] text-rust">{errors.plotId}</p> : null}
        </div>
        <div className="pb-[1.375rem]">
          <label className="mb-1.5 block text-sm font-medium">Volunteer</label>
          <select value={data.volunteerId} onChange={(e) => setData((d) => ({ ...d, volunteerId: e.target.value }))} className={select(errors.volunteerId)}>
            <option value="">{volunteers?.length === 0 ? 'No approved volunteers yet' : 'Choose a volunteer'}</option>
            {(volunteers ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
                {v.area ? ` · ${v.area}` : ''}
                {v.days.length ? ` · ${v.days.join(' ')}` : ''} · {v.open} open
              </option>
            ))}
          </select>
          {errors.volunteerId ? <p className="pt-1 text-[0.8rem] text-rust">{errors.volunteerId}</p> : null}
        </div>
        <Field label="Name of the visit" value={data.title} onChange={(e) => setData((d) => ({ ...d, title: e.target.value }))} placeholder="Month 3 photo survey" error={errors.title} touched />
        <Field label="Photos due by" type="date" value={data.dueOn} onChange={(e) => setData((d) => ({ ...d, dueOn: e.target.value }))} error={errors.dueOn} touched />
        <label className="block pb-[1.375rem] sm:col-span-2">
          <span className="mb-1.5 block text-sm font-medium">Instructions (optional)</span>
          <textarea
            rows={2}
            maxLength={600}
            value={data.instructions}
            onChange={(e) => setData((d) => ({ ...d, instructions: e.target.value }))}
            placeholder="Low tide is at 10:00. Stake 3 is on the channel side."
            className="w-full resize-none rounded-xl border border-line bg-white/70 px-4 py-3 text-[0.95rem] outline-none focus:border-ink"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" loading={busy}>
            Assign survey
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          {message ? <p className="w-full text-sm text-rust">{message}</p> : null}
        </div>
      </form>
    </Panel>
  )
}

// Overview: surveys waiting for a check, with a way into the Surveys section.
export function SurveysToCheck({ onOpen, className = '' }) {
  const [list, setList] = useState(null)
  useEffect(() => {
    api('GET', '/admin/surveys')
      .then((d) => setList(d.surveys.filter((s) => s.status === 'submitted' || s.overdue)))
      .catch(() => setList([]))
  }, [])
  return (
    <Panel className={className} title="Photo surveys" meta="Waiting for your check, and late ones" action={<button onClick={onOpen} className="link-grow shrink-0 pb-0.5 text-sm font-medium">All surveys</button>}>
      {!list ? (
        <div className="flex justify-center py-6 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">Nothing waiting, and nothing late.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.slice(0, 5).map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <span className="min-w-0">
                <span className="font-mono">{s.plot.code}</span> <span className="text-ink-2">· {s.title}</span>
                <span className="block text-xs text-muted">{s.volunteer?.name}</span>
              </span>
              {s.status === 'submitted' ? (
                <button onClick={onOpen} className="h-8 rounded-full bg-ink px-3.5 text-xs text-paper hover:bg-leaf">
                  Check photos
                </button>
              ) : (
                <span className="text-xs text-rust">{dueIn(s.dueOn)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
