import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

/*
  Photo surveys from the API. useMySurveys: the signed in volunteer's surveys and their counts.
  Every plot has four marked stakes; a survey needs one photo from each.
*/

export const STAKES = [
  { n: 1, facing: 'N', word: 'north' },
  { n: 2, facing: 'E', word: 'east' },
  { n: 3, facing: 'S', word: 'south' },
  { n: 4, facing: 'W', word: 'west' },
]

export const SURVEY_STATUS = {
  requested: ['muted', 'Requested'],
  declined: ['rust', 'Declined'],
  assigned: ['muted', 'To do'],
  returned: ['rust', 'Sent back'],
  submitted: ['tide', 'Being checked'],
  verified: ['leaf', 'Checked'],
}

export function useMySurveys() {
  const [state, setState] = useState({ surveys: null, stats: null, error: '' })
  const reload = useCallback(
    () =>
      api('GET', '/me/surveys')
        .then((d) => setState({ surveys: d.surveys, stats: d.stats, error: '' }))
        .catch((e) => setState((s) => ({ ...s, surveys: s.surveys ?? [], error: e.message }))),
    [],
  )
  useEffect(() => {
    reload()
  }, [reload])
  return { ...state, reload }
}

export const dueDay = (iso, long = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })

// "in 3 days", "today", "2 days late"
export function dueIn(iso) {
  const days = Math.round((new Date(`${iso}T00:00:00`) - new Date(new Date().toDateString())) / 86400000)
  if (days === 0) return 'due today'
  if (days === 1) return 'due tomorrow'
  if (days > 1) return `due in ${days} days`
  return `${-days} ${days === -1 ? 'day' : 'days'} late`
}
