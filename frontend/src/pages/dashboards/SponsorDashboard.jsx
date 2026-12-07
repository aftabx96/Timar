import { useState } from 'react'
import { motion } from 'motion/react'
import DashboardShell, { Panel, Stat, TextButton, Upcoming } from '../../components/DashboardShell'
import { Button, Pill, Spinner } from '../../components/ui'
import { AdoptPage, PRICE } from '../../components/Adopt'
import { LatestDrive, WorthReading } from '../../components/JournalPanels'
import MyPlots from '../../components/MyPlots'
import { PHOTOS as FIELD, src } from '../../lib/fieldPhotos'
import { formatDate } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { byPlot, plotSite, useAdoptions } from '../../lib/adoptions'
import { FeedPanel, HealthPanel, ReportCutting } from '../../components/FeaturePanels'
import { LatestPlotPhotos, PlotVisits } from '../../components/PlotPhotos'
import PaymentConfirmed from '../../components/PaymentConfirmed'
import PlotHero from '../../components/PlotHero'
import { NextTrip, TripsPage, UpcomingTrips } from '../../components/Trips'
import VolunteerApply from '../../components/VolunteerApply'
import CompanyApply from '../../components/CompanyApply'

/*
  Dashboard for public users. Everyone starts as a visitor; once they have paid for at least one
  mangrove (user.adopted > 0) they are an adopter and see their adoptions and plots.
  Adoptions come from the database; photo timeline, visits, trips, health and the feed read
  lib/previewData.js until those features are built.
*/

const VISITOR_NAV = [
  { key: 'overview', label: 'Overview', glyph: 'overview', short: 'Home' },
  { key: 'adopt', label: 'Adopt a mangrove', glyph: 'plots', short: 'Adopt' },
  { key: 'trips', label: 'Trips', glyph: 'trips' },
  { key: 'volunteer', label: 'Volunteer', glyph: 'people' },
  { key: 'company', label: 'For companies', glyph: 'reports', short: 'Company' },
]

const ADOPTER_NAV = [
  { key: 'overview', label: 'Overview', glyph: 'overview', short: 'Home' },
  { key: 'mangroves', label: 'My mangroves', glyph: 'plots', short: 'Mangroves' },
  { key: 'adopt', label: 'Adopt more', glyph: 'portfolio', short: 'Adopt' },
  { key: 'trips', label: 'Trips', glyph: 'trips' },
  { key: 'volunteer', label: 'Volunteer', glyph: 'people' },
  { key: 'company', label: 'For companies', glyph: 'reports', short: 'Company' },
]

const STATUS = { paid: ['leaf', 'Paid'], pending: ['muted', 'Waiting for payment'], refunded: ['rust', 'Refunded'] }

const joinPlots = (codes) => (codes.length <= 1 ? codes.join('') : `${codes.slice(0, -1).join(', ')} and ${codes.at(-1)}`)

export default function SponsorDashboard() {
  const { user } = useAuth()
  const adopter = user.adopted > 0
  const nav = adopter ? ADOPTER_NAV : VISITOR_NAV
  const [active, setActive] = useState('overview')
  const [plotCode, setPlotCode] = useState(null) // the plot My mangroves opens on
  const section = nav.find((n) => n.key === active) ?? nav[0]
  const { adoptions, cards, error, reload } = useAdoptions()
  const plots = adoptions ? byPlot(adoptions) : []
  const waiting = adoptions?.filter((a) => a.status === 'pending').length ?? 0
  // adopting lives in its own tab; the overview only links to it
  const toAdopt = () => setActive('adopt')
  const toTrips = () => setActive('trips')

  return (
    <DashboardShell
      nav={nav}
      active={section.key}
      onNavigate={setActive}
      title={section.key === 'overview' ? undefined : section.label}
      subtitle={
        section.key !== 'overview'
          ? null
          : adopter
            ? plots.length
              ? `Your ${user.adopted} adopted mangroves are in ${plots.length === 1 ? 'plot' : 'plots'} ${joinPlots(plots.map((p) => p.plot))}.`
              : `You have adopted ${user.adopted} mangroves.`
            : waiting
              ? `You have ${waiting === 1 ? 'an adoption' : `${waiting} adoptions`} waiting for payment. The details are under Adopt a mangrove.`
              : 'You have not adopted a mangrove yet. When you do, this page follows the plot it goes into.'
      }
    >
      {section.key === 'overview' ? (
        adopter ? (
          <AdopterOverview count={user.adopted} adoptions={adoptions} plots={plots} error={error} onAdopt={toAdopt} onTrips={toTrips} onMangroves={(code) => {
              setPlotCode(code ?? null)
              setActive('mangroves')
            }} />
        ) : (
          <VisitorOverview onAdopt={toAdopt} onTrips={toTrips} />
        )
      ) : section.key === 'mangroves' ? (
        <MyPlots start={plotCode} />
      ) : section.key === 'adopt' ? (
        <AdoptPage adoptions={adoptions} reload={reload} cards={cards} />
      ) : section.key === 'trips' ? (
        <TripsPage />
      ) : section.key === 'volunteer' ? (
        <VolunteerApply />
      ) : section.key === 'company' ? (
        <CompanyApply />
      ) : (
        <Upcoming section={section} />
      )}
      <PaymentConfirmed adoptions={adoptions} reload={reload} onSee={() => setActive('mangroves')} />
    </DashboardShell>
  )
}

/* ---------------------------------------------------------------- visitor */

function VisitorOverview({ onAdopt, onTrips }) {
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <section className="relative overflow-hidden rounded-[22px] bg-ink text-paper xl:col-span-2">
        <div className="grid md:grid-cols-[1fr_1.1fr]">
          <img src={src(FIELD.propagules, 800)} alt={FIELD.propagules.alt} className="h-56 w-full object-cover md:h-full" style={{ objectPosition: FIELD.propagules.focus }} />
          <div className="p-6 sm:p-7">
            <p className="font-display text-[2rem] leading-tight">Adopt your first mangrove</p>
            <p className="mt-3 text-paper/80">
              Each one is raised in the Rehri Goth nursery and planted on a Saltwater Marina drive. Once you adopt, you get the plot it went into and a
              photo from the same stake at every survey visit.
            </p>
            <ul className="mt-5 space-y-2 text-sm text-paper/85">
              {[`Rs. ${PRICE} a mangrove`, 'Plot and coordinates', 'Photo timeline from every visit'].map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-leaf-2" />
                  {f}
                </li>
              ))}
            </ul>
            <Button variant="light" className="mt-6" arrow onClick={onAdopt}>
              Adopt a mangrove
            </Button>
          </div>
        </div>
      </section>

      <LatestDrive />
      <WorthReading className="xl:col-span-2" />
      <ReportCutting />

      <UpcomingTrips meta="Book a seat on a drive or a Mangrove Safari" onOpen={onTrips} className="xl:col-span-2" />
      <NextTrip onOpen={onTrips} />
      <FeedPanel className="xl:col-span-3" />
    </div>
  )
}

/* ---------------------------------------------------------------- adopter */

function AdopterOverview({ count, adoptions, plots, error, onAdopt, onTrips, onMangroves }) {
  const paid = adoptions?.filter((a) => a.status === 'paid') ?? []
  const spent = paid.reduce((s, a) => s + a.amount, 0)
  const first = paid.at(-1)

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <PlotHero count={count} label={count === 1 ? 'mangrove adopted' : 'mangroves adopted'} onOpen={onMangroves} className="xl:col-span-2" />
      <div className="stat-stack grid content-start gap-5 sm:grid-cols-3 xl:grid-cols-1">
        <Stat label="Plots" value={adoptions ? plots.length : '...'} note={plots.length ? [...new Set(plots.map((p) => p.site))].join(', ') : 'Assigned once planted'} />
        <Stat label="Contributed" value={adoptions ? `Rs. ${spent.toLocaleString()}` : '...'} note={`Rs. ${PRICE} a mangrove`} />
        <Stat label="Adopting since" value={first ? formatDate(first.createdAt, { month: 'short', year: 'numeric' }) : '...'} note="Your first paid adoption" />
      </div>

      {/* plots the mangroves went into */}
      <Panel className="xl:col-span-2" title="Where your mangroves are" meta="Each plot is photographed from its marked stakes at every survey visit.">
        {!adoptions ? (
          <div className="flex justify-center py-10 text-ink-3">
            <Spinner className="h-5 w-5" />
          </div>
        ) : null}
        <ul className="grid gap-3 sm:grid-cols-2">
          {plots.map((p, i) => (
            <motion.li
              key={p.plot}
              initial={{ clipPath: 'inset(0 0 100% 0)' }}
              animate={{ clipPath: 'inset(0 0 0% 0)' }}
              transition={{ duration: 0.6, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-2xl bg-paper-2/70 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="rounded-full bg-paper-2 px-3 py-1 font-mono text-xs">{p.plot}</span>
                <Pill tone="leaf">Planted</Pill>
              </div>
              <p className="mt-4 font-display text-3xl leading-none">{p.quantity}</p>
              <p className="mt-1 text-sm text-muted">mangroves on {p.site}</p>
              <p className="mt-4 border-t border-line pt-3 font-mono text-[0.7rem] text-muted">Adopted {formatDate(p.since, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            </motion.li>
          ))}
        </ul>
        {error ? <p className="text-sm text-rust">{error}</p> : null}
      </Panel>

      <LatestDrive />

      {/* every adoption, including ones still waiting for payment */}
      <Panel className="xl:col-span-3" title="Your adoptions" meta="Newest first" pad={false} action={<TextButton onClick={onAdopt}>Adopt more</TextButton>}>
        <div className="overflow-x-auto px-2 pb-3 sm:px-3">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left">
                {['Date', 'Mangroves', 'Plot', 'Amount', ''].map((h) => (
                  <th key={h} className="eyebrow px-3 pb-3 pt-4 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(adoptions ?? []).map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="whitespace-nowrap px-3 py-3.5 text-ink-2">{formatDate(a.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td className="px-3 py-3.5 tabular-nums">{a.quantity}</td>
                  <td className="px-3 py-3.5">{a.plot ? `${a.plot}, ${plotSite(a.plot)}` : <span className="text-muted">Not planted yet</span>}</td>
                  <td className="px-3 py-3.5 tabular-nums">Rs. {a.amount.toLocaleString()}</td>
                  <td className="px-3 py-3.5 text-right">
                    <Pill tone={STATUS[a.status][0]}>{STATUS[a.status][1]}</Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>


      <LatestPlotPhotos onOpen={onMangroves} className="xl:col-span-2" />
      <NextTrip onOpen={onTrips} />
      <PlotVisits className="xl:col-span-2" />
      <HealthPanel plots={plots.map((p) => p.plot)} title="Health of your plots" />
      <FeedPanel className="xl:col-span-2" />
      <ReportCutting />

      <WorthReading className="xl:col-span-3" />
    </div>
  )
}
