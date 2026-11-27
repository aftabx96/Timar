import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

// Plot codes start with the site they are on: KD-014 is plot 14 on Kaderu Island.
const SITE_OF = { KD: 'Kaderu Island', BU: 'Buddo Island', KR: 'Kairi Creek', RG: 'Rehri Goth' }

export const plotSite = (code) => (code ? (SITE_OF[code.split('-')[0]] ?? 'Saltwater Marina site') : null)

/** The signed in user's adoptions from /api/me/adoptions, newest first. null while loading. */
export function useAdoptions() {
  const [state, setState] = useState({ adoptions: null, cards: false, error: '' })
  const reload = useCallback(
    () =>
      api('GET', '/me/adoptions')
        .then((d) => setState({ adoptions: d.adoptions, cards: Boolean(d.cards), error: '' }))
        .catch((e) => setState((s) => ({ adoptions: s.adoptions ?? [], error: e.message }))),
    [],
  )
  useEffect(() => {
    reload()
  }, [reload])

  // While an adoption waits for payment, check again every 15 seconds and whenever the person comes
  // back to the tab, so a payment staff confirm shows up without reloading the page.
  const waiting = state.adoptions?.some((a) => a.status === 'pending')
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && reload()
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    const timer = waiting ? setInterval(again, 15000) : null
    return () => {
      window.removeEventListener('focus', again)
      document.removeEventListener('visibilitychange', again)
      clearInterval(timer)
    }
  }, [waiting, reload])

  return { ...state, reload }
}

/** Paid adoptions grouped by plot: [{ plot, site, quantity, amount, since }] with the largest first. */
export function byPlot(adoptions) {
  const plots = new Map()
  for (const a of adoptions.filter((x) => x.status === 'paid' && x.plot)) {
    const p = plots.get(a.plot) ?? { plot: a.plot, site: plotSite(a.plot), quantity: 0, amount: 0, since: a.createdAt }
    p.quantity += a.quantity
    p.amount += a.amount
    if (a.createdAt < p.since) p.since = a.createdAt
    plots.set(a.plot, p)
  }
  return [...plots.values()].sort((a, b) => b.quantity - a.quantity)
}
