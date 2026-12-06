import { useEffect, useState } from 'react'
import { api } from './api'

// The signed in volunteer's hours record from GET /api/me/hours. data is null while loading.
export function useMyHours() {
  const [state, setState] = useState({ data: null, error: '' })
  useEffect(() => {
    api('GET', '/me/hours')
      .then((data) => setState({ data, error: '' }))
      .catch((e) => setState({ data: null, error: e.message }))
  }, [])
  return state
}
