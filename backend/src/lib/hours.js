/*
  A volunteer's record of field work, counted from what happened, never typed in:
  - every trip or drive they were marked as there for counts its length (trips.hours)
  - every photo survey of theirs that a coordinator checked counts SURVEY_HOURS
  Used by the volunteer's Hours page, their certificate, and the admin's volunteer list.
*/

export const SURVEY_HOURS = 2

const ymd = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))

export async function volunteerRecord(q, userId) {
  const trips = await q(
    `SELECT t.title, t.kind, t.trip_date, t.departs_from, t.hours FROM trip_bookings b JOIN trips t ON t.id = b.trip_id
     WHERE b.user_id = $1 AND b.status = 'paid' AND b.attended ORDER BY t.trip_date DESC`,
    [userId],
  )
  const surveys = await q(
    `SELECT s.title, s.due_on, s.submitted_at, p.code, p.site FROM surveys s JOIN plots p ON p.id = s.plot_id
     WHERE s.volunteer_id = $1 AND s.status = 'verified' ORDER BY COALESCE(s.submitted_at, s.due_on::timestamptz) DESC`,
    [userId],
  )
  const entries = [
    ...trips.rows.map((t) => ({ date: ymd(t.trip_date), kind: 'trip', title: t.title, place: t.departs_from, hours: Number(t.hours) })),
    ...surveys.rows.map((s) => ({
      date: s.submitted_at ? new Date(s.submitted_at).toISOString().slice(0, 10) : ymd(s.due_on),
      kind: 'survey',
      title: `${s.title}, ${s.code}`,
      place: s.site,
      hours: SURVEY_HOURS,
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1))

  const year = new Date().getUTCFullYear()
  const byMonth = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, hours: 0 }))
  for (const e of entries) if (Number(e.date.slice(0, 4)) === year) byMonth[Number(e.date.slice(5, 7)) - 1].hours += e.hours

  const sum = (list) => list.reduce((n, e) => n + e.hours, 0)
  return {
    hours: sum(entries),
    tripHours: sum(entries.filter((e) => e.kind === 'trip')),
    surveyHours: sum(entries.filter((e) => e.kind === 'survey')),
    trips: trips.rows.length,
    surveys: surveys.rows.length,
    plots: new Set(surveys.rows.map((s) => s.code)).size,
    surveyHoursEach: SURVEY_HOURS,
    year,
    byMonth,
    entries,
  }
}
