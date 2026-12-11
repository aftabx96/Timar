import { useState } from 'react'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/*
  For buttons that show their work: idle -> busy -> done -> idle.
  run(work) waits for work() and for both animations, then gives back what work() returned.
  If work() fails the button goes straight back to normal and the error is thrown to the caller.
*/
export function useFinish() {
  const [status, setStatus] = useState('idle')
  const run = async (work) => {
    setStatus('busy')
    try {
      const [result] = await Promise.all([work(), wait(700)])
      setStatus('done')
      await wait(1200)
      return result
    } finally {
      setStatus('idle')
    }
  }
  return [status, run]
}
