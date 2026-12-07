import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Avatar, Button, Field } from './ui'
import { ChipGroup, InterestPicker, Toggle } from './FormBits'
import { api, formatDate, readImage } from '../lib/api'
import { useAuth } from '../lib/auth'
import { AREAS, BOAT, DAYS, INDUSTRIES, INTERESTS, SIZES } from '../lib/profileOptions'

/*
  The signed in person's own profile: photo, name, phone, a line about them, the details of their
  kind of account (city and interests, company details, or field details for volunteers), which
  emails they get, and their password. The role and the email address are set elsewhere.
*/

const ROLE = { volunteer: 'Volunteer', company: 'Company account', coordinator: 'Field coordinator', admin: 'Saltwater Marina admin' }

const detailsOf = (user) => {
  const p = user.profile ?? {}
  if (user.role === 'visitor') return { city: p.city ?? '', interests: p.interests ?? [] }
  if (user.role === 'company') return { company: p.company ?? '', designation: p.designation ?? '', industry: p.industry ?? '', size: p.size ?? '' }
  if (user.role === 'volunteer') return { area: p.area ?? '', days: p.days ?? [], boat: p.boat ?? '', emergency: p.emergency ?? '' }
  return {}
}

const formOf = (user) => ({
  name: user.name,
  phone: user.phone,
  bio: user.profile?.bio ?? '',
  notify: user.profile?.notify ?? { surveys: true, trips: true, news: false },
  details: detailsOf(user),
})

export default function ProfilePage() {
  const { user, setUser } = useAuth()
  const [form, setForm] = useState(() => formOf(user))
  const [photo, setPhoto] = useState(undefined) // undefined: keep, '': remove, data URL: new photo
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState({ busy: false, saved: false, error: '' })

  const shownPhoto = photo === undefined ? user.profile?.photo : photo || null
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setStatus((s) => ({ ...s, saved: false }))
  }
  const setDetail = (k, v) => set('details', { ...form.details, [k]: v })
  const toggleDetail = (k, v) => setDetail(k, form.details[k].includes(v) ? form.details[k].filter((x) => x !== v) : [...form.details[k], v])
  const changed = photo !== undefined || JSON.stringify(form) !== JSON.stringify(formOf(user))

  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setPhoto(await readImage(file, { maxSide: 512 }))
      setErrors((x) => ({ ...x, photo: '' }))
    } catch (err) {
      setErrors((x) => ({ ...x, photo: err.message }))
    }
  }

  const save = async (e) => {
    e.preventDefault()
    setStatus({ busy: true, saved: false, error: '' })
    setErrors({})
    try {
      const { user: next } = await api('PUT', '/me/account', { ...form, photo })
      setUser(next)
      setForm(formOf(next))
      setPhoto(undefined)
      setStatus({ busy: false, saved: true, error: '' })
    } catch (err) {
      setErrors(err.fields ?? {})
      setStatus({ busy: false, saved: false, error: err.message })
    }
  }

  const undo = () => {
    setForm(formOf(user))
    setPhoto(undefined)
    setErrors({})
    setStatus({ busy: false, saved: false, error: '' })
  }

  const who = user.role === 'company' && user.profile?.company ? user.profile.company : user.name

  return (
    <div className="grid gap-10 xl:grid-cols-[17rem_1fr]">
      {/* who this is */}
      <aside className="xl:sticky xl:top-24 xl:self-start">
        <div className="flex items-center gap-5 xl:block">
          <motion.div key={shownPhoto ?? 'none'} initial={{ scale: 0.9 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
            <Avatar name={who} src={shownPhoto} className="h-24 w-24 text-2xl xl:h-32 xl:w-32 xl:text-3xl" />
          </motion.div>
          <div className="xl:mt-5">
            <p className="font-display text-2xl leading-tight">{user.name}</p>
            {user.role === 'visitor' && !user.adopted ? null : (
              <p className="mt-1 text-sm text-ink-2">{user.role === 'visitor' ? 'Mangrove adopter' : ROLE[user.role]}</p>
            )}
            <p className="mt-1 font-mono text-xs text-muted">Member since {formatDate(user.createdAt, { month: 'long', year: 'numeric' })}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <label className="cursor-pointer rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper transition-transform active:scale-95">
            {shownPhoto ? 'Change photo' : 'Add a photo'}
            <input type="file" accept="image/*" className="sr-only" onChange={onPhoto} />
          </label>
          {shownPhoto ? (
            <button type="button" onClick={() => setPhoto('')} className="rounded-full px-4 py-2 text-sm text-ink-2 ring-1 ring-line hover:ring-ink/50">
              Remove
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-muted">{photo !== undefined ? 'Save to keep this photo.' : 'Any photo; it is made small before saving.'}</p>
        {errors.photo ? <p className="mt-2 text-sm text-rust">{errors.photo}</p> : null}
      </aside>

      <div className="min-w-0 space-y-10">
        <form onSubmit={save} noValidate className="space-y-10 [&>div:last-child]:!mt-6">
          <Section title="Your details" sub="Shown to Saltwater Marina staff and, for volunteers, on the field roster.">
            <div className="grid gap-x-5 md:grid-cols-2">
              <Field label="Full name" value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} touched autoComplete="name" />
              <Field label="Phone" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} touched autoComplete="tel" placeholder="0300 1234567" />
              <Field
                label="Email"
                value={user.email}
                disabled
                readOnly
                hint="This is how you sign in. To change it, ask Saltwater Marina."
                className="md:col-span-2 [&_input]:cursor-not-allowed [&_input]:text-ink-2"
              />
            </div>
            <label htmlFor="bio" className="mb-1.5 mt-2 block text-sm font-medium">
              About you
            </label>
            <textarea
              id="bio"
              rows={2}
              maxLength={160}
              value={form.bio}
              onChange={(e) => set('bio', e.target.value)}
              placeholder="Marine biology student, out in the creeks most weekends."
              className={`w-full resize-none rounded-xl border bg-white/70 px-4 py-3 text-[0.95rem] outline-none transition-[border-color,box-shadow] focus:bg-white focus:shadow-[0_0_0_4px_var(--color-tide-pale)] ${errors.bio ? 'border-rust' : 'border-line focus:border-ink'}`}
            />
            <div className="mt-1 flex justify-between gap-4 text-xs">
              <span className="text-rust">{errors.bio}</span>
              <span className="font-mono text-muted">{form.bio.length}/160</span>
            </div>
          </Section>

          {user.role === 'visitor' ? (
            <Section title="Where you are and what you like" sub="Helps us tell you about drives and trips near you.">
              <Field label="City" value={form.details.city} onChange={(e) => setDetail('city', e.target.value)} error={errors.city} touched className="md:max-w-sm" />
              <InterestPicker label="What are you interested in?" options={INTERESTS} value={form.details.interests} onChange={(v) => setDetail('interests', v)} error={errors.interests} />
            </Section>
          ) : null}

          {user.role === 'company' ? (
            <Section title="Company" sub="Printed on your plot certificates and impact reports.">
              <div className="grid gap-x-5 md:grid-cols-2">
                <Field label="Company name" value={form.details.company} onChange={(e) => setDetail('company', e.target.value)} error={errors.company} touched />
                <Field label="Your designation" placeholder="CSR manager" value={form.details.designation} onChange={(e) => setDetail('designation', e.target.value)} error={errors.designation} touched />
              </div>
              <ChipGroup label="Industry" options={INDUSTRIES} value={form.details.industry ? [form.details.industry] : []} onToggle={(v) => setDetail('industry', v)} error={errors.industry} />
              <ChipGroup label="Number of employees" options={SIZES} value={form.details.size ? [form.details.size] : []} onToggle={(v) => setDetail('size', v)} error={errors.size} mono />
            </Section>
          ) : null}

          {user.role === 'volunteer' ? (
            <Section title="Field details" sub="Coordinators use these to plan drives and survey visits.">
              <ChipGroup label="Nearest area" options={AREAS} value={form.details.area ? [form.details.area] : []} onToggle={(v) => setDetail('area', v)} error={errors.area} />
              <ChipGroup label="Days you are usually free" options={DAYS} value={form.details.days} onToggle={(v) => toggleDetail('days', v)} error={errors.days} mono />
              <ChipGroup label="Have you been out on a boat in the creeks before?" options={BOAT} value={form.details.boat ? [form.details.boat] : []} onToggle={(v) => setDetail('boat', v)} error={errors.boat} />
              <Field
                label="Emergency contact number"
                type="tel"
                placeholder="0300 1234567"
                value={form.details.emergency}
                onChange={(e) => setDetail('emergency', e.target.value)}
                error={errors.emergency}
                touched
                hint="Someone we can call if anything happens out on the water."
                className="md:max-w-sm"
              />
            </Section>
          ) : null}

          <Section title="Emails from Timar" sub="Sign in codes and payment emails always come; these are the rest.">
            <div className="divide-y divide-line rounded-2xl border border-line">
              {[
                ['surveys', user.role === 'volunteer' ? 'New field tasks assigned to me' : 'New photos and survey results for my plots'],
                ['trips', 'Trip confirmations and changes'],
                ['news', 'Articles and monthly updates'],
              ].map(([k, label]) => (
                <Toggle key={k} label={label} on={form.notify[k]} onChange={(v) => set('notify', { ...form.notify, [k]: v })} />
              ))}
            </div>
          </Section>

          {/* save bar: stays in view at the bottom while there are changes */}
          <div className={`-mx-2 rounded-2xl px-2 py-3 ${changed ? 'sticky bottom-20 z-10 bg-paper/95 shadow-[0_-1px_0_var(--color-line)] backdrop-blur lg:bottom-4' : ''}`}>
            <div className="flex flex-wrap items-center gap-4">
              <Button loading={status.busy} disabled={!changed}>
                Save changes
              </Button>
              {changed ? (
                <button type="button" onClick={undo} className="link-grow pb-0.5 text-sm font-medium">
                  Undo changes
                </button>
              ) : null}
              <AnimatePresence>
                {status.saved && !changed ? (
                  <motion.p initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="text-sm text-leaf" role="status">
                    Saved. Your profile is up to date.
                  </motion.p>
                ) : null}
              </AnimatePresence>
            </div>
            {status.error ? (
              <p className="mt-3 text-sm text-rust" role="alert">
                {status.error}
              </p>
            ) : null}
          </div>
        </form>

        <PasswordForm />
      </div>
    </div>
  )
}

function Section({ title, sub, children }) {
  return (
    <section className="border-t border-line pt-6">
      <h2 className="font-medium">{title}</h2>
      {sub ? <p className="mt-0.5 text-sm text-muted">{sub}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  )
}

function PasswordForm() {
  const [form, setForm] = useState({ current: '', password: '' })
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState({ busy: false, done: false, error: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setErrors({})
    setStatus({ busy: true, done: false, error: '' })
    try {
      await api('PUT', '/me/password', form)
      setForm({ current: '', password: '' })
      setStatus({ busy: false, done: true, error: '' })
    } catch (err) {
      setErrors(err.fields ?? (err.field ? { [err.field]: err.message } : {}))
      setStatus({ busy: false, done: false, error: err.field || err.fields ? '' : err.message })
    }
  }

  const eye = (
    <button type="button" onClick={() => setShow((v) => !v)} className="rounded-full px-3 py-1 text-xs font-medium text-ink-2 hover:text-ink">
      {show ? 'Hide' : 'Show'}
    </button>
  )

  return (
    <form onSubmit={save} noValidate>
      <Section title="Password" sub="At least 8 characters, with letters and numbers. You stay signed in on this device.">
        <div className="grid gap-x-5 md:grid-cols-2">
          <Field label="Current password" type={show ? 'text' : 'password'} value={form.current} onChange={set('current')} error={errors.current} touched autoComplete="current-password" right={eye} />
          <Field label="New password" type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} error={errors.password} touched autoComplete="new-password" />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="outline" loading={status.busy} disabled={!form.current || !form.password}>
            Change password
          </Button>
          {status.done ? (
            <p className="text-sm text-leaf" role="status">
              Password changed. Use the new one next time you sign in.
            </p>
          ) : null}
        </div>
        {status.error ? <p className="mt-3 text-sm text-rust">{status.error}</p> : null}
      </Section>
    </form>
  )
}
