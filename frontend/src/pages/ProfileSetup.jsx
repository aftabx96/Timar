import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Avatar, Button, Field, Logo } from '../components/ui'
import { useAuth } from '../lib/auth'
import { PHOTOS, src, srcSet } from '../lib/fieldPhotos'
import { readImage } from '../lib/api'
import { INTERESTS } from '../lib/profileOptions'
import Sapling from '../components/Sapling'
import { InterestPicker, Toggle } from '../components/FormBits'

/*
  Profile setup, right after a new account is verified. Everyone starts as a visitor: they can book
  trips and adopt straight away. Volunteering (Volunteer tab) and company accounts (For companies tab)
  are asked for later from the dashboard, so setup only collects the basics.
*/

const STEPS = ['Where you are', 'Photo and updates', 'Check and finish']
// one field photo per step for the panel on the right
const STEP_PHOTOS = [PHOTOS.creekBoatTall, PHOTOS.propagules, PHOTOS.seedlingStump]

const ease = [0.22, 1, 0.36, 1]

export default function ProfileSetup() {
  const { user, completeProfile, logout } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [busy, setBusy] = useState(false)
  const [touched, setTouched] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [data, setData] = useState({
    city: 'Karachi',
    interests: [],
    bio: '',
    photo: '',
    notify: { surveys: true, trips: true, news: false },
  })

  const set = (k, v) => setData((d) => ({ ...d, [k]: v }))

  const errors = step === 0 && data.city.trim().length < 2 ? { city: 'Enter the city you live in.' } : {}

  const go = (n) => {
    setDir(n > step ? 1 : -1)
    setTouched(false)
    setStep(n)
  }
  const next = () => {
    setTouched(true)
    if (Object.keys(errors).length) return
    go(step + 1)
  }

  const finish = async () => {
    setBusy(true)
    setSaveError('')
    try {
      await completeProfile({ bio: data.bio, photo: data.photo, notify: data.notify, details: { city: data.city, interests: data.interests } })
      navigate('/dashboard', { replace: true })
    } catch (e) {
      setSaveError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // any size of photo: the browser shrinks it to a small square-ish avatar before it is saved
  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      set('photo', await readImage(file, { maxSide: 512 }))
      setPhotoError('')
    } catch (err) {
      setPhotoError(err.message)
    }
  }

  const panelPhoto = STEP_PHOTOS[step]

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(420px,0.8fr)]">
      <div className="flex min-w-0 flex-col px-5 py-6 sm:px-10 lg:px-16 xl:px-24">
        <header className="flex items-center justify-between">
          <Logo />
          <button
            onClick={() => {
              navigate('/')
              logout()
            }}
            className="link-grow pb-0.5 text-sm text-ink-2"
          >
            Sign out
          </button>
        </header>

        {/* progress: a sapling that grows with each step; finished steps can be clicked to go back */}
        <div className="mt-8 flex max-w-[560px] items-end gap-6 lg:mt-10">
          <Sapling stage={step} className="w-20 shrink-0 sm:w-24" />
          <ol className="grid flex-1 grid-cols-3 pb-1" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} className="relative">
                {i < STEPS.length - 1 ? (
                  <span className="absolute left-5 right-1 top-[7px] h-0.5 bg-line" aria-hidden="true">
                    <motion.span className="block h-full origin-left bg-leaf" initial={false} animate={{ scaleX: i < step ? 1 : 0 }} transition={{ duration: 0.7, ease }} />
                  </span>
                ) : null}
                <button disabled={i > step} onClick={() => go(i)} aria-label={s} className="group block w-full text-left disabled:cursor-default" aria-current={i === step ? 'step' : undefined}>
                  <span className={`block h-4 w-4 rounded-full border-2 transition-colors delay-300 ${i <= step ? 'border-leaf bg-leaf' : 'border-line bg-paper'}`} />
                  <span className={`mt-2 block pr-2 text-xs transition-colors max-sm:sr-only ${i === step ? 'font-medium text-ink' : i < step ? 'text-ink-2 group-hover:text-ink' : 'text-muted'}`}>{s}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <main className="w-full max-w-[560px] flex-1 py-10 lg:py-12">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.section
              key={step}
              custom={dir}
              initial={{ x: dir * 32, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: dir * -32, opacity: 0 }}
              transition={{ duration: 0.35, ease }}
            >
              {step === 0 ? (
                <>
                  <Heading title={`Welcome, ${user?.name?.split(' ')[0] || 'friend'}. Where are you based?`} sub="So we can suggest trips and plots close to you. It takes under a minute." />
                  <div className="mt-8">
                    <Field label="City" value={data.city} onChange={(e) => set('city', e.target.value)} error={errors.city} touched={touched} />
                    <InterestPicker label="What are you interested in?" options={INTERESTS} value={data.interests} onChange={(v) => set('interests', v)} />
                  </div>
                </>
              ) : null}

              {step === 1 ? (
                <>
                  <Heading title="A photo and how we reach you" sub="Both are optional. Your photo shows next to your name on Timar." />

                  {/* the whole circle is the upload button */}
                  <div className="mt-8 flex items-center gap-6">
                    <label className="group relative block cursor-pointer rounded-full focus-within:ring-2 focus-within:ring-ink focus-within:ring-offset-4 focus-within:ring-offset-paper">
                      <motion.span key={data.photo} className="block" initial={{ scale: 0.85 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
                        <Avatar name={user?.name} src={data.photo} className="h-28 w-28 text-2xl" />
                      </motion.span>
                      <span className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-paper text-ink ring-1 ring-line transition-transform duration-300 group-hover:scale-110">
                        <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 7h3l1.5-2h5L14 7h3v9H3z M10 13.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
                        </svg>
                      </span>
                      <input type="file" accept="image/*" className="sr-only" onChange={onPhoto} aria-label={data.photo ? 'Change photo' : 'Upload photo'} />
                    </label>
                    <div>
                      <p className="font-medium">{data.photo ? 'Looking good.' : 'Add a photo of you'}</p>
                      <p className="mt-1 text-sm text-muted">{data.photo ? 'Tap the circle to pick another.' : 'Any size, we shrink it for you.'}</p>
                      {data.photo ? (
                        <button onClick={() => set('photo', '')} className="link-grow mt-2 pb-0.5 text-sm text-ink-2">
                          Remove photo
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {photoError ? (
                    <p className="mt-3 text-sm text-rust" role="alert">
                      {photoError}
                    </p>
                  ) : null}
                  <div className="mt-10">
                    <label htmlFor="bio" className="mb-1.5 block text-sm font-medium">
                      A line about you
                    </label>
                    <textarea
                      id="bio"
                      rows={3}
                      maxLength={160}
                      value={data.bio}
                      onChange={(e) => set('bio', e.target.value)}
                      placeholder="Marine biology student, out in the creeks most weekends."
                      className="w-full resize-none rounded-xl border border-line bg-white/70 px-4 py-3 text-[0.95rem] outline-none transition-[border-color,box-shadow] focus:border-ink focus:bg-white focus:shadow-[0_0_0_4px_var(--color-tide-pale)]"
                    />
                    <p className="mt-1 text-right text-xs tabular-nums text-muted">{data.bio.length}/160</p>
                  </div>

                  <p className="mt-6 text-sm font-medium">Email me about</p>
                  <div className="mt-3 divide-y divide-line rounded-2xl border border-line">
                    {[
                      ['surveys', 'New photos and survey results for plots I adopt'],
                      ['trips', 'Trip confirmations and changes'],
                      ['news', 'Articles and monthly updates'],
                    ].map(([k, label]) => (
                      <Toggle key={k} label={label} on={data.notify[k]} onChange={(v) => set('notify', { ...data.notify, [k]: v })} />
                    ))}
                  </div>
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <Heading title="Check everything looks right" sub="You can edit any of this later from your profile." />
                  <dl className="mt-8 border-t border-line">
                    <Row k="City" v={data.city} onEdit={() => go(0)} />
                    <Row k="Interests" v={data.interests.join(', ') || 'None picked'} onEdit={() => go(0)} />
                    <Row k="Photo" v={data.photo ? 'Added' : 'Not added'} onEdit={() => go(1)} />
                    <Row k="About" v={data.bio || 'Left blank'} onEdit={() => go(1)} />
                  </dl>
                  <p className="mt-6 leading-relaxed text-ink-2">
                    You can adopt mangroves and book trips straight away. To volunteer in the field, or to run a carbon project for a company, ask from your dashboard whenever
                    you are ready.
                  </p>
                  {saveError ? (
                    <p className="mt-4 rounded-xl bg-rust-pale px-4 py-3 text-sm text-rust" role="alert">
                      {saveError}
                    </p>
                  ) : null}
                </>
              ) : null}
            </motion.section>
          </AnimatePresence>

          <div className="mt-10 flex items-center justify-between">
            {step > 0 ? (
              <button onClick={() => go(step - 1)} className="group inline-flex items-center gap-2 text-sm font-medium text-ink-2">
                <svg viewBox="0 0 16 16" className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1" aria-hidden="true">
                  <path d="M14 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Back
              </button>
            ) : (
              <span />
            )}
            {step < STEPS.length - 1 ? (
              <Button onClick={next} arrow>
                Continue
              </Button>
            ) : (
              <Button variant="leaf" onClick={finish} loading={busy} arrow>
                Go to my dashboard
              </Button>
            )}
          </div>
        </main>
      </div>

      {/* right: a field photo for the step, and the person's Timar card filling in as they answer */}
      <div className="hidden p-3 lg:block">
        <div className="sticky top-3 flex h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-[28px] bg-ink text-paper">
          <figure className="relative min-h-0 flex-1 overflow-hidden bg-ink-2">
            <AnimatePresence initial={false}>
              <motion.img
                key={panelPhoto.file}
                src={src(panelPhoto, 800)}
                srcSet={srcSet(panelPhoto)}
                sizes="40vw"
                alt={panelPhoto.alt}
                className="absolute inset-0 h-full w-full object-cover"
                style={{ objectPosition: panelPhoto.focus }}
                initial={{ clipPath: 'inset(100% 0 0 0)', scale: 1.1, zIndex: 1 }}
                animate={{ clipPath: 'inset(0% 0 0 0)', scale: 1, zIndex: 1 }}
                exit={{ zIndex: 0, transition: { duration: 0.7 } }}
                transition={{ duration: 0.7, ease }}
              />
            </AnimatePresence>
            <div className="absolute inset-x-0 bottom-0 z-[2] h-1/2 bg-gradient-to-t from-ink to-transparent" aria-hidden="true" />
            <figcaption className="absolute left-5 top-5 z-10 rounded-full bg-ink/80 px-3 py-1.5 text-xs text-paper/85">
              {panelPhoto.file.toUpperCase()}
              {panelPhoto.time ? `, ${panelPhoto.time}` : ''}
            </figcaption>
          </figure>

          <div className="relative z-10 -mt-28 px-6 pb-6 xl:px-8 xl:pb-8">
            <ProfileCard user={user} data={data} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Heading({ title, sub }) {
  return (
    <div>
      <h1 className="font-display text-[clamp(2rem,4vw,2.8rem)] leading-[1.05] tracking-[-0.01em] text-balance">{title}</h1>
      <p className="mt-3 max-w-lg leading-relaxed text-ink-2">{sub}</p>
    </div>
  )
}

function Row({ k, v, onEdit }) {
  return (
    <div className="grid grid-cols-[6rem_1fr_auto] items-baseline gap-4 border-b border-line py-4 sm:grid-cols-[10rem_1fr_auto]">
      <dt className="text-sm text-muted">{k}</dt>
      <dd className="min-w-0 text-[0.95rem]">{v}</dd>
      <button onClick={onEdit} className="link-grow pb-0.5 text-sm text-ink-2">
        Edit
      </button>
    </div>
  )
}

// What other people on Timar will see. Empty answers show as faint bars until they are filled in.
function ProfileCard({ user, data }) {
  const lines = [
    ['City', data.city],
    ['Interests', data.interests.join(', ')],
  ]
  return (
    <motion.div layout className="rounded-[22px] bg-paper p-5 text-ink shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)] xl:p-6">
      <div className="flex items-center gap-4">
        <motion.span key={data.photo} initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
          <Avatar name={user?.name} src={data.photo} className="h-14 w-14 text-lg" />
        </motion.span>
        <div className="min-w-0">
          <p className="truncate font-display text-2xl leading-tight">{user?.name}</p>
          <p className="mt-0.5 truncate text-sm text-ink-2">{user?.email}</p>
        </div>
      </div>

      <dl className="mt-5 space-y-2.5 border-t border-line pt-4">
        {lines.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[5.5rem_1fr] items-center gap-3 text-sm">
            <dt className="text-muted">{k}</dt>
            <dd className="min-w-0 truncate">{v ? v : <span className="block h-2.5 w-2/3 rounded-full bg-paper-3" />}</dd>
          </div>
        ))}
      </dl>
      {data.bio ? <p className="mt-4 line-clamp-2 border-t border-line pt-4 text-sm leading-relaxed text-ink-2">{data.bio}</p> : null}
    </motion.div>
  )
}
