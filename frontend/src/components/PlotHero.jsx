import { CountUp } from './ui'
import { useList } from '../lib/field'
import { PHOTOS, src } from '../lib/fieldPhotos'

/*
  The one big thing on the adopter and company overviews: the newest checked stake photo of their
  plots, with how many mangroves they adopted and one button. Before the first checked survey it
  shows a photo from the planting drive instead.
*/

const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function PlotHero({ count, label, onOpen, className = '' }) {
  const { list } = useList('/me/plots', 'plots')
  // the newest checked visit across all plots
  const latest = (list ?? [])
    .flatMap((p) => p.surveys.map((s) => ({ ...s, code: p.code, site: p.site, visits: p.surveys.length })))
    .sort((a, b) => (a.dueOn < b.dueOn ? 1 : -1))[0]
  const photo = latest?.photos.slice().sort((a, b) => a.stake - b.stake)[0]
  const compare = latest && latest.visits > 1

  return (
    <section className={`relative flex min-h-[250px] items-end overflow-hidden rounded-[22px] bg-ink text-paper ${className}`}>
      <img
        src={photo ? photo.src : src(PHOTOS.bank, 1600)}
        alt={photo ? `${latest.code}, stake ${photo.stake}` : PHOTOS.bank.alt}
        className="absolute inset-0 h-full w-full object-cover"
        style={photo ? undefined : { objectPosition: PHOTOS.bank.focus }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-transparent" />
      <div className="relative w-full p-6 sm:p-7">
        <p className="text-sm text-paper/80">
          {latest ? `${latest.code}, ${latest.site} · photographed ${day(latest.dueOn)}` : list?.length ? 'Your first plot photos come after the first survey visit' : 'Mangroves on Kaderu Island'}
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-display text-5xl leading-none">
              <CountUp to={count} />
            </p>
            <p className="mt-1 text-paper/85">{label}</p>
          </div>
          {onOpen ? (
            <button onClick={() => onOpen(latest?.code)} className="h-11 rounded-full bg-paper px-5 text-sm font-medium text-ink transition-colors hover:bg-leaf-pale">
              {compare ? 'See before and after' : list?.length ? 'See your plots' : 'See where they go'}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
