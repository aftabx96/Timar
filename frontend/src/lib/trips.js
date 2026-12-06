import { useList } from './field'
import { api } from './api'
import { useCallback, useEffect, useState } from 'react'

/*
  Trips from the API. useTrips: upcoming trips anyone can see. useBookings: the signed in person's
  bookings, plus whether card payment is switched on; it checks again while a booking waits for
  payment, so a payment marked by staff shows up without reloading.
*/

export const useTrips = () => useList('/trips', 'trips')

export function useBookings() {
  const [state, setState] = useState({ bookings: null, cards: false, error: '' })
  const reload = useCallback(
    () =>
      api('GET', '/me/bookings')
        .then((d) => setState({ bookings: d.bookings, cards: Boolean(d.cards), error: '' }))
        .catch((e) => setState((s) => ({ ...s, bookings: s.bookings ?? [], error: e.message }))),
    [],
  )
  useEffect(() => {
    reload()
  }, [reload])
  const waiting = state.bookings?.some((b) => b.status === 'pending')
  useEffect(() => {
    if (!waiting) return
    const again = () => document.visibilityState === 'visible' && reload()
    const timer = setInterval(again, 20000)
    window.addEventListener('focus', again)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', again)
    }
  }, [waiting, reload])
  return { ...state, reload }
}

export const KIND = { drive: 'Plantation drive', safari: 'Mangrove Safari', visit: 'Visit' }

// "Sat 5 Dec"
export const tripDay = (iso, long = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })

// bookings for trips that have not happened yet, soonest first
export const upcoming = (bookings) =>
  (bookings ?? []).filter((b) => b.status !== 'cancelled' && !b.trip.started && b.trip.status !== 'cancelled').sort((a, b) => (a.trip.date < b.trip.date ? -1 : 1))
