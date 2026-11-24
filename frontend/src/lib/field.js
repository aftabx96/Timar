import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

/*
  Loading field work from the API: plots, trips and surveys. Each hook returns the list (null while
  loading), an error message, and reload() to fetch again after a change.
*/

export function useList(path, key) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setList((await api('GET', path))[key])
      setError('')
    } catch (e) {
      setError(e.message)
      setList((l) => l ?? [])
    }
  }, [path, key])

  useEffect(() => {
    reload()
  }, [reload])

  return { list, error, reload }
}

export const usePlots = () => useList('/plots', 'plots')

export const PLOT_STATUS = {
  checked: ['leaf', 'Photos checked'],
  review: ['muted', 'Survey in review'],
  returned: ['rust', 'Survey returned'],
  new: ['tide', 'No survey yet'],
}

// Opens the plot's pin in Google Maps, where people can switch to satellite and get directions
export const googleMapsUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
