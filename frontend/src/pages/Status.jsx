import { useCallback, useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Navbar, Footer } from '../components/SiteChrome'
import { Button } from '../components/ui'

/*
  /status: a page for people asking "is Timar working?". It calls /api/health (which machines
  read as JSON) and draws the answer as three young mangroves on the mud: the website, the server
  and the database. Upright and green is working, drooping is slow, a cut stump is down, a bare shoot is no answer yet.
*/

const SLOW_MS = 1500
const GIVE_UP_MS = 25_000 // the free database can need several seconds to wake up
const ease = [0.22, 1, 0.36, 1]

const WORD = { wait: 'Checking', ok: 'Working', slow: 'Slow', down: 'Down', unknown: 'Not known' }
// on the ink band, so these are the light versions of leaf, amber and rust
const WORD_COLOR = { wait: 'text-paper/70', ok: 'text-leaf-2', slow: 'text-amber-pale', down: 'text-[#f0a585]', unknown: 'text-paper/70' }

// where each leaf joins the stem, its size, the side it grows on, and how far it turns upward
const LEAVES = [
  { y: 128, size: 0.8, side: -1 },
  { y: 120, size: 0.86, side: 1 },
  { y: 88, size: 1, side: -1 },
  { y: 80, size: 0.96, side: 1 },
  { y: 52, size: 0.7, side: -1 },
  { y: 50, size: 0.72, side: 1 },
  { y: 44, size: 0.62, side: 1, turn: -56 },
]
const ROOTS = ['M80 158 C62 160 50 176 46 200', 'M80 150 C100 154 112 174 116 200', 'M80 170 C72 174 66 186 64 200', 'M80 168 C90 172 96 186 98 200']

function Plant({ state, delay }) {
  const still = useReducedMotion()
  const t = (duration, wait = 0) => (still ? { duration: 0 } : { duration, delay: state === 'wait' ? 0 : delay + wait, ease })

  if (state === 'down') {
    return (
      <svg viewBox="0 0 160 200" className="h-full w-full" aria-hidden="true">
        <path d="M66 200 C68 186 68 172 67 154 L94 148 C93 170 94 186 98 200 Z" fill="var(--color-silt)" />
        <path d="M68 176 C54 178 44 188 40 200 M95 172 C108 176 118 188 122 200" fill="none" stroke="var(--color-silt)" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="80.5" cy="151" rx="14" ry="5" transform="rotate(-12 80.5 151)" fill="var(--color-amber-pale)" stroke="var(--color-silt)" strokeWidth="2" />
        <ellipse cx="80.5" cy="151" rx="6" ry="2" transform="rotate(-12 80.5 151)" fill="none" stroke="var(--color-silt)" strokeWidth="1.5" />
      </svg>
    )
  }

  const grown = state === 'ok' || state === 'slow' // otherwise only a bare shoot
  return (
    <svg viewBox="0 0 160 200" className="h-full w-full overflow-visible" aria-hidden="true">
      {ROOTS.map((d) => (
        <motion.path key={d} d={d} fill="none" stroke="var(--color-ink-2)" strokeWidth="3" strokeLinecap="round" initial={false} animate={{ pathLength: grown ? 1 : 0, opacity: grown ? 1 : 0 }} transition={t(0.6)} />
      ))}
      <motion.path
        d="M80 200 C82 160 77 120 80 42"
        fill="none"
        stroke="var(--color-ink-2)"
        strokeWidth="5"
        strokeLinecap="round"
        initial={false}
        animate={{ pathLength: grown ? 1 : 0.28 }}
        transition={t(0.9)}
      />
      {LEAVES.map((l, i) => (
        <g key={i} transform={`translate(80 ${l.y}) scale(${l.side * l.size} ${l.size}) rotate(${l.turn ?? 0})`}>
          <motion.path
            d="M0 0 C10 -24 36 -36 62 -30 C54 -8 28 6 0 0 Z"
            fill={state === 'slow' ? 'var(--color-silt)' : i % 2 ? 'var(--color-leaf-2)' : 'var(--color-leaf)'}
            style={{ originX: 0, originY: 1 }}
            initial={false}
            animate={{ scale: grown ? 1 : 0, rotate: state === 'slow' ? (l.turn ? 105 : 58) : 0 }}
            transition={t(0.7, 0.25 + i * 0.07)}
          />
        </g>
      ))}
    </svg>
  )
}

const stateOf = (ms) => (ms >= SLOW_MS ? 'slow' : 'ok')

// What the visitor reads for each result: a headline, and what they can do about it.
function words(check) {
  if (!check) return ['Checking Timar', 'Asking the server and the database. This can take a few seconds if nobody has visited for a while.']
  if (!check.server) return ['Timar cannot be reached', 'The server did not answer, so signing in and saving will not work right now. Check your connection, then try again in a minute.']
  if (!check.database) return ['The records are offline', 'The server is up but the database is not answering, so plots and accounts will not load. Try again in a minute.']
  if (check.serverMs >= SLOW_MS || check.databaseMs >= SLOW_MS) return ['Timar is up, but slow', 'Everything answered, just not quickly. It is often faster on a second try, once the database is awake.']
  return ['Timar is running', 'The website, the server and the database all answered. You can sign in, adopt and log field work as usual.']
}

export default function Status() {
  const [check, setCheck] = useState(null) // null while checking

  const run = useCallback(async () => {
    setCheck(null)
    const started = performance.now()
    try {
      const res = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(GIVE_UP_MS) })
      const body = await res.json()
      if (!body.database) throw new Error('not an answer from Timar')
      const total = Math.round(performance.now() - started)
      // the database's share is taken off, so each figure is that part's own time
      setCheck({ server: true, serverMs: Math.max(0, total - body.databaseMs), database: body.database === 'ok', databaseMs: body.databaseMs, at: new Date() })
    } catch {
      setCheck({ server: false, database: false, at: new Date() })
    }
  }, [])
  useEffect(() => {
    run()
  }, [run])

  const [headline, note] = words(check)
  const server = !check ? 'wait' : check.server ? stateOf(check.serverMs) : 'down'
  // with the server down nobody could ask the database, so the page does not claim it failed too
  const database = !check ? 'wait' : check.database ? stateOf(check.databaseMs) : check.server ? 'down' : 'unknown'
  const parts = [
    { name: 'Website', about: 'Every page you can read here.', state: 'ok', detail: 'This page loaded' },
    { name: 'Server', about: 'Sign in, adoptions, trips and surveys.', state: server, detail: check && (check.server ? `Answered in ${check.serverMs}\u00a0ms` : 'No answer') },
    {
      name: 'Database',
      about: 'Where plots, payments and photos are kept.',
      state: database,
      detail: check && (check.database ? `Answered in ${check.databaseMs}\u00a0ms` : check.server ? 'No answer' : 'Could not be asked'),
    },
  ]

  return (
    <>
      <Navbar />
      <main className="pt-28 md:pt-32">
        <section className="container-x grid gap-x-12 gap-y-8 md:grid-cols-12 md:items-end">
          <div className="md:col-span-8" role="status">
            <h1 className="flex min-h-[2em] items-end font-display text-[clamp(2.6rem,6.4vw,5.2rem)] leading-[1] tracking-[-0.02em] text-balance md:min-h-0">{headline}</h1>
            <p className="mt-5 min-h-[4.9em] max-w-[34rem] text-lg leading-relaxed text-ink-2 md:min-h-[3.3em]">{note}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 md:col-span-4 md:flex-col md:items-end md:pb-2">
            <Button onClick={run} loading={!check}>
              Check again
            </Button>
            <p className="text-sm tabular-nums text-muted">{check ? `Last checked at ${check.at.toLocaleTimeString('en-GB')}` : 'Checking now'}</p>
          </div>
        </section>

        {/* the three plants stand on the mud; their names are written in it, right below each one */}
        <section className="mt-10 md:mt-12" aria-label="Each part of Timar">
          <div className="container-x grid grid-cols-3 gap-3 md:gap-12">
            {parts.map((p, i) => (
              <div key={p.name} className="-mb-4 h-40 md:-mb-6 md:h-64">
                <Plant state={p.state} delay={i * 0.14} />
              </div>
            ))}
          </div>
          <svg viewBox="0 0 200 20" preserveAspectRatio="none" className="relative z-10 -mb-px block h-5 w-full md:h-7" aria-hidden="true">
            <path d="M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z" fill="var(--color-ink)" />
          </svg>
          <div className="relative z-10 bg-ink text-paper">
            <ul className="container-x grid grid-cols-3 gap-3 pb-20 pt-6 text-center md:gap-12 md:pb-24 md:pt-8">
              {parts.map((p) => (
                <li key={p.name}>
                  <h2 className="font-display text-xl md:text-3xl">{p.name}</h2>
                  <p className={`mt-1 font-medium md:text-lg ${WORD_COLOR[p.state]}`}>{WORD[p.state]}</p>
                  <p className="mt-3 min-h-[2.6em] text-sm leading-snug tabular-nums text-paper/75 md:min-h-[1.4em]">{p.detail}</p>
                  <p className="mx-auto mt-1 hidden max-w-[17rem] text-sm leading-snug text-paper/75 md:block">{p.about}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
