import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'

/*
  Asking before an action that is hard to take back.
    const [dialog, confirm] = useConfirm()
    if (!(await confirm({ title: 'Mark TMR-0010 as paid?', body: '...', yes: 'Mark as paid' }))) return
    ...and render {dialog} somewhere in the component.
  tone: 'danger' draws the confirm button in rust, for deleting and turning things down.
  Escape, the Cancel button and a click outside all answer no.
*/

export function useConfirm() {
  const [ask, setAsk] = useState(null)
  const confirm = useCallback((opts) => new Promise((resolve) => setAsk({ ...opts, resolve })), [])
  const answer = (yes) => {
    ask?.resolve(yes)
    setAsk(null)
  }
  // drawn on <body>, so a panel that clips or moves its content cannot hide it
  const dialog = createPortal(<AnimatePresence>{ask ? <Dialog key="confirm" {...ask} onAnswer={answer} /> : null}</AnimatePresence>, document.body)
  return [dialog, confirm]
}

function Dialog({ title, body, details, yes = 'Confirm', no = 'Cancel', tone = 'default', onAnswer }) {
  const yesRef = useRef(null)

  useEffect(() => {
    yesRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onAnswer(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onAnswer])

  return (
    <motion.div
      className="fixed inset-0 z-[1000] flex overflow-y-auto bg-ink/45 p-4 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onPointerDown={(e) => e.target === e.currentTarget && onAnswer(false)}
    >
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="mx-auto mt-auto w-full max-w-md rounded-[22px] bg-paper p-6 sm:mb-auto shadow-[0_30px_60px_-30px_rgba(19,41,29,.6)]"
        initial={{ y: 24, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 12, scale: 0.98, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      >
        <h2 id="confirm-title" className="font-display text-2xl leading-tight">
          {title}
        </h2>
        {body ? <p className="mt-2 text-sm text-ink-2">{body}</p> : null}
        {details?.length ? (
          <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
            {details.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button onClick={() => onAnswer(false)} className="h-11 rounded-full px-5 text-sm font-medium text-ink ring-1 ring-inset ring-line hover:ring-ink/50">
            {no}
          </button>
          <button
            ref={yesRef}
            onClick={() => onAnswer(true)}
            className={`h-11 rounded-full px-5 text-sm font-medium text-paper transition-colors ${tone === 'danger' ? 'bg-rust hover:bg-rust/90' : 'bg-ink hover:bg-leaf'}`}
          >
            {yes}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
