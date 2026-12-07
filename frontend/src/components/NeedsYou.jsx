import { motion } from 'motion/react'

/*
  The one dark card at the top of the admin and volunteer overviews: only what is waiting on this
  person, each with one button. Late items are amber. When nothing is waiting it shrinks to a
  quiet line so the rest of the page takes over.
  items: [{ key, n, label, sub, late, action, go }]   (n is optional: a count shown on the left)
*/

export default function NeedsYou({ items, empty, className = '' }) {
  const open = items.filter((i) => i.n === undefined || i.n > 0)
  const total = open.reduce((s, i) => s + (i.n ?? 1), 0)

  if (open.length === 0) {
    return (
      <section className={`rounded-[22px] border border-line bg-paper-2/60 px-6 py-5 ${className}`}>
        <p className="font-display text-2xl">Nothing needs you today</p>
        {empty ? <p className="mt-1 text-sm text-ink-2">{empty}</p> : null}
      </section>
    )
  }

  return (
    <section className={`rounded-[22px] bg-ink p-6 text-paper sm:p-7 ${className}`}>
      <p className="font-display text-[1.7rem] leading-tight">
        {total} {total === 1 ? 'thing needs' : 'things need'} you
      </p>
      <ul className="mt-4 grid gap-x-8 lg:grid-cols-2">
        {open.map((i, k) => (
          <motion.li
            key={i.key}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: k * 0.05 }}
            className="flex items-center gap-4 border-t border-paper/15 py-3.5"
          >
            {i.n !== undefined ? <span className="w-9 shrink-0 font-display text-[1.7rem] leading-none tabular-nums">{i.n}</span> : null}
            <span className="min-w-0 flex-1">
              <span className="block">{i.label}</span>
              {i.sub ? <span className={`block truncate text-sm ${i.late ? 'text-amber-pale' : 'text-paper/70'}`}>{i.sub}</span> : null}
            </span>
            {i.action ? (
              <button
                onClick={i.action}
                className="h-11 shrink-0 rounded-full px-4 text-sm ring-1 ring-inset ring-paper/50 transition-colors hover:bg-paper hover:text-ink"
              >
                {i.go ?? 'Open'}
              </button>
            ) : null}
          </motion.li>
        ))}
      </ul>
    </section>
  )
}
