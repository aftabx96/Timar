import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { Navbar, Footer } from '../components/SiteChrome'
import { Button, CountUp, MaskLines } from '../components/ui'
import { SALTWATER_MARINA } from '../lib/sites'
import { PHOTOS, src, srcSet } from '../lib/fieldPhotos'

/*
  About Timar: what the project is, the partnership with Saltwater Marina, why the name (with the
  species that go into Timar plots), the vision, mission, goal and objectives, the student team.
  One dark block on the page (the goal); everything else is paper with thin rules.
*/

const ease = [0.22, 1, 0.36, 1]
const h2 = 'font-display text-[clamp(1.75rem,3.4vw,2.6rem)] leading-[1.04] tracking-[-0.015em]'
const label = 'text-sm text-muted'

export default function About() {
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView(), 60)
  }, [])
  return (
    <>
      <Navbar />
      <main className="pt-20 md:pt-24">
        <Intro />
        <Partnership />
        <Species />
        <Wide />
        <Purpose />
        <Objectives />
        <Team />
        <Closing />
      </main>
      <Footer />
    </>
  )
}

/* ---------------------------------------------------------------- intro */

function Intro() {
  return (
    <section className="container-x">
      {/* the promise on the left, the name explained like a dictionary entry, a tall creek photo on the right */}
      <div className="grid gap-10 md:grid-cols-[1.25fr_1fr] md:items-stretch lg:gap-16">
        <div className="flex flex-col">
          <MaskLines
            lines={['A record for every', 'mangrove planted on', 'the Karachi coast']}
            as="h1"
            className="font-display text-[clamp(2.2rem,4.6vw,3.6rem)] leading-[1.02] tracking-[-0.02em]"
          />
          <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-2">Built with Saltwater Marina and the people of Rehri Goth, who do the planting.</p>

          <motion.dl
            initial={{ clipPath: 'inset(0 100% 0 0)' }}
            animate={{ clipPath: 'inset(0 0% 0 0)' }}
            transition={{ duration: 1, delay: 0.6, ease }}
            className="mt-10 max-w-md border-t border-ink pt-4 md:mt-auto"
          >
            <dt className="flex items-baseline gap-3">
              <span className="font-display text-3xl">timar</span>
              <span className="text-sm text-muted">noun, Sindh coast</span>
            </dt>
            <dd className="mt-2 leading-relaxed text-ink-2">
              The local name for the grey mangrove, <i>Avicennia marina</i>, the hardy tree that holds most of the Indus Delta together.{' '}
              <a href="#species" className="link-grow pb-0.5 font-medium text-ink">
                More on the name
              </a>
            </dd>
          </motion.dl>
        </div>

        <figure className="flex flex-col">
          <motion.div
            className="relative min-h-[320px] flex-1 overflow-hidden rounded-[24px] bg-paper-3 md:min-h-[440px]"
            initial={{ clipPath: 'inset(100% 0 0 0)' }}
            animate={{ clipPath: 'inset(0% 0 0 0)' }}
            transition={{ duration: 1.1, delay: 0.15, ease }}
          >
            <img
              src={src(PHOTOS.creekBoatTall, 1600)}
              srcSet={srcSet(PHOTOS.creekBoatTall)}
              sizes="(min-width: 768px) 40vw, 100vw"
              alt={PHOTOS.creekBoatTall.alt}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: PHOTOS.creekBoatTall.focus }}
            />
          </motion.div>
          <Caption photo={PHOTOS.creekBoatTall}>In the creeks off Rehri Goth</Caption>
        </figure>
      </div>

      <div id="project" className="mt-16 grid scroll-mt-28 gap-8 border-t border-line pt-12 md:mt-20 md:grid-cols-[0.9fr_1.1fr] md:gap-16">
        <div>
          <p className="max-w-sm font-display text-[clamp(1.5rem,2.6vw,2rem)] leading-snug">Planting is the easy part. Knowing what survived is the hard part.</p>
          <Gallery />
        </div>
        <div className="max-w-2xl space-y-5 text-[1.05rem] leading-[1.7] text-ink-2">
          <p>
            A plantation drive on the Karachi coast usually ends the same way. Seedlings go into the mud, photos go into phone galleries, and a few months later
            nobody can say which plants survived, where exactly they were, or what happened to the rest.
          </p>
          <p>
            Timar fixes that. Every drive and every plot gets a record: where it was planted, when, by whom and with which species. At each survey visit a volunteer
            photographs the plot from the same marked stakes, so the photos line up visit after visit. People who adopt a mangrove or bring a group can follow their
            own plot instead of taking it on trust.
          </p>
          <dl className="space-y-3 border-t border-line pt-5 text-[0.95rem]">
            {[
              ['Now', 'Accounts, the public site, Learn, trip booking, volunteers, photo surveys and adoption.'],
              ['Next', 'Plant health checks from photos, satellite change detection, cutting reports and impact reports for companies.'],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[4rem_1fr] gap-4">
                <dt className="font-medium text-ink">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}

/*
  The same three field photos, twice: first as they end up after most drives (a loose pile in
  someone's phone), then as a Timar record (one plot, numbered stakes, a date). It sorts itself
  once when it comes into view; the switch lets you flip back and forth.
*/
const SHOTS = [
  { photo: PHOTOS.rows, file: 'IMG_4021.jpg', pile: { left: '2%', top: '5%', rotate: -7 }, row: { left: '0%' } },
  { photo: PHOTOS.seedlingStumpWide, file: 'IMG_4107.jpg', pile: { left: '46%', top: '0%', rotate: 6 }, row: { left: '34.5%' } },
  { photo: PHOTOS.propagulesSand, file: 'IMG_4188.jpg', pile: { left: '22%', top: '27%', rotate: -2 }, row: { left: '69%' } },
]

function Gallery() {
  const ref = useRef(null)
  const shown = useInView(ref, { once: true, margin: '0px 0px -120px 0px' })
  const [sorted, setSorted] = useState(null) // null until the reader picks; then their choice wins
  const tidy = sorted ?? shown
  return (
    <figure ref={ref} className="mt-8 max-w-lg">
      <div className="flex gap-1 rounded-full bg-paper-2 p-1 text-sm" role="group" aria-label="Show the photos">
        {[
          [false, 'In a phone gallery'],
          [true, 'In Timar'],
        ].map(([v, text]) => (
          <button
            key={text}
            type="button"
            onClick={() => setSorted(v)}
            aria-pressed={tidy === v}
            className={`h-9 flex-1 rounded-full transition-colors ${tidy === v ? 'bg-ink text-paper' : 'text-ink-2 hover:text-ink'}`}
          >
            {text}
          </button>
        ))}
      </div>

      {/* the frame is tall for the pile and short for the tidy row; padding in % follows the width */}
      <motion.div className="relative mt-4" initial={false} animate={{ paddingTop: tidy ? '29%' : '60%' }} transition={{ type: 'spring', stiffness: 120, damping: 22 }}>
        {SHOTS.map((s, i) => (
          <motion.div
            key={s.file}
            className="absolute"
            initial={false}
            animate={
              tidy
                ? { left: s.row.left, top: '0%', width: '31%', rotate: 0 }
                : { left: s.pile.left, top: s.pile.top, width: '50%', rotate: s.pile.rotate }
            }
            transition={{ type: 'spring', stiffness: 120, damping: 20, delay: tidy ? i * 0.08 : 0 }}
            style={{ zIndex: tidy ? 1 : i + 1 }}
          >
            <img
              src={src(s.photo, 800)}
              alt={s.photo.alt}
              loading="lazy"
              className="aspect-[3/2] w-full rounded-[10px] object-cover shadow-[0_6px_18px_-6px_rgba(19,41,29,0.35)]"
              style={{ objectPosition: s.photo.focus }}
            />
            <p className="mt-2 truncate text-xs text-muted">{tidy ? `Stake ${i + 1}` : s.file}</p>
          </motion.div>
        ))}
      </motion.div>
      <figcaption className="mt-3 border-t border-line pt-3 text-sm text-ink-2">
        {tidy ? 'One plot on Kaderu Island, planted 3 October 2026. Same stakes, same angle, every visit.' : 'No plot, no date, no count. Which ones are still alive?'}
      </figcaption>
    </figure>
  )
}

/* ---------------------------------------------------------- partnership */

const SPLIT = [
  ['Runs the plantation drives and mangrove safaris', 'Maps every plot with its species and planting date'],
  ['Grows seedlings in its own nursery', 'Keeps the survey photos from the marked stakes'],
  ['Plants and guards the sites on Kaderu Island', 'Shows adopters and companies their own plots'],
  ['Brings the Rehri Goth community and volunteers out to the creeks', 'Publishes past drives and articles in Learn'],
]

function Partnership() {
  const stats = [
    [SALTWATER_MARINA.planted, 'mangroves planted'],
    [SALTWATER_MARINA.drives, 'plantation drives'],
    [SALTWATER_MARINA.people, 'people brought to the creeks'],
  ]
  return (
    <section id="partnership" className="mt-16 scroll-mt-16 border-y border-line bg-paper-2/60 py-14 md:mt-20 md:py-20">
      <div className="container-x">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className={h2}>Saltwater Marina and Timar</h2>
            <div className="mt-6 max-w-xl space-y-4 leading-relaxed text-ink-2">
              <p>
                <a href={SALTWATER_MARINA.website} target="_blank" rel="noreferrer" className="link-grow pb-0.5 font-medium text-ink">
                  Saltwater Marina
                </a>{' '}
                is a community led conservation group from Rehri Goth, founded by {SALTWATER_MARINA.founder}. Its team works mainly on Kaderu Island, together with
                people from the Rehri Goth community.
              </p>
              <p>Saltwater Marina does the work in the mud. Timar keeps the record of that work, so a day of planting becomes something people can check years later.</p>
            </div>
            <dl className="mt-8 grid max-w-xl grid-cols-3 border-t border-ink pt-4">
              {stats.map(([n, what]) => (
                <div key={what} className="pr-4">
                  <dd className="font-display text-3xl sm:text-4xl">
                    <CountUp to={n} />
                  </dd>
                  <dt className="mt-1 text-sm text-muted">{what}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted">Figures published by Saltwater Marina.</p>
          </div>

          <TeamPhoto />
        </div>

        {/* who does what, side by side on one ruled table */}
        <div className="mt-14 md:mt-16">
          <div className="grid grid-cols-2 gap-6 border-b border-ink pb-3 md:gap-12">
            <p>
              <span className="font-display text-2xl">Saltwater Marina</span>
              <span className={`ml-2 ${label}`}>in the mud</span>
            </p>
            <p>
              <span className="font-display text-2xl">Timar</span>
              <span className={`ml-2 ${label}`}>on the record</span>
            </p>
          </div>
          <ul>
            {SPLIT.map(([mud, record]) => (
              <li key={mud} className="grid grid-cols-2 gap-6 border-b border-line py-3.5 text-ink-2 md:gap-12">
                <span>{mud}</span>
                <span>{record}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

// The Saltwater Marina team in the creek. The source is 600 px wide, so it is never shown larger than that.
function TeamPhoto() {
  const ref = useRef(null)
  const shown = useInView(ref, { once: true, margin: '0px 0px -60px 0px' })
  return (
    <figure ref={ref} className="mx-auto w-full max-w-[600px]">
      <motion.div
        className="aspect-[3/2] overflow-hidden rounded-[24px] bg-paper-3"
        initial={{ clipPath: 'inset(0 100% 0 0)' }}
        animate={shown ? { clipPath: 'inset(0 0% 0 0)' } : {}}
        transition={{ duration: 1.1, ease }}
      >
        <img
          src="/team/saltwater-marina-team.webp"
          width="600"
          height="400"
          alt="The Saltwater Marina team standing and sitting together in shallow water in front of the mangroves"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </motion.div>
      <figcaption className="mt-3 flex items-baseline justify-between gap-4 text-sm text-muted">
        <span>The Saltwater Marina team, out in the creek.</span>
        <a href={`https://instagram.com/${SALTWATER_MARINA.instagram}`} target="_blank" rel="noreferrer" className="link-grow shrink-0 pb-0.5">
          @{SALTWATER_MARINA.instagram}
        </a>
      </figcaption>
    </figure>
  )
}

/* --------------------------------------------------------------- species */

const SPECIES = [
  { name: 'Avicennia marina', common: 'Grey mangrove, locally timar', roots: 'Pencil roots that poke up through the mud to breathe', salt: 'Very high', share: 'Most of the delta', leaf: { w: 26, h: 54, tip: 0.2 } },
  { name: 'Rhizophora mucronata', common: 'Loop root mangrove', roots: 'Stilt roots that arch down from the trunk', salt: 'Moderate', share: 'Reintroduced in patches', leaf: { w: 34, h: 62, tip: 0.55 } },
  { name: 'Ceriops tagal', common: 'Spurred mangrove', roots: 'Short buttress and knee roots', salt: 'High', share: 'Rare, trial plots', leaf: { w: 30, h: 48, tip: 0.05 } },
  { name: 'Aegiceras corniculatum', common: 'River mangrove', roots: 'Shallow roots, grows as a shrub', salt: 'Lower, prefers fresher water', share: 'Creek heads only', leaf: { w: 32, h: 44, tip: 0.0 } },
]

function Leaf({ w, h, tip }) {
  const cx = 60
  const top = 60 - h / 2
  const bot = 60 + h / 2
  return (
    <svg viewBox="0 0 120 120" className="h-20 w-20" aria-hidden="true">
      <motion.path
        d={`M${cx} ${bot} C ${cx - w} ${bot - h * 0.35}, ${cx - w * 0.8} ${top + h * tip * 0.4}, ${cx} ${top} C ${cx + w * 0.8} ${top + h * tip * 0.4}, ${cx + w} ${bot - h * 0.35}, ${cx} ${bot} Z`}
        fill="var(--color-leaf-pale)"
        stroke="var(--color-leaf)"
        strokeWidth="1.6"
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.4, ease }}
      />
      <path d={`M${cx} ${bot + 10} L${cx} ${top + 6}`} stroke="var(--color-leaf)" strokeWidth="1.4" />
      {[0.3, 0.5, 0.7].map((t) => (
        <g key={t} stroke="var(--color-leaf)" strokeWidth="1" opacity=".6">
          <path d={`M${cx} ${bot - h * t} l ${-w * 0.45} ${-h * 0.12}`} />
          <path d={`M${cx} ${bot - h * t} l ${w * 0.45} ${-h * 0.12}`} />
        </g>
      ))}
    </svg>
  )
}

/*
  The grey mangrove in 3D, with four parts you can tap. The tree and the list beside it move
  together: tapping a dot opens that part in the list, and picking a part turns the tree to face you.
*/
const PARTS = [
  {
    key: 'leaves',
    at: [86, 186, 58],
    name: 'Leaves that sweat salt',
    body: 'The tree drinks sea water and pushes the extra salt out through tiny glands on its leaves. On a dry day you can see the salt crystals on the underside.',
  },
  {
    key: 'seed',
    at: [-20, 134, 68],
    name: 'A seed that starts growing on the tree',
    body: 'The seed begins to sprout while it still hangs on the branch. It drops, floats on the tide and roots wherever it lodges in soft mud. These are what volunteers plant on a drive.',
  },
  {
    key: 'roots',
    at: [-58, 10, 72],
    name: 'Roots that breathe',
    body: 'The mud has almost no air in it, so the roots send up pencil thin shoots that stick out above the mud. At low tide they take in air for the whole tree.',
  },
  {
    key: 'tide',
    at: [120, 0, 105],
    name: 'Lives in the tide',
    body: 'The sea covers its roots at high tide and pulls back at low tide. The roots slow the water down, so silt settles and the shore builds up instead of washing away.',
  },
]

/*
  The tree is a set of points in 3D (x right, y up, z towards you, the mud at y = 0).
  Turning it is a rotation around the trunk; each frame the points are projected to the
  flat drawing and painted back to front, so the crown hides what is behind it.
*/
const rand = (i) => {
  const v = Math.sin(i * 12.9898) * 43758.5453
  return v - Math.floor(v)
}
// The crown is a handful of uneven lobes (one per main limb), each covered in small leaf clusters.
// A real grey mangrove crown is lumpy and see-through at the edges, not one smooth ball.
const LOBES = [
  { c: [0, 205, 0], r: 50 },
  { c: [62, 180, 22], r: 46 },
  { c: [-60, 184, -18], r: 47 },
  { c: [16, 178, -64], r: 43 },
  { c: [-22, 172, 62], r: 43 },
  { c: [74, 166, -42], r: 36 },
  { c: [-74, 164, 42], r: 36 },
]
const BLOBS = LOBES.flatMap((lobe, li) => {
  const n = Math.round(lobe.r * 0.9)
  return Array.from({ length: n }, (_, i) => {
    const ny = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - ny * ny)
    const t = i * 2.39996 + li
    const push = 0.78 + rand(li * 100 + i) * 0.3
    const nx = Math.cos(t) * r
    const nz = Math.sin(t) * r
    return {
      n: [nx, ny, nz],
      at: [lobe.c[0] + nx * lobe.r * push, lobe.c[1] + ny * lobe.r * 0.62 * push, lobe.c[2] + nz * lobe.r * push],
      r: 7 + rand(li * 100 + i + 50) * 6,
      hue: 84 + rand(li * 100 + i + 70) * 22,
    }
  }).filter((b) => b.n[1] > -0.55)
})
// trunk leans a little and forks at about 90; every lobe gets a limb in two pieces
const TRUNK = [
  [0, 0, 0],
  [4, 40, 2],
  [-1, 70, -2],
  [2, 92, 0],
]
const LIMBS = LOBES.map(({ c, r }) => {
  const mid = [c[0] * 0.38, 122 + (c[1] - 150) * 0.3, c[2] * 0.38]
  const end = [c[0] * 0.78, c[1] - r * 0.3, c[2] * 0.78]
  return [TRUNK[3], mid, end]
})
// pencil roots: thick near the trunk, thinning out towards the water
const ROOTS = Array.from({ length: 150 }, (_, i) => {
  const t = rand(i + 200) * Math.PI * 2
  const d = 20 + Math.pow(rand(i + 300), 0.8) * 112
  return { x: Math.cos(t) * d, z: Math.sin(t) * d, h: (6 + rand(i + 400) * 11) * (1 - d / 260) }
})
// cable roots run out just under the mud, the pencil roots grow up from them
const CABLES = Array.from({ length: 8 }, (_, i) => {
  const t = (i / 8) * Math.PI * 2 + rand(i + 500) * 0.4
  return [0, 0.45, 1].map((f) => [Math.cos(t + f * 0.25) * 118 * f, 0, Math.sin(t + f * 0.25) * 118 * f])
})
const LIGHT = [-0.35, 0.78, 0.52] // from above, a little in front and to the left
const BARK = 'hsl(30 9% 38%)'

const TILT = 0.32
const project = ([x, y, z], a) => {
  const xr = x * Math.cos(a) + z * Math.sin(a)
  const zr = -x * Math.sin(a) + z * Math.cos(a)
  const depth = zr * Math.cos(TILT) + y * Math.sin(TILT)
  const k = 700 / (700 - depth)
  return { x: 200 + xr * k, y: 280 - (y * Math.cos(TILT) - zr * Math.sin(TILT)) * k, depth, k }
}
const clamp = (v) => Math.max(0, Math.min(1, v))
const lerp = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t)

function TreeParts() {
  const [open, setOpen] = useState('leaves')
  const [, setFrame] = useState(0)
  const box = useRef(null)
  const visible = useInView(box, { margin: '0px 0px -60px 0px' })
  // angle, spin speed, drag and grow live in a ref so the frame loop does not restart
  const st = useRef({ angle: 0.6, vel: 0, drag: null, target: null, spin: true, grow: 0 })
  const s = st.current

  useEffect(() => {
    if (!visible) return undefined
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf
    let last = performance.now()
    const born = last - s.grow * 1800 // the tree grows in 1.8 s of real time, however few frames the browser gives us
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const before = s.angle + s.grow
      if (s.grow < 1) s.grow = still ? 1 : Math.min(1, (now - born) / 1800)
      if (!s.drag) {
        if (s.target !== null) {
          const d = Math.atan2(Math.sin(s.target - s.angle), Math.cos(s.target - s.angle))
          s.angle += d * Math.min(1, dt * 5)
          if (Math.abs(d) < 0.003) s.target = null
        } else if (Math.abs(s.vel) > 0.02) {
          s.angle += s.vel * dt
          s.vel *= Math.pow(0.05, dt)
        } else if (s.spin && !still) {
          s.angle += 0.16 * dt
        }
      }
      if (s.angle + s.grow !== before) setFrame((f) => f + 1)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [visible, s])

  const choose = (part) => {
    setOpen(part.key)
    s.spin = false
    s.vel = 0
    s.target = Math.atan2(-part.at[0], part.at[2]) // turn the tree so this part faces you
  }
  const down = (e) => {
    s.drag = { x: e.clientX, t: performance.now() }
    s.spin = false
    s.target = null
    s.vel = 0
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e) => {
    if (!s.drag) return
    const now = performance.now()
    const da = ((e.clientX - s.drag.x) / box.current.offsetWidth) * Math.PI * 1.6
    s.angle += da
    s.vel = da / Math.max(0.016, (now - s.drag.t) / 1000)
    s.drag = { x: e.clientX, t: now }
    setFrame((f) => f + 1)
  }
  const up = () => {
    s.drag = null
  }
  const key = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    s.spin = false
    s.target = (s.target ?? s.angle) + (e.key === 'ArrowLeft' ? -0.5 : 0.5)
  }

  const { angle, grow } = s
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const items = []
  const line = (key, p, q, width, color, d) => items.push({ d, el: <line key={key} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={color} strokeWidth={width} strokeLinecap="round" /> })
  const gr = clamp((grow - 0.15) / 0.35)
  const flat = []
  if (gr)
    CABLES.forEach((c, i) => {
      const pts = c.map((q) => project([q[0] * gr, 0, q[2] * gr], angle))
      flat.push(<path key={`c${i}`} d={`M${pts[0].x} ${pts[0].y} Q ${pts[1].x} ${pts[1].y} ${pts[2].x} ${pts[2].y}`} stroke="hsl(32 14% 48%)" strokeOpacity=".55" strokeWidth="2" fill="none" />)
    })
  ROOTS.forEach((r, i) => {
    const g = clamp((grow - 0.2 - (i % 50) * 0.006) / 0.3)
    if (!g) return
    const a = project([r.x, 0, r.z], angle)
    const b = project([r.x, r.h * g, r.z], angle)
    line(`r${i}`, a, b, 1.5 * a.k, 'hsl(30 12% 30%)', a.depth)
  })
  // trunk: dark bark with a lighter stripe on the lit side, so it reads as round
  const gt = clamp(grow / 0.35)
  TRUNK.slice(1).forEach((q, i) => {
    const part = clamp(gt * 3 - i)
    if (!part) return
    const a = project(TRUNK[i], angle)
    const b = project(lerp(TRUNK[i], q, part), angle)
    const w = 10 - i * 1.6
    line(`t${i}`, a, b, w, BARK, 0.1)
    items.push({ d: 0.2, el: <line key={`th${i}`} x1={a.x - w * 0.22} y1={a.y} x2={b.x - w * 0.22} y2={b.y} stroke="hsl(35 10% 60%)" strokeWidth={w * 0.28} strokeLinecap="round" /> })
  })
  const gl = clamp((grow - 0.3) / 0.3)
  if (gl)
    LIMBS.forEach((limb, i) => {
      const a = project(limb[0], angle)
      const m = project(lerp(limb[0], limb[1], Math.min(1, gl * 2)), angle)
      line(`la${i}`, a, m, 4.6 * a.k, BARK, (a.depth + m.depth) / 2)
      if (gl > 0.5) {
        const e = project(lerp(limb[1], limb[2], (gl - 0.5) * 2), angle)
        line(`lb${i}`, m, e, 2.6 * m.k, BARK, (m.depth + e.depth) / 2)
      }
    })
  BLOBS.forEach((b, i) => {
    const g = clamp((grow - 0.45 - (i % 60) * 0.004) / 0.35)
    if (!g) return
    const p = project(b.at, angle)
    // turn the cluster's normal with the tree, then light it: lit clusters pale grey green, shaded ones deep green
    const nx = b.n[0] * cos + b.n[2] * sin
    const nz = -b.n[0] * sin + b.n[2] * cos
    const lit = Math.max(0, nx * LIGHT[0] + b.n[1] * LIGHT[1] + nz * LIGHT[2])
    const back = clamp((p.depth + 120) / 240) // clusters at the back sit in the crown's shade
    const light = 16 + lit * 34 + back * 10
    const size = b.r * p.k * (1 - Math.pow(1 - g, 3))
    items.push({
      d: p.depth,
      el: <ellipse key={`l${i}`} cx={p.x} cy={p.y} rx={size * 1.25} ry={size * 0.8} fill={`hsl(${b.hue} ${20 + lit * 10}% ${light}%)`} />,
    })
  })
  if (grow > 0.85) {
    const top = project([-20, 156, 66], angle)
    const pod = project([-20, 136, 68], angle)
    items.push({
      d: pod.depth,
      el: (
        <g key="seed">
          <line x1={top.x} y1={top.y} x2={pod.x} y2={pod.y - 8 * pod.k} stroke={BARK} strokeWidth="1.2" />
          <ellipse cx={pod.x} cy={pod.y} rx={5 * pod.k} ry={8.5 * pod.k} fill="hsl(78 38% 58%)" stroke="hsl(90 30% 34%)" />
        </g>
      ),
    })
  }
  items.sort((p, q) => p.d - q.d)
  const ground = project([0, 0, 0], angle)

  return (
    <div className="mt-10 grid gap-8 md:grid-cols-[1.15fr_1fr] md:items-center md:gap-14">
      <div
        ref={box}
        tabIndex={0}
        role="group"
        aria-label="The grey mangrove in 3D. Drag, or use the left and right arrow keys, to turn it."
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        className="relative cursor-grab touch-pan-y select-none overflow-hidden rounded-[24px] bg-paper-2 outline-none focus-visible:ring-2 focus-visible:ring-ink active:cursor-grabbing"
      >
        <svg viewBox="0 0 400 340" className="block w-full" aria-hidden="true">
          <defs>
            <radialGradient id="mud" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="hsl(34 14% 60%)" />
              <stop offset="70%" stopColor="hsl(38 14% 70%)" />
              <stop offset="100%" stopColor="hsl(40 16% 78%)" />
            </radialGradient>
            <filter id="soft" x="-20%" y="-50%" width="140%" height="200%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
          </defs>
          <ellipse cx={ground.x} cy={ground.y} rx={172} ry={172 * Math.sin(TILT)} fill="var(--color-tide-pale)" />
          {[150, 162].map((r) => (
            <ellipse key={r} cx={ground.x} cy={ground.y} rx={r} ry={r * Math.sin(TILT)} fill="none" stroke="var(--color-tide)" strokeOpacity=".22" />
          ))}
          <ellipse cx={ground.x} cy={ground.y} rx={130} ry={130 * Math.sin(TILT)} fill="url(#mud)" />
          {/* the crown's shadow, thrown back and to the right by the light */}
          {grow > 0.5 ? <ellipse cx={ground.x + 14} cy={ground.y - 4} rx={100 * clamp((grow - 0.5) * 2)} ry={30} fill="hsl(140 30% 12%)" opacity=".22" filter="url(#soft)" /> : null}
          {flat}
          {items.map((it) => it.el)}
        </svg>
        <p className="pointer-events-none absolute left-5 top-4 hidden text-sm text-muted md:block">Drag to turn the tree</p>

        {PARTS.map((p) => {
          const at = project(p.at, angle)
          const behind = at.depth < -30
          const on = open === p.key
          return (
            <button
              key={p.key}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => choose(p)}
              aria-label={p.name}
              aria-pressed={on}
              className={`group absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition-opacity duration-300 ${grow < 1 ? 'opacity-0' : behind ? 'opacity-30' : ''}`}
              style={{ left: `${(at.x / 400) * 100}%`, top: `${(at.y / 340) * 100}%` }}
            >
              <span
                className={`h-4 w-4 rounded-full border-2 transition-transform duration-200 ${
                  on ? 'scale-125 border-paper bg-ink shadow-[0_2px_8px_rgba(19,41,29,0.35)]' : 'border-ink bg-paper group-hover:scale-125'
                }`}
              />
            </button>
          )
        })}
      </div>

      <ul className="border-t border-ink">
        {PARTS.map((p) => {
          const on = open === p.key
          return (
            <li key={p.key} className="border-b border-line">
              <button type="button" onClick={() => choose(p)} aria-expanded={on} className="flex w-full items-center justify-between gap-4 py-4 text-left">
                <span className={`font-display text-xl leading-tight transition-colors ${on ? 'text-ink' : 'text-ink-3 hover:text-ink'}`}>{p.name}</span>
                <span className={`h-2 w-2 shrink-0 rounded-full transition-colors ${on ? 'bg-leaf' : 'bg-line'}`} aria-hidden="true" />
              </button>
              <AnimatePresence initial={false}>
                {on ? (
                  <motion.p key="body" initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.4, ease }} className="overflow-hidden">
                    <span className="block max-w-md pb-5 leading-relaxed text-ink-2">{p.body}</span>
                  </motion.p>
                ) : null}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Species() {
  return (
    <section id="species" className="scroll-mt-16 py-14 md:py-20">
      <div className="container-x">
        <div className="grid gap-6 md:grid-cols-2 md:items-end">
          <h2 className={h2}>Why the name</h2>
          <p className="max-w-md leading-relaxed text-ink-2">
            Along the Sindh coast, <span className="font-medium text-ink">timar</span> is the everyday name for the grey mangrove, the hardy tree that holds most of
            the Indus Delta together. Turn the tree and tap the marked parts to see how it lives in the sea.
          </p>
        </div>

        <TreeParts />

        <p className="mt-16 border-t border-line pt-6 font-display text-2xl md:mt-20">The species that go into Timar plots</p>

        {/* a row on desktop, a swipeable strip on phones */}
        <ul className="-mx-5 mt-6 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {SPECIES.map((s, i) => (
            <li key={s.name} className={`w-[78%] shrink-0 snap-start border-t pt-5 sm:w-auto ${i === 0 ? 'border-ink' : 'border-line'}`}>
              <Leaf {...s.leaf} />
              <p className="mt-3 font-display text-xl leading-tight">
                <i>{s.name}</i>
              </p>
              <p className="mt-1 text-sm text-ink-2">
                {s.common}
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                {[
                  ['Roots', s.roots],
                  ['Salt', s.salt],
                  ['Where', s.share],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[3.5rem_1fr] gap-2">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-ink-2">{v}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------ wide photo */

// camera file and time under each field photo, the way the survey record keeps them
function Caption({ photo, children }) {
  return (
    <figcaption className="mt-3 flex flex-wrap gap-x-3 text-sm text-muted">
      <span className="tabular-nums">
        {photo.file.toUpperCase()}, {photo.time}
      </span>
      <span>{children}</span>
    </figcaption>
  )
}

// a breath between the species and the purpose: the flat the new plants go into
function Wide() {
  const ref = useRef(null)
  const shown = useInView(ref, { once: true, margin: '0px 0px -80px 0px' })
  return (
    <figure ref={ref} className="container-x pb-14 md:pb-20">
      <motion.div
        className="relative aspect-[4/3] overflow-hidden rounded-[24px] bg-paper-3 sm:aspect-[21/9]"
        initial={{ clipPath: 'inset(0 0 0 100%)' }}
        animate={shown ? { clipPath: 'inset(0 0 0 0%)' } : {}}
        transition={{ duration: 1.2, ease }}
      >
        <motion.img
          src={src(PHOTOS.rows, 1600)}
          srcSet={srcSet(PHOTOS.rows)}
          sizes="100vw"
          alt={PHOTOS.rows.alt}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: PHOTOS.rows.focus }}
          initial={{ scale: 1.08 }}
          animate={shown ? { scale: 1 } : {}}
          transition={{ duration: 1.6, ease }}
        />
      </motion.div>
      <Caption photo={PHOTOS.rows}>New plants in rows across the sand flat</Caption>
    </figure>
  )
}

/* ------------------------------------------------- vision, mission, goal */

function Purpose() {
  const ref = useRef(null)
  const shown = useInView(ref, { once: true, margin: '0px 0px -80px 0px' })
  return (
    <section id="purpose" className="scroll-mt-16 border-t border-line py-14 md:py-20">
      <div className="container-x">
        <dl className="grid gap-10 md:grid-cols-2 md:gap-16">
          {[
            ['Vision', 'A Karachi coastline where the mangrove forest grows back, and every tree planted for it can be accounted for.'],
            ['Mission', 'Give every plantation drive and plot an open, photo backed record, so the people who plant, fund and protect mangroves can see what their effort became.'],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className={label}>{k}</dt>
              <dd className="mt-3 font-display text-[clamp(1.3rem,2vw,1.6rem)] leading-snug">{v}</dd>
            </div>
          ))}
        </dl>

        {/* the goal, said plainly and big: the one dark block on the page */}
        <div ref={ref} className="mt-12 overflow-hidden rounded-[24px] bg-ink px-7 py-12 text-paper sm:px-12 md:mt-16 md:py-14">
          <blockquote className="max-w-4xl font-display text-[clamp(1.6rem,3.2vw,2.6rem)] leading-[1.08] tracking-[-0.015em]">
            {['The goal was never appreciation,', 'but contribution to a great cause,', 'for us and for the generations to come.'].map((line, i) => (
              <span key={i} className="block overflow-hidden pb-[0.08em]">
                <motion.span className="block" initial={{ y: '105%' }} animate={shown ? { y: 0 } : { y: '105%' }} transition={{ duration: 0.9, delay: i * 0.12, ease }}>
                  {line}
                </motion.span>
              </span>
            ))}
          </blockquote>
          <div className="mt-10 grid gap-4 border-t border-paper/15 pt-6 sm:grid-cols-[auto_1fr] sm:items-end sm:gap-10">
            <p className="font-display text-[clamp(2rem,4vw,3rem)] leading-none">{(SALTWATER_MARINA.goal / 1_000_000).toLocaleString()} million</p>
            <p className="max-w-md leading-relaxed text-paper/75">
              mangroves is what Saltwater Marina has set out to plant by {SALTWATER_MARINA.goalYear}. Timar exists to make sure each one of them is on the record.
            </p>
          </div>
          <p className="mt-6 text-xs text-paper/60">
            Target published by{' '}
            <a href={SALTWATER_MARINA.website} target="_blank" rel="noreferrer" className="link-grow pb-0.5">
              Saltwater Marina
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------ objectives */

const OBJECTIVES = [
  ['Record every plot', 'Map each plantation plot with its location, boundary, species, planting date and the people responsible.'],
  ['Photograph, not guess', 'Track survival through repeat photos from fixed stakes at every survey visit, instead of counting plants by hand.'],
  ['Show adopters their trees', 'Let people and companies adopt mangroves and follow the exact plot their money planted.'],
  ['Organise the field work', 'Handle trip bookings, volunteer requests, field tasks and survey checks in one place.'],
  ['Teach the coast', 'Publish past drives and articles so more people understand why the delta needs its mangroves.'],
  ['Prepare for the next phase', 'Build the base for plant health checks from photos and satellite monitoring of the forest.'],
]

function Objectives() {
  return (
    <section id="objectives" className="scroll-mt-16 pb-14 md:pb-20">
      <div className="container-x">
        <div className="grid gap-4 md:grid-cols-2 md:items-end">
          <h2 className={h2}>What Timar sets out to do</h2>
          <p className="max-w-md leading-relaxed text-ink-2">Six objectives, across both phases of the project.</p>
        </div>
        <ul className="mt-10 grid gap-x-12 border-t border-ink sm:grid-cols-2 lg:grid-cols-3">
          {OBJECTIVES.map(([title, body]) => (
            <li key={title} className="border-b border-line py-6">
              <h3 className="font-display text-xl leading-tight">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ team */

const TEAM = ['Aftab Ahmed Samoo', 'Haseeb Mudasir']

function Team() {
  return (
    <section id="team" className="scroll-mt-16 border-t border-line bg-paper-2/60 py-14 md:py-20">
      <div className="container-x grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <div>
          <h2 className={h2}>The team behind the record</h2>
          <p className="mt-5 max-w-md leading-relaxed text-ink-2">
            Timar is the final year project of two Computer Science students at SZABIST University, Karachi, built together with Saltwater Marina.
          </p>
        </div>
        <div>
          <ul className="grid gap-px overflow-hidden border-y border-ink sm:grid-cols-2">
            {TEAM.map((name, i) => (
              <li key={name} className="py-5 sm:pr-6 sm:[&+li]:border-l sm:[&+li]:border-line sm:[&+li]:pl-6">
                <MaskLines lines={[name]} as="h3" delay={i * 0.1} className="font-display text-[clamp(1.5rem,2.4vw,1.9rem)] leading-[1.1]" />
                <p className="mt-1 text-sm text-muted">BS Computer Science</p>
              </li>
            ))}
          </ul>
          <dl className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3">
            {[
              ['University', 'SZABIST, Karachi'],
              ['Project', 'Final year, 2026'],
              ['Partner', 'Saltwater Marina'],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className={label}>{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- closing */

function Closing() {
  return (
    <section className="py-14 md:py-20">
      <div className="container-x grid items-center gap-8 md:grid-cols-[auto_1fr] md:gap-16">
        <img
          src={src(PHOTOS.seedlingHands, 800)}
          srcSet={srcSet(PHOTOS.seedlingHands)}
          sizes="(min-width: 768px) 288px, 100vw"
          alt={PHOTOS.seedlingHands.alt}
          loading="lazy"
          className="aspect-square w-full max-w-[18rem] rounded-[24px] object-cover"
          style={{ objectPosition: PHOTOS.seedlingHands.focus }}
        />
        <div>
          <h2 className="font-display text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.02] tracking-[-0.02em] text-balance">Come and plant one with us</h2>
          <p className="mt-3 max-w-md leading-relaxed text-ink-2">Adopt a mangrove, book a seat on a drive, or volunteer in the creeks. It starts with an account.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button to="/signup" arrow>
              Create account
            </Button>
            <Button to="/journal" variant="outline">
              Read Learn
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
