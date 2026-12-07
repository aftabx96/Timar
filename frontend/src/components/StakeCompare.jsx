import { useRef, useState } from 'react'

/*
  Before and after for one plot: the same stake's photo from two survey visits, one over the other,
  with a handle to drag between them. Starts on the first and the latest visit. Tapping a visit dot
  swaps in that visit for the closer of the two picked ones. Needs at least two checked visits.
*/

const dayYear = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const monthYear = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })

export default function StakeCompare({ plot }) {
  const visits = plot.surveys // oldest first
  const stakes = [...new Set(visits.flatMap((v) => v.photos.map((p) => p.stake)))].sort((a, b) => a - b)
  const [stake, setStake] = useState(stakes[0])
  const [picked, setPicked] = useState([0, visits.length - 1])
  const [x, setX] = useState(50)
  const box = useRef(null)
  const dragging = useRef(false)

  if (visits.length < 2) return null

  const photoAt = (i) => visits[i].photos.find((p) => p.stake === stake) ?? visits[i].photos[0]
  const [a, z] = picked
  const before = photoAt(a)
  const after = photoAt(z)

  const move = (e) => {
    const r = box.current.getBoundingClientRect()
    setX(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)))
  }
  const pick = (i) => {
    if (picked.includes(i)) return
    // replace whichever picked visit is nearer, so the order stays before → after
    const next = Math.abs(i - a) <= Math.abs(i - z) ? [i, z] : [a, i]
    setPicked(next.sort((p, q) => p - q))
    setX(50)
  }

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-medium">Before and after</h3>
          <p className="mt-1 text-sm text-ink-2">The same stake on two visits. Drag the handle to compare.</p>
        </div>
        {stakes.length > 1 ? (
          <div className="flex gap-1.5" role="group" aria-label="Stake">
            {stakes.map((s) => (
              <button
                key={s}
                onClick={() => setStake(s)}
                aria-pressed={s === stake}
                className={`h-11 min-w-11 rounded-full px-3 text-sm transition-colors ${s === stake ? 'bg-ink text-paper' : 'ring-1 ring-inset ring-line hover:bg-paper-2'}`}
              >
                Stake {s}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label={`Compare ${dayYear(visits[a].dueOn)} with ${dayYear(visits[z].dueOn)}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(x)}
        onPointerDown={(e) => {
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e)
        }}
        onPointerMove={(e) => dragging.current && move(e)}
        onPointerUp={() => (dragging.current = false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setX((v) => Math.max(0, v - 5))
          if (e.key === 'ArrowRight') setX((v) => Math.min(100, v + 5))
        }}
        className="relative mt-4 aspect-[3/2] cursor-ew-resize touch-none select-none overflow-hidden rounded-[20px] bg-ink"
      >
        <img src={after.src} alt={`Stake ${stake}, ${dayYear(visits[z].dueOn)}`} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
        <img
          src={before.src}
          alt={`Stake ${stake}, ${dayYear(visits[a].dueOn)}`}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}
        />
        <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-paper" style={{ left: `${x}%` }} />
        <span className="absolute top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper text-ink shadow-md" style={{ left: `${x}%` }}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 5 2 10l5 5M13 5l5 5-5 5" />
          </svg>
        </span>
        <span className="absolute bottom-3 left-3 rounded-full bg-ink/80 px-3 py-1.5 text-sm text-paper">
          {a === 0 ? 'First visit · ' : ''}
          {dayYear(visits[a].dueOn)}
        </span>
        <span className="absolute bottom-3 right-3 rounded-full bg-ink/80 px-3 py-1.5 text-sm text-paper">{dayYear(visits[z].dueOn)}</span>
      </div>

      {visits.length > 2 ? (
        <ol className="relative mt-4 flex" aria-label="Visits">
          <span className="absolute inset-x-[10%] top-[9px] h-0.5 bg-line" aria-hidden="true" />
          {visits.map((v, i) => {
            const on = picked.includes(i)
            return (
              <li key={`${v.dueOn}-${i}`} className="flex-1">
                <button onClick={() => pick(i)} aria-pressed={on} className={`relative block w-full text-center text-xs ${on ? 'font-medium text-ink' : 'text-muted'}`}>
                  <span className={`mx-auto mb-1.5 block h-5 w-5 rounded-full border-2 ${on ? 'border-leaf bg-leaf' : 'border-line bg-paper'}`} />
                  {monthYear(v.dueOn)}
                </button>
              </li>
            )
          })}
        </ol>
      ) : null}
    </section>
  )
}
