import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Field } from './ui'

// Form controls shared by profile setup and the profile page.

const ease = [0.22, 1, 0.36, 1]

export function ChipGroup({ label, options, value, onToggle, error, mono = false }) {
  return (
    <fieldset className="mb-6">
      <legend className="mb-2.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o)
          return (
            <motion.button
              type="button"
              key={o}
              onClick={() => onToggle(o)}
              whileTap={{ scale: 0.94 }}
              aria-pressed={on}
              className={`relative overflow-hidden rounded-full px-4 py-2 text-sm ring-1 ring-inset transition-colors duration-200 ${mono ? 'font-mono' : ''} ${
                on ? 'text-paper ring-ink' : 'text-ink-2 ring-line hover:ring-ink/50'
              }`}
            >
              <motion.span className="absolute inset-0 bg-ink" initial={false} animate={{ y: on ? '0%' : '101%' }} transition={{ duration: 0.3, ease }} />
              <span className="relative">{o}</span>
            </motion.button>
          )
        })}
      </div>
      {error ? <p className="mt-2 text-[0.8rem] text-rust">{error}</p> : null}
    </fieldset>
  )
}

export function Toggle({ label, on, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-sm">
      <span className="text-ink-2">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300 ${on ? 'bg-leaf' : 'bg-paper-3'}`}
      >
        <motion.span
          className="absolute top-1 h-5 w-5 rounded-full bg-paper shadow"
          initial={false}
          animate={{ left: on ? 24 : 4 }}
          transition={{ type: 'spring', stiffness: 500, damping: 32 }}
        />
      </button>
    </label>
  )
}

/*
  Interests: the fixed choices plus Other, which opens a box to write your own. What they write is
  saved as one more entry in the same list, so a written interest comes back as text that is not
  one of the choices, and the box opens again with it.
*/
export function InterestPicker({ label, options, value, onChange, error }) {
  const written = value.find((v) => !options.includes(v)) ?? ''
  const picked = value.filter((v) => options.includes(v))
  const [open, setOpen] = useState(written !== '')
  const withWritten = (list, text) => (text.trim() ? [...list, text] : list)

  const toggle = (o) => {
    if (o === 'Other') {
      if (open) onChange(picked)
      setOpen(!open)
      return
    }
    onChange(withWritten(picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o], written))
  }

  return (
    <>
      <ChipGroup label={label} options={[...options, 'Other']} value={open ? [...picked, 'Other'] : picked} onToggle={toggle} error={error} />
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, clipPath: 'inset(0 -8px 100% -8px)' }}
            animate={{ height: 'auto', clipPath: 'inset(0 -8px 0% -8px)' }}
            exit={{ height: 0, clipPath: 'inset(0 -8px 100% -8px)' }}
            transition={{ duration: 0.3, ease }}
            className="-mt-3"
          >
            <Field
              label="Your own interest"
              placeholder="Mangrove photography"
              maxLength={40}
              autoFocus
              value={written}
              onChange={(e) => onChange(withWritten(picked, e.target.value))}
              hint="A few words is enough."
              className="max-w-sm pb-3"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}
