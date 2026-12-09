import { useCallback, useEffect, useState } from 'react'
import { Navbar, Footer } from '../components/SiteChrome'
import { Button } from '../components/ui'

/*
  /status: a page for people asking "is Timar working?". It calls /api/health (which machines
  read as JSON) and shows the answer in words: the website, the API and the database, with how
  long each took. Neon's free database sleeps when nobody uses it, so a slow first answer is normal.
*/

const SLOW_MS = 1500

const TONE = {
  ok: { dot: 'bg-leaf', text: 'text-leaf' },
  slow: { dot: 'bg-amber', text: 'text-amber' },
  down: { dot: 'bg-rust', text: 'text-rust' },
  wait: { dot: 'bg-line animate-pulse', text: 'text-muted' },
}

function Row({ name, about, state, word, detail }) {
  const tone = TONE[state]
  return (
    <li className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 border-t border-line py-6 last:border-b">
      <div>
        <p className="font-display text-2xl">{name}</p>
        <p className="mt-1 text-sm text-muted">{about}</p>
      </div>
      <div className="text-right">
        <p className={`inline-flex items-center gap-2 font-medium ${tone.text}`}>
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${tone.dot}`} />
          {word}
        </p>
        {detail ? <p className="mt-1 text-sm tabular-nums text-muted">{detail}</p> : null}
      </div>
    </li>
  )
}

export default function Status() {
  const [check, setCheck] = useState(null) // null while checking
  const run = useCallback(async () => {
    setCheck(null)
    const started = performance.now()
    try {
      const res = await fetch('/api/health', { cache: 'no-store' })
      const body = await res.json().catch(() => ({}))
      setCheck({ api: true, database: body.database === 'ok', dbMs: body.databaseMs, apiMs: Math.round(performance.now() - started), at: new Date() })
    } catch {
      setCheck({ api: false, database: false, at: new Date() })
    }
  }, [])
  useEffect(() => {
    run()
  }, [run])

  const waiting = !check
  const allGood = check?.api && check?.database
  const headline = waiting ? 'Checking Timar…' : allGood ? 'Timar is running.' : check.api ? 'The database is not answering.' : 'Timar cannot be reached.'
  const note = waiting
    ? 'Asking the server and the database.'
    : allGood
      ? 'Everything answered. You can sign in, adopt and log field work as usual.'
      : 'Nothing you saved is lost. Wait a minute and check again; the free database can take a few seconds to wake up.'

  const speed = (ms) => (ms >= SLOW_MS ? 'slow' : 'ok')
  const api = waiting ? 'wait' : check.api ? speed(check.apiMs) : 'down'
  const db = waiting ? 'wait' : check.database ? speed(check.dbMs) : 'down'
  const word = (state) => ({ ok: 'Working', slow: 'Working, slowly', down: 'Down', wait: 'Checking' })[state]

  return (
    <>
      <Navbar />
      <main className="container-x pb-28 pt-32 md:pt-40">
        <div className="max-w-3xl">
          <h1 className="font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[1.02] tracking-[-0.02em]" aria-live="polite">
            {headline}
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">{note}</p>

          <ul className="mt-14">
            <Row name="Website" about="The pages you are reading now." state="ok" word="Working" />
            <Row name="API" about="Sign in, plots, adoptions, trips and surveys." state={api} word={word(api)} detail={check?.api ? `${check.apiMs} ms` : null} />
            <Row name="Database" about="Where every plot, payment and photo is kept." state={db} word={word(db)} detail={check?.database ? `${check.dbMs} ms` : null} />
          </ul>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button variant="outline" onClick={run} loading={waiting}>
              Check again
            </Button>
            {check ? (
              <p className="text-sm tabular-nums text-muted">Checked at {check.at.toLocaleTimeString('en-GB')}</p>
            ) : null}
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
