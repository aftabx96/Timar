import { motion } from 'motion/react'

/*
  "How do you want to pay?": card (Stripe test mode) or bank transfer / JazzCash. Used on
  adoptions and trip bookings, so both ask the same way. dark: for the dark booking tickets.
*/

const OPTIONS = [
  ['card', 'Card', "Paid in a minute on Stripe's secure page."],
  ['transfer', 'Bank transfer or JazzCash', 'Send it yourself, then Saltwater Marina confirms it.'],
]

export default function PayChoice({ value, onChange, dark = false, name }) {
  return (
    <fieldset className="mt-5">
      <legend className={`mb-2 text-sm font-medium ${dark ? 'text-paper' : ''}`}>How do you want to pay?</legend>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
        {OPTIONS.map(([key, title, sub]) => {
          const on = value === key
          return (
            <label
              key={key}
              className={`relative flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                dark ? (on ? 'border-paper bg-paper/10' : 'border-paper/25 hover:border-paper/50') : on ? 'border-ink bg-paper' : 'border-line hover:border-ink/40'
              }`}
            >
              <input type="radio" name={name} value={key} checked={on} onChange={() => onChange(key)} className="sr-only" />
              <span
                aria-hidden="true"
                className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${dark ? (on ? 'border-paper' : 'border-paper/40') : on ? 'border-ink' : 'border-ink-3'}`}
              >
                {on ? <motion.span layoutId={`pay-dot-${name}`} className={`h-2.5 w-2.5 rounded-full ${dark ? 'bg-paper' : 'bg-ink'}`} /> : null}
              </span>
              <span>
                <span className={`block font-medium ${dark ? 'text-paper' : ''}`}>{title}</span>
                <span className={`mt-0.5 block text-xs ${dark ? 'text-paper/70' : 'text-muted'}`}>{sub}</span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
