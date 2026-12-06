/*
  In-app notifications: the bell in every dashboard. One row per person per event.
  link: the dashboard section the notification opens, like 'payments', 'surveys' or 'mangroves'.
  Notifying never fails the action that caused it: a problem is logged and the action goes on.
*/

export async function notify(q, userIds, { title, body = '', link = '' }) {
  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean))]
  if (!ids.length) return
  try {
    for (const id of ids) {
      await q('INSERT INTO notifications (user_id, title, body, link) VALUES ($1, $2, $3, $4)', [id, title, body, link])
    }
  } catch (e) {
    console.error(`[notify] could not save "${title}": ${e.message}`)
  }
}

// every admin and field coordinator
export async function notifyStaff(q, note) {
  const { rows } = await q(`SELECT id FROM users WHERE role IN ('admin', 'coordinator')`)
  await notify(
    q,
    rows.map((r) => r.id),
    note,
  )
}
