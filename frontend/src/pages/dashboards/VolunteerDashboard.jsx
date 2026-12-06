import { useState } from 'react'
import { motion } from 'motion/react'
import DashboardShell, { Panel, Stat, Upcoming } from '../../components/DashboardShell'
import { Pill } from '../../components/ui'
import { LatestDrive, WorthReading } from '../../components/JournalPanels'
import { AlertsPanel } from '../../components/FeaturePanels'
import { HoursChart, HoursPage } from '../../components/Hours'
import { PHOTOS, src } from '../../lib/fieldPhotos'
import { SALTWATER_MARINA } from '../../lib/sites'
import { useAuth } from '../../lib/auth'
import { TripsPage } from '../../components/Trips'
import { NextSurvey, SurveysPage } from '../../components/Surveys'
import { dueDay, useMySurveys } from '../../lib/surveys'

/*
  Volunteer dashboard. The volunteer request, photo surveys and trips come from the database, the
  drive and articles from the Journal; hours are counted from drives attended and checked surveys.
  Satellite alerts still read lib/previewData.js.
*/

const NAV = [
  { key: 'overview', label: 'Overview', glyph: 'overview', short: 'Home' },
  { key: 'surveys', label: 'Photo surveys', glyph: 'photos', short: 'Surveys' },
  { key: 'trips', label: 'Trips', glyph: 'trips' },
  { key: 'hours', label: 'Hours', glyph: 'hours' },
]

export default function VolunteerDashboard() {
  const { user } = useAuth()
  const [active, setActive] = useState('overview')
  const section = NAV.find((n) => n.key === active)
  const pending = user.volunteerStatus === 'pending'
  const mine = useMySurveys()
  const todo = (mine.surveys ?? []).filter((s) => ['assigned', 'returned'].includes(s.status)).sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1))
  const nav = NAV.map((n) => (n.key === 'surveys' && todo.length ? { ...n, count: todo.length } : n))
  return (
    <DashboardShell
      nav={nav}
      active={active}
      onNavigate={setActive}
      title={active === 'overview' ? undefined : section.label}
      subtitle={
        active !== 'overview'
          ? null
          : pending
            ? 'Your volunteer request is with Saltwater Marina. You will see field tasks here once it is approved.'
            : !mine.surveys
              ? null
              : todo.length
                ? `${todo.length} photo ${todo.length === 1 ? 'survey' : 'surveys'} to do. The next is ${todo[0].plot.code}, due ${dueDay(todo[0].dueOn, true)}.`
                : 'No photo surveys waiting. A coordinator assigns them before each field visit.'
      }
    >
      {active === 'overview' ? (
        <Overview user={user} pending={pending} mine={mine} onSurveys={() => setActive('surveys')} />
      ) : active === 'surveys' ? (
        <SurveysPage />
      ) : active === 'trips' ? (
        <TripsPage />
      ) : active === 'hours' ? (
        <HoursPage />
      ) : (
        <Upcoming section={section} />
      )}
    </DashboardShell>
  )
}

function Overview({ user, pending, mine, onSurveys }) {
  const p = user.profile
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      {/* the volunteer request, as saved */}
      <section className="relative overflow-hidden rounded-[22px] bg-ink p-6 text-paper sm:p-7 xl:col-span-2">
        <img
          src={src(PHOTOS.wadingBank, 800)}
          alt={PHOTOS.wadingBank.alt}
          className="-mx-6 -mt-6 mb-6 h-36 w-[calc(100%+3rem)] max-w-none object-cover sm:-mx-7 sm:-mt-7 sm:w-[calc(100%+3.5rem)]"
          style={{ objectPosition: '50% 35%' }}
        />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow !text-paper/70">Volunteer request</p>
            <p className="mt-3 font-display text-[2rem] leading-tight">{pending ? 'Waiting for approval' : 'Approved'}</p>
            <p className="mt-1 max-w-md text-paper/75">
              {pending
                ? 'A Saltwater Marina coordinator reads every request. This page changes as soon as yours is approved.'
                : 'Saltwater Marina will contact you before each field visit in your area.'}
            </p>
          </div>
          <Pill tone={pending ? 'muted' : 'leaf'}>{pending ? 'Pending' : 'Volunteer'}</Pill>
        </div>
        <dl className="mt-7 grid grid-cols-2 gap-5 border-t border-paper/15 pt-5 text-sm sm:grid-cols-4">
          {[
            ['Area', p.area || 'Not given'],
            ['Days', p.days?.length ? p.days.join(', ') : 'Not given'],
            ['On a boat before', p.boat || 'Not given'],
            ['Contact', user.phone],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-paper/70">{k}</dt>
              <dd className="mt-0.5 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-paper/70">
          To change your area or days, edit your profile. Questions:{' '}
          <a href={`mailto:${SALTWATER_MARINA.email}`} className="link-grow pb-0.5 text-paper">
            {SALTWATER_MARINA.email}
          </a>
        </p>
      </section>

      {pending ? <HoursChart /> : <NextSurvey surveys={mine.surveys} onOpen={onSurveys} />}

      {pending ? null : <Stats stats={mine.stats} />}
      {pending ? null : <HoursChart />}
      <AlertsPanel forField title="Alerts to check in the field" className="xl:col-span-2" />

      <LatestDrive />

      <Panel className="xl:col-span-2" title="What a photo survey involves">
        <ol className="space-y-3 text-sm text-ink-2">
          {[
            'You go out by boat from Rehri Goth with a small team and a coordinator.',
            'At each plot you photograph it from every marked stake, facing the marked direction.',
            'You note anything unusual: browsing by camels, cut stems, washed out patches.',
            'A coordinator checks the photos before they reach the people who adopted the plot.',
          ].map((t, i) => (
            <motion.li
              key={t}
              initial={{ clipPath: 'inset(0 100% 0 0)' }}
              animate={{ clipPath: 'inset(0 0% 0 0)' }}
              transition={{ duration: 0.6, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="flex gap-3"
            >
              <span className="font-mono text-xs text-muted">0{i + 1}</span>
              {t}
            </motion.li>
          ))}
        </ol>
      </Panel>

      <WorthReading className="xl:col-span-3" />
    </div>
  )
}

// what the volunteer has done, counted from their surveys and trips
function Stats({ stats }) {
  const v = stats ?? { toDo: '...', submitted: '...', verified: '...', plots: '...', tripsJoined: '...', tripsComing: 0 }
  return (
    <div className="grid grid-cols-2 gap-5 sm:grid-cols-4 xl:col-span-3">
      <Stat label="Surveys to do" value={v.toDo} note="Assigned to you" tone={v.toDo ? 'rust' : undefined} />
      <Stat label="Surveys sent" value={v.submitted} note={`${v.verified} checked so far`} />
      <Stat label="Plots photographed" value={v.plots} note="From your surveys" />
      <Stat label="Drives joined" value={v.tripsJoined} note={v.tripsComing ? `${v.tripsComing} coming up` : 'Join one under Trips'} />
    </div>
  )
}

