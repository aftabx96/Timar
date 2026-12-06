import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Panel } from '../DashboardShell'
import { Avatar, Button, Spinner } from '../ui'
import { api, formatDate } from '../../lib/api'

/*
  Admin: every approved volunteer, with where and when they can help and what they have done:
  photo surveys checked and still open (late ones in red), drives they came to, and hours.
  Hours are counted the same way as on the volunteer's own Hours page. Open one to see the record.
*/

const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function VolunteersList({ reloadKey }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)
  const [sort, setSort] = useState('hours')

  const load = useCallback(async () => {
    try {
      setList((await api('GET', '/admin/volunteers')).volunteers)
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load, reloadKey])

  const shown = (list ?? []).slice().sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort]))
  const total = (k) => (list ?? []).reduce((n, v) => n + v[k], 0)

  return (
    <Panel
      title="Volunteers"
      meta={list ? `${list.length} approved · ${total('hours').toLocaleString()} hours · ${total('surveys')} checked surveys` : null}
      action={
        <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-8 rounded-full border border-line bg-paper px-2 text-xs text-ink outline-none">
            <option value="hours">Hours</option>
            <option value="surveys">Surveys</option>
            <option value="openSurveys">Open surveys</option>
            <option value="name">Name</option>
          </select>
        </label>
      }
      pad={false}
    >
      {error ? <p className="px-1 pt-4 text-sm text-rust">{error}</p> : null}
      {!list ? (
        <div className="flex justify-center py-12 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No approved volunteers yet. Approve a request above and they appear here.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {shown.map((v) => (
            <li key={v.id}>
              <div className="grid gap-3 py-4 md:grid-cols-[1.4fr_1.1fr_0.9fr_0.7fr_auto] md:items-center">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={v.name} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{v.name}</p>
                    <p className="truncate text-xs text-muted">
                      <a href={`tel:${v.phone.replace(/\s/g, '')}`} className="hover:underline">
                        {v.phone}
                      </a>{' '}
                      · {v.email}
                    </p>
                  </div>
                </div>
                <div className="text-sm">
                  <p>{v.area ?? 'Area not given'}</p>
                  <p className="text-xs text-muted">
                    {v.days.length ? v.days.join(', ') : 'Days not given'}
                    {v.boat ? ` · boat: ${v.boat.toLowerCase()}` : ''}
                  </p>
                </div>
                <div className="text-sm">
                  <p>
                    {v.surveys} checked {v.surveys === 1 ? 'survey' : 'surveys'}
                  </p>
                  <p className={`text-xs ${v.lateSurveys ? 'text-rust' : 'text-muted'}`}>
                    {v.openSurveys} open{v.lateSurveys ? `, ${v.lateSurveys} late` : ''} · {v.trips} {v.trips === 1 ? 'drive' : 'drives'}
                  </p>
                </div>
                <p className="font-display text-2xl leading-none tabular-nums">
                  {v.hours.toLocaleString()}
                  <span className="ml-1 font-sans text-xs text-muted">hours</span>
                </p>
                <div className="md:text-right">
                  <Button size="sm" variant={openId === v.id ? 'primary' : 'outline'} onClick={() => setOpenId(openId === v.id ? null : v.id)} aria-expanded={openId === v.id}>
                    {openId === v.id ? 'Close' : 'Record'}
                  </Button>
                </div>
              </div>
              <AnimatePresence initial={false}>
                {openId === v.id ? (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <Record v={v} />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Record({ v }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api('GET', `/admin/volunteers/${v.id}`)
      .then(setData)
      .catch((e) => setError(e.message))
  }, [v.id])
  return (
    <div className="mb-4 rounded-2xl bg-paper-2/60 p-4 text-sm">
      <p className="text-xs text-muted">
        Volunteer since {formatDate(v.since, { month: 'long', year: 'numeric' })}
        {v.emergency ? ` · emergency contact ${v.emergency}` : ''}
      </p>
      {error ? <p className="mt-2 text-rust">{error}</p> : null}
      {!data ? (
        <div className="flex justify-center py-6 text-ink-3">
          <Spinner className="h-5 w-5" />
        </div>
      ) : data.record.entries.length === 0 ? (
        <p className="mt-2 text-muted">No drives or checked surveys yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {data.record.entries.map((e, i) => (
            <li key={`${e.date}-${i}`} className="grid gap-1 py-2 sm:grid-cols-[7rem_1fr_5rem]">
              <span className="font-mono text-xs text-muted">{day(e.date)}</span>
              <span>
                {e.title} <span className="text-muted">· {e.kind === 'trip' ? 'drive' : 'photo survey'}</span>
              </span>
              <span className="tabular-nums sm:text-right">{e.hours} h</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
