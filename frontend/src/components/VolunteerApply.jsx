import { useState } from 'react'
import { Panel } from './DashboardShell'
import { Button, Field, Pill } from './ui'
import { ChipGroup } from './FormBits'
import { useConfirm } from './ConfirmDialog'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { AREAS, BOAT, DAYS } from '../lib/profileOptions'
import { PHOTOS, src } from '../lib/fieldPhotos'

/*
  The Volunteer tab for visitors and adopters who did not pick volunteer in profile setup: the same
  questions as setup (area, days, boat, emergency number). The request goes to Saltwater Marina; while
  it waits it can be updated, and after a decline a new one can be sent. Once approved, the person
  becomes a volunteer and gets the volunteer dashboard.
*/

export default function VolunteerApply() {
  const { user, setUser } = useAuth()
  const status = user.volunteerStatus // null, 'pending' or 'declined'
  const p = user.profile ?? {}
  const [editing, setEditing] = useState(status !== 'pending')
  const [data, setData] = useState({
    area: status === 'pending' ? (p.area ?? '') : '',
    days: status === 'pending' ? (p.days ?? []) : [],
    boat: status === 'pending' ? (p.boat ?? '') : '',
    emergency: status === 'pending' ? (p.emergency ?? '') : '',
  })
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, confirm] = useConfirm()
  const set = (k, v) => setData((d) => ({ ...d, [k]: v }))
  const toggleDay = (d) => set('days', data.days.includes(d) ? data.days.filter((x) => x !== d) : [...data.days, d])

  const send = async (e) => {
    e.preventDefault()
    const ok = await confirm({
      title: status === 'pending' ? 'Update your volunteer request?' : 'Send your volunteer request?',
      body: 'A Saltwater Marina coordinator reads every request. Once approved, you get field tasks and photo surveys on your dashboard.',
      details: [
        ['Area', data.area || 'Not chosen'],
        ['Days', data.days.join(', ') || 'Not chosen'],
        ['Emergency contact', data.emergency || 'Not given'],
      ],
      yes: status === 'pending' ? 'Update request' : 'Send request',
      no: 'Not yet',
    })
    if (!ok) return
    setBusy(true)
    setErrors({})
    setMessage('')
    try {
      const { user: next } = await api('POST', '/me/volunteer-request', data)
      setUser(next)
      setEditing(false)
    } catch (err) {
      setErrors(err.fields ?? (err.field ? { [err.field]: err.message } : {}))
      setMessage(err.fields ? '' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
      <section className="overflow-hidden rounded-[22px] bg-ink text-paper">
        <img src={src(PHOTOS.wading, 800)} alt={PHOTOS.wading.alt} className="h-48 w-full object-cover" style={{ objectPosition: PHOTOS.wading.focus }} />
        <div className="p-6">
          <p className="font-display text-[1.9rem] leading-tight">Volunteer in the field</p>
          <p className="mt-3 text-paper/80">
            Join plantation drives as crew, and photograph plots from their marked stakes on survey visits. Volunteers go on drives free, and every drive and checked
            survey counts toward your hours certificate.
          </p>
          <ul className="mt-5 space-y-2 text-sm text-paper/85">
            {['Free seat on plantation drives', 'Photo surveys near your area', 'Hours record and certificate'].map((f) => (
              <li key={f} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-leaf-2" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="space-y-5">
        {status === 'pending' ? (
          <Panel title="Your request" meta="Waiting for a coordinator to read it." action={<Pill tone="muted">Waiting for approval</Pill>}>
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              {[
                ['Area', p.area || 'Not given'],
                ['Days', p.days?.length ? p.days.join(', ') : 'Not given'],
                ['On a boat before', p.boat || 'Not given'],
                ['Emergency contact', p.emergency || 'Not given'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted">{k}</dt>
                  <dd className="mt-0.5 font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            {editing ? null : (
              <button onClick={() => setEditing(true)} className="link-grow mt-4 pb-0.5 text-sm font-medium">
                Change the details
              </button>
            )}
          </Panel>
        ) : status === 'declined' ? (
          <p className="rounded-2xl border-l-2 border-rust bg-paper-2 px-4 py-3 text-sm text-ink-2">
            Saltwater Marina could not take on your last request. You can send a new one below, for example with different days or a different area.
          </p>
        ) : null}

        {editing ? (
          <Panel title={status === 'pending' ? 'Change your request' : 'Ask to volunteer'} meta="The same questions as profile setup. You can change them until it is approved.">
            <form onSubmit={send} noValidate>
              <ChipGroup label="Nearest area" options={AREAS} value={data.area ? [data.area] : []} onToggle={(v) => set('area', v)} error={errors.area} />
              <ChipGroup label="Days you are usually free" options={DAYS} value={data.days} onToggle={toggleDay} error={errors.days} mono />
              <ChipGroup label="Have you been out on a boat in the creeks before?" options={BOAT} value={data.boat ? [data.boat] : []} onToggle={(v) => set('boat', v)} error={errors.boat} />
              <Field
                label="Emergency contact number"
                type="tel"
                placeholder="0300 1234567"
                value={data.emergency}
                onChange={(e) => set('emergency', e.target.value)}
                error={errors.emergency}
                touched
                hint="Someone we can call if anything happens out on the water."
                className="max-w-sm"
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={busy} arrow>
                  {status === 'pending' ? 'Update request' : 'Send request'}
                </Button>
                {status === 'pending' ? (
                  <button type="button" onClick={() => setEditing(false)} className="link-grow pb-0.5 text-sm font-medium">
                    Cancel
                  </button>
                ) : null}
              </div>
              {message ? <p className="mt-3 text-sm text-rust">{message}</p> : null}
            </form>
          </Panel>
        ) : null}
      </div>
      {dialog}
    </div>
  )
}
