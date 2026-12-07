import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion, useScroll } from 'motion/react'
import { Navbar, Footer } from '../components/SiteChrome'
import { Arrow, Button, MaskLines } from '../components/ui'
import { ApiError, formatDate, get, parseBody } from '../lib/api'
import { PHOTOS, src, srcSet } from '../lib/fieldPhotos'

/*
  The Journal: past drives and short reads, all managed by Saltwater Marina staff
  from the admin Content screen. Everything here is read from the API, published items only.
*/

const ease = [0.22, 1, 0.36, 1]

// field photos come in two sizes; use the small one in grids
export const thumb = (src) => (src?.endsWith('-1600.webp') ? src.replace('-1600.webp', '-800.webp') : src)

function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  useEffect(() => {
    let live = true
    setState({ data: null, error: null, loading: true })
    get(path)
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((error) => live && setState({ data: null, error, loading: false }))
    return () => {
      live = false
    }
  }, [path])
  return state
}

function Shell({ children }) {
  return (
    <>
      <Navbar />
      <main className="pt-20 md:pt-24">{children}</main>
      <Footer />
    </>
  )
}

function Problem({ error }) {
  const missing = error instanceof ApiError && error.status === 404
  return (
    <div className="container-x py-16">
      <h1 className="font-display text-4xl">{missing ? 'We could not find that.' : 'This page could not be loaded.'}</h1>
      <p className="mt-3 text-ink-2">{missing ? 'It may have been taken down, or the link is wrong.' : error.message}</p>
      <Button to="/journal" className="mt-8" arrow>
        Back to Learn
      </Button>
    </div>
  )
}

/*
  Image that uncovers with a wipe once it has loaded, so slow photos never pop in half drawn.
  The wipe is a panel sliding off the image, not a clip on the image itself: browsers skip
  lazy loading an image they think is fully clipped, so it would never arrive.
*/
function Cover({ src, alt = '', className = '', imgClassName = '' }) {
  const [ready, setReady] = useState(false)
  return (
    <div className={`relative overflow-hidden bg-paper-3 ${className}`}>
      {src ? (
        <>
          <motion.img
            src={src}
            alt={alt}
            loading="lazy"
            ref={(el) => el?.complete && el.naturalWidth && !ready && setReady(true)}
            onLoad={() => setReady(true)}
            className={`h-full w-full object-cover ${imgClassName}`}
            initial={{ scale: 1.08 }}
            animate={ready ? { scale: 1 } : {}}
            transition={{ duration: 1.1, ease }}
          />
          <motion.span
            aria-hidden="true"
            className="absolute inset-0 origin-top bg-paper-3"
            initial={{ scaleY: 1 }}
            animate={{ scaleY: ready ? 0 : 1 }}
            transition={{ duration: 0.8, ease }}
          />
        </>
      ) : null}
    </div>
  )
}

const facts = (d) =>
  [d.site, d.people != null ? `${d.people} people` : null, d.saplings != null ? `${d.saplings.toLocaleString()} planted` : null].filter(Boolean)

/* ---------------------------------------------------------------- index */

// camera file number from a photo path, /field/dsc02120-1600.webp -> DSC02120
const fileOf = (src) => src?.split('/').pop().split('-')[0].toUpperCase()

function PhotoCaption({ photo, className = '' }) {
  if (!photo) return null
  return (
    <p className={`text-sm text-ink-2 ${className}`}>
      <span className="text-muted">
        {fileOf(photo.src)}
        {photo.time ? `, ${photo.time}` : ''}.
      </span>{' '}
      {photo.caption}
    </p>
  )
}

// The latest drive gets the room: one big photo, the numbers, and a strip of the rest of the day.
function LatestDrive({ d }) {
  const to = `/journal/drives/${d.id}`
  const strip = d.photos.slice(1, 5)
  const left = d.photos.length - 1 - strip.length
  return (
    <div className="mt-8 grid gap-8 md:grid-cols-12 md:gap-10">
      <figure className="md:col-span-7">
        <Link to={to} className="group block" aria-label={d.title}>
          <Cover
            src={d.photos[0]?.src}
            alt={d.photos[0]?.caption}
            className="aspect-[4/3] rounded-[24px]"
            imgClassName="transition-transform duration-[1.2s] ease-[var(--ease-tide)] group-hover:scale-105"
          />
        </Link>
        <figcaption>
          <PhotoCaption photo={d.photos[0]} className="mt-3" />
        </figcaption>
      </figure>

      <div className="flex flex-col md:col-span-5">
        <Link to={to} className="group">
          <h3 className="font-display text-[clamp(1.9rem,3.2vw,2.6rem)] leading-[1.05] tracking-[-0.01em] text-balance">
            <span className="link-grow pb-0.5">{d.title}</span>
          </h3>
        </Link>
        {d.summary ? <p className="mt-4 leading-relaxed text-ink-2">{d.summary}</p> : null}

        <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5">
          {[
            ['When', formatDate(d.date, { day: 'numeric', month: 'short' })],
            ['People', d.people ?? 'Not logged'],
            ['Planted', d.saplings != null ? d.saplings.toLocaleString() : 'Not logged'],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="mt-1 font-display text-2xl tabular-nums leading-none">{v}</dd>
            </div>
          ))}
        </dl>

        {strip.length ? (
          <Link to={to} className="group mt-8 grid grid-cols-4 gap-2 md:mt-auto" aria-label={`All ${d.photos.length} photos from ${d.title}`}>
            {strip.map((ph, i) => (
              <span key={ph.src} className="relative block">
                <Cover src={thumb(ph.src)} alt="" className="aspect-square rounded-xl" />
                {i === strip.length - 1 && left > 0 ? (
                  <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-ink/55 font-display text-xl text-paper transition-colors group-hover:bg-ink/70">
                    +{left}
                  </span>
                ) : null}
              </span>
            ))}
          </Link>
        ) : null}
        <Link to={to} className="group mt-4 inline-flex items-center gap-2 self-start text-sm font-medium">
          <span className="link-grow pb-0.5">See all {d.photos.length} photos</span>
          <Arrow className="transition-transform duration-500 ease-[var(--ease-tide)] group-hover:translate-x-1" />
        </Link>
      </div>
    </div>
  )
}

// Same curve as the top of the footer, so the dark band reads as water coming up the page.
function Wave({ flip = false }) {
  return (
    <svg viewBox="0 0 200 20" preserveAspectRatio="none" className={`relative block h-5 w-full md:h-7 ${flip ? "-mt-px rotate-180" : "-mb-px"}`} aria-hidden="true">
      <path d="M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z" fill="var(--color-ink)" />
    </svg>
  )
}

/*
  The reads as a list of big titles. On a laptop the cover of whichever title you point at
  wipes in on the right; on a phone each title just has its cover above it.
*/
function Reads({ articles }) {
  const [active, setActive] = useState(0)
  const a = articles[Math.min(active, articles.length - 1)]
  return (
    <div className="mt-10 grid gap-10 md:mt-14 md:grid-cols-12 md:gap-12">
      <ul className="border-t border-paper/15 md:col-span-7">
        {articles.map((x, i) => (
          <li key={x.id} className="border-b border-paper/15">
            <Link to={`/journal/${x.slug}`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} className="group block py-7 md:py-8">
              <Cover src={thumb(x.cover)} className="mb-5 aspect-[3/2] rounded-[20px] md:hidden" />
              <div className="flex items-start justify-between gap-6">
                <h3
                  className={`font-display text-[clamp(1.7rem,3vw,2.5rem)] leading-[1.06] text-balance transition-colors duration-300 ${
                    a.id === x.id ? 'text-paper' : 'text-paper md:text-paper/40'
                  }`}
                >
                  {x.title}
                </h3>
                <Arrow className="mt-3 h-5 w-5 shrink-0 text-paper transition-transform duration-500 ease-[var(--ease-tide)] group-hover:-rotate-45" />
              </div>
              <p className="mt-3 max-w-lg leading-relaxed text-paper/70">{x.summary}</p>
              <p className="mt-3 text-sm text-paper/50">{x.minutes} min read</p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden md:col-span-5 md:block">
        <div className="sticky top-28">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[24px] bg-ink-2">
            <AnimatePresence initial={false}>
              <motion.img
                key={a.id}
                src={a.cover}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
                initial={{ clipPath: 'inset(100% 0 0 0)', scale: 1.08 }}
                animate={{ clipPath: 'inset(0% 0 0 0)', scale: 1 }}
                // the old cover stays put underneath until the new one has covered it
                exit={{ opacity: 1, transition: { duration: 0.7 } }}
                transition={{ duration: 0.7, ease }}
              />
            </AnimatePresence>
          </div>
          <p className="mt-3 text-sm text-paper/50">{fileOf(a.cover)}</p>
        </div>
      </div>
    </div>
  )
}

export function Journal() {
  const drives = useApi('/drives')
  const articles = useApi('/articles')
  const [latest, ...older] = drives.data?.drives ?? []
  const hero = PHOTOS.creekBoat

  return (
    <Shell>
      {/* hero: the creek itself, with the title sitting on the water */}
      <section className="container-x">
        <figure>
          <motion.div
            className="relative h-[min(74vh,640px)] min-h-[420px] overflow-hidden rounded-[28px] bg-paper-3"
            initial={{ clipPath: 'inset(0 0 100% 0 round 28px)' }}
            animate={{ clipPath: 'inset(0 0 0% 0 round 28px)' }}
            transition={{ duration: 1.1, ease }}
          >
            <motion.img
              src={src(hero)}
              srcSet={srcSet(hero)}
              sizes="100vw"
              alt={hero.alt}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: hero.focus }}
              initial={{ scale: 1.12 }}
              animate={{ scale: 1 }}
              transition={{ duration: 1.8, ease }}
            />
            <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-ink/85 via-ink/35 to-transparent" aria-hidden="true" />
            <div className="absolute inset-x-0 bottom-0 grid gap-5 p-6 text-paper sm:p-10 md:grid-cols-[1.4fr_1fr] md:items-end md:gap-10 md:p-12">
              <MaskLines lines={['From the creeks']} as="h1" delay={0.4} className="font-display text-[clamp(2.8rem,8vw,6.2rem)] leading-[0.95] tracking-[-0.025em]" />
              <p className="max-w-sm text-lg leading-relaxed text-paper/85">
                Every drive Saltwater Marina runs, and what we have learned about the forest along the way.
              </p>
            </div>
          </motion.div>
          <figcaption className="mt-3 text-sm text-ink-2">
            <span className="text-muted">
              {hero.file.toUpperCase()}, {hero.time}.
            </span>{' '}
            A boat crossing the creek in front of a wall of mangroves.
          </figcaption>
        </figure>
      </section>

      {/* reads, on a dark band */}
      <section className="mt-16 md:mt-24">
        <Wave />
        <div className="bg-ink py-14 text-paper md:py-20">
          <div className="container-x">
            <div className="grid gap-4 md:grid-cols-[1.4fr_1fr] md:items-end md:gap-10">
              <h2 className="font-display text-[clamp(2.4rem,5vw,4rem)] leading-none tracking-[-0.02em]">Read</h2>
              <p className="max-w-sm text-paper/70">Short pieces on how the forest lives and what is wearing it down. None takes more than a few minutes.</p>
            </div>
            {articles.loading ? <div className="mt-12 h-80 rounded-[24px] bg-ink-2" /> : null}
            {articles.error ? <p className="mt-8 text-paper/80">{articles.error.message}</p> : null}
            {articles.data?.articles.length === 0 ? <p className="mt-10 text-paper/70">Nothing here yet.</p> : null}
            {articles.data?.articles.length ? <Reads articles={articles.data.articles} /> : null}
          </div>
        </div>
        <Wave flip />
      </section>

      {/* drives */}
      <section className="container-x mb-16 mt-16 md:mb-32 md:mt-24">
        <div className="flex items-baseline justify-between border-b border-ink pb-4">
          <h2 className="font-display text-[clamp(2rem,4vw,3rem)] leading-none tracking-[-0.02em]">Past drives</h2>
          {drives.data ? (
            <p className="text-sm text-muted">
              {drives.data.drives.length} {drives.data.drives.length === 1 ? 'drive' : 'drives'} on record
            </p>
          ) : null}
        </div>
        {drives.loading ? <div className="mt-8 aspect-[16/7] rounded-[24px] bg-paper-2" /> : null}
        {drives.error ? <p className="mt-6 text-rust">{drives.error.message}</p> : null}
        {drives.data?.drives.length === 0 ? <p className="mt-8 text-ink-2">No drives published yet.</p> : null}
        {latest ? <LatestDrive d={latest} /> : null}

        {/* older drives as a plain record, newest first */}
        {older.length ? (
          <ul className="mt-12 border-t border-line">
            {older.map((d) => (
              <li key={d.id} className="border-b border-line">
                <Link to={`/journal/drives/${d.id}`} className="group grid grid-cols-[5rem_1fr_auto] items-center gap-5 py-4 sm:grid-cols-[7rem_1fr_auto_auto] sm:gap-8">
                  <Cover src={thumb(d.photos[0]?.src)} alt="" className="aspect-[4/3] rounded-lg" />
                  <div className="min-w-0">
                    <p className="font-display text-xl leading-tight transition-transform duration-500 ease-[var(--ease-tide)] group-hover:translate-x-1">{d.title}</p>
                    <p className="mt-1 text-sm text-ink-2">{facts(d).join(', ')}</p>
                  </div>
                  <p className="hidden text-sm tabular-nums text-muted sm:block">{formatDate(d.date)}</p>
                  <Arrow className="transition-transform duration-500 ease-[var(--ease-tide)] group-hover:-rotate-45" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </Shell>
  )
}

/* ---------------------------------------------------------------- one drive */

export function DrivePage() {
  const { id } = useParams()
  const { data, error, loading } = useApi(`/drives/${id}`)
  const [open, setOpen] = useState(null)
  if (error) return <Shell><Problem error={error} /></Shell>
  if (loading) return <Shell><div className="container-x h-[60vh]" /></Shell>
  const d = data.drive

  return (
    <Shell>
      <article className="container-x pb-16 md:pb-24">
        <Link to="/journal" className="link-grow pb-0.5 text-sm text-ink-2">
          Back to Learn
        </Link>
        <MaskLines key={d.id} lines={[d.title]} as="h1" className="mt-8 max-w-4xl font-display text-[clamp(2rem,4.2vw,3.2rem)] leading-[1.02] tracking-[-0.02em]" />

        <dl className="mt-10 grid grid-cols-2 gap-6 border-y border-line py-6 sm:grid-cols-4">
          {[
            ['When', formatDate(d.date, { day: 'numeric', month: 'short', year: 'numeric' }), d.startTime && d.endTime ? `${d.startTime} to ${d.endTime}` : ''],
            ['Where', d.site, `by boat from ${d.departedFrom}`],
            ['People', d.people ?? 'Not logged', d.people != null ? 'on the drive' : ''],
            ['Planted', d.saplings != null ? d.saplings.toLocaleString() : 'Not logged', d.saplings != null ? 'saplings' : ''],
          ].map(([k, v, sub]) => (
            <div key={k}>
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="mt-1 font-display text-2xl leading-tight">{v}</dd>
              {sub ? <dd className="text-xs text-muted">{sub}</dd> : null}
            </div>
          ))}
        </dl>

        {d.summary ? <p className="mt-10 max-w-2xl text-lg leading-relaxed text-ink-2">{d.summary}</p> : null}

        {/* photos: the first one wide, the rest in a two column grid */}
        <div className="mt-14 grid gap-x-5 gap-y-10 md:grid-cols-2">
          {d.photos.map((ph, i) => (
            <figure key={ph.src + i} className={i === 0 ? 'md:col-span-2' : ''}>
              <motion.button layoutId={`ph-${i}`} onClick={() => setOpen(i)} className="block w-full overflow-hidden rounded-[20px]" aria-label="Open photo">
                <Cover src={i === 0 ? ph.src : thumb(ph.src)} alt={ph.caption} className={i === 0 ? 'aspect-[16/9]' : 'aspect-[3/2]'} />
              </motion.button>
              <figcaption>
                <PhotoCaption photo={ph} className="mt-3" />
              </figcaption>
            </figure>
          ))}
        </div>
      </article>

      <AnimatePresence>
        {open !== null ? (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button className="absolute inset-0 bg-ink/85" onClick={() => setOpen(null)} aria-label="Close photo" />
            <motion.figure layoutId={`ph-${open}`} className="relative w-full max-w-5xl overflow-hidden rounded-[20px] bg-ink">
              <img src={d.photos[open].src} alt={d.photos[open].caption} className="max-h-[78vh] w-full object-contain" />
              <figcaption className="flex items-center justify-between gap-4 px-5 py-4 text-paper">
                <span className="text-sm">
                  <span className="text-paper/60">{fileOf(d.photos[open].src)}{d.photos[open].time ? `, ${d.photos[open].time}` : ''}.</span> {d.photos[open].caption}
                </span>
                <span className="flex gap-2">
                  <button disabled={open === 0} onClick={() => setOpen(open - 1)} className="flex h-10 w-10 items-center justify-center rounded-full ring-1 ring-paper/40 disabled:opacity-30" aria-label="Previous">
                    <Arrow className="rotate-180" />
                  </button>
                  <button disabled={open === d.photos.length - 1} onClick={() => setOpen(open + 1)} className="flex h-10 w-10 items-center justify-center rounded-full ring-1 ring-paper/40 disabled:opacity-30" aria-label="Next">
                    <Arrow />
                  </button>
                </span>
              </figcaption>
            </motion.figure>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Shell>
  )
}

/* ---------------------------------------------------------------- one article */

// heading text -> an id the side list can jump to
const anchor = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export function ArticlePage() {
  const { slug } = useParams()
  const { data, error, loading } = useApi(`/articles/${slug}`)
  const more = useApi('/articles')
  const { scrollYProgress } = useScroll()
  const [here, setHere] = useState(null)

  const blocks = data ? parseBody(data.article.body) : []
  const heads = blocks.filter((b) => b.type === 'h')

  // which section is being read, for the side list
  useEffect(() => {
    if (!heads.length) return
    const els = heads.map((h) => document.getElementById(anchor(h.text))).filter(Boolean)
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setHere(e.target.id)),
      { rootMargin: '0px 0px -70% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  if (error) return <Shell><Problem error={error} /></Shell>
  if (loading) return <Shell><div className="container-x h-[60vh]" /></Shell>
  const a = data.article
  const others = (more.data?.articles ?? []).filter((x) => x.slug !== a.slug).slice(0, 3)
  const [lead, ...body] = blocks[0]?.type === 'p' ? blocks : [null, ...blocks]

  return (
    <Shell>
      {/* reading progress, a thin line along the top edge of the window, above the menu bar (which hides on scroll) */}
      <motion.div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-leaf" style={{ scaleX: scrollYProgress }} aria-hidden="true" />

      <article>
        <div className="container-x">
          <Link to="/journal" className="group inline-flex items-center gap-2 text-sm text-ink-2">
            <Arrow className="rotate-180 transition-transform duration-500 ease-[var(--ease-tide)] group-hover:-translate-x-1" />
            <span className="link-grow pb-0.5">Back to Learn</span>
          </Link>

          <figure className="mt-6">
            <motion.div
              key={a.slug}
              className="relative h-[min(68vh,600px)] min-h-[400px] overflow-hidden rounded-[28px] bg-ink"
              initial={{ clipPath: 'inset(0 0 100% 0 round 28px)' }}
              animate={{ clipPath: 'inset(0 0 0% 0 round 28px)' }}
              transition={{ duration: 1, ease }}
            >
              {a.cover ? (
                <motion.img
                  src={a.cover}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                  initial={{ scale: 1.12 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 1.8, ease }}
                />
              ) : null}
              <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent" aria-hidden="true" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-paper sm:p-10 md:p-12">
                <MaskLines
                  key={a.slug}
                  lines={[a.title]}
                  as="h1"
                  delay={0.35}
                  className="max-w-4xl font-display text-[clamp(2.1rem,5vw,4.2rem)] leading-[1.02] tracking-[-0.02em] text-balance"
                />
                <p className="mt-4 text-sm text-paper/70">
                  {a.minutes} min read{a.publishedAt ? `, ${formatDate(a.publishedAt, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}
                </p>
              </div>
            </motion.div>
            {a.cover ? <figcaption className="mt-3 text-sm text-muted">{fileOf(a.cover)}</figcaption> : null}
          </figure>
        </div>

        <div className="container-x mt-14 grid gap-10 md:mt-20 md:grid-cols-12">
          {/* side list of sections, follows you down the page */}
          {heads.length ? (
            <nav className="hidden md:col-span-3 md:block" aria-label="In this piece">
              <div className="sticky top-28">
                <p className="text-sm text-muted">In this piece</p>
                <ul className="mt-4 space-y-1 border-l border-line">
                  {heads.map((h) => {
                    const id = anchor(h.text)
                    const on = here === id
                    return (
                      <li key={id} className="relative">
                        {on ? <motion.span layoutId="article-here" className="absolute -left-px top-0 h-full w-0.5 bg-ink" /> : null}
                        <a href={`#${id}`} className={`block py-1.5 pl-4 text-sm transition-colors ${on ? 'text-ink' : 'text-muted hover:text-ink-2'}`}>
                          {h.text}
                        </a>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </nav>
          ) : null}

          <div className={`max-w-2xl md:col-span-8 ${heads.length ? 'md:col-start-5' : 'md:col-start-3'}`}>
            {a.summary ? <p className="font-display text-[clamp(1.5rem,2.4vw,2rem)] leading-[1.25] text-ink">{a.summary}</p> : null}
            {lead ? <p className="mt-8 text-[1.15rem] leading-[1.75] text-ink-2">{lead.text}</p> : null}
            <div className="mt-6 space-y-6 text-[1.15rem] leading-[1.75] text-ink-2">
              {body.map((b, i) =>
                b.type === 'h' ? (
                  <h2 key={i} id={anchor(b.text)} className="scroll-mt-28 border-t border-line pt-10 font-display text-[clamp(1.6rem,2.6vw,2.1rem)] leading-tight text-ink !mt-12">
                    {b.text}
                  </h2>
                ) : (
                  <p key={i}>{b.text}</p>
                ),
              )}
            </div>
          </div>
        </div>
      </article>

      {/* keep reading, on the same dark band as the Learn page */}
      {others.length ? (
        <section className="mt-20 md:mt-28">
          <Wave />
          <div className="bg-ink pb-16 pt-12 text-paper md:pb-24 md:pt-16">
            <div className="container-x">
              <h2 className="font-display text-[clamp(2rem,4vw,3rem)] leading-none tracking-[-0.02em]">Keep reading</h2>
              <ul className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link to={`/journal/${o.slug}`} className="group block">
                      <Cover src={thumb(o.cover)} className="aspect-[3/2] rounded-[20px] bg-ink-2" imgClassName="transition-transform duration-700 group-hover:scale-105" />
                      <div className="mt-5 flex items-start justify-between gap-4">
                        <p className="font-display text-2xl leading-tight text-balance">{o.title}</p>
                        <Arrow className="mt-2 shrink-0 transition-transform duration-500 ease-[var(--ease-tide)] group-hover:-rotate-45" />
                      </div>
                      <p className="mt-2 text-sm text-paper/50">{o.minutes} min read</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}
    </Shell>
  )
}
