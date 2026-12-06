import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/*
  Photo surveys from start to end: staff assign one, the volunteer uploads a photo per stake and
  submits, staff return it with a reason or verify it, and verified photos reach the plot's adopter.
*/

process.env.NODE_ENV = 'test'
process.env.PGLITE_DIR = 'memory://'
process.env.DATABASE_URL = ''
process.env.SMTP_HOST = ''
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'timar-survey-photos-'))

const { createApp } = await import('../src/app.js')
const { migrate } = await import('../src/db/migrate.js')
const { seedDemoUsers, seedFieldWork, DEMO_PASSWORD } = await import('../src/db/seed.js')
const { closeDb } = await import('../src/db/index.js')

let server
let base

before(async () => {
  await migrate()
  await seedDemoUsers()
  await seedFieldWork()
  server = createApp().listen(0)
  base = `http://localhost:${server.address().port}`
})

after(async () => {
  server.close()
  await closeDb()
})

function client() {
  let cookie = ''
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  }
}

async function signedIn(email) {
  const api = client()
  assert.equal((await api('POST', '/api/auth/login/password', { email, password: DEMO_PASSWORD })).status, 200)
  return api
}

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)

test('surveys: assign, photograph every stake, return, fix, verify, and the adopter sees it', async () => {
  const volunteer = await signedIn('volunteer@timar.com')
  const admin = await signedIn('admin@timar.com')
  const sponsor = await signedIn('sponsor@timar.com')

  // the demo volunteer has two surveys to do (KD-021 and KD-027)
  const start = (await volunteer('GET', '/api/me/surveys')).body
  assert.equal(start.stats.toDo, 2)
  const kd021 = start.surveys.find((s) => s.plot.code === 'KD-021' && s.status === 'assigned')
  assert.ok(kd021)

  // someone else cannot touch it; only staff see the admin list
  assert.equal((await sponsor('PUT', `/api/me/surveys/${kd021.id}/stakes/1`, { data: PNG })).status, 404)
  assert.equal((await sponsor('GET', '/api/admin/surveys')).status, 403)

  // stake photos, one at a time; stakes go 1 to 4
  const stake = (n, note = '') => volunteer('PUT', `/api/me/surveys/${kd021.id}/stakes/${n}`, { data: PNG, note })
  assert.equal((await stake(5)).status, 400)
  assert.equal((await stake(1, 'New leaves on most plants')).status, 200)
  const early = await volunteer('POST', `/api/me/surveys/${kd021.id}/submit`, { notes: '' })
  assert.equal(early.status, 400)
  assert.match(early.body.error.message, /^Add a photo from stake 2, 3 and 4 first/)
  await stake(2)
  await stake(3)
  const four = (await stake(4)).body.survey
  assert.deepEqual(
    four.photos.map((p) => p.stake),
    [1, 2, 3, 4],
  )
  assert.match(four.photos[0].src, /^\/uploads\//)
  const sent = await volunteer('POST', `/api/me/surveys/${kd021.id}/submit`, { notes: 'Camels nearby on the east edge.' })
  assert.equal(sent.body.survey.status, 'submitted')
  assert.equal((await stake(1)).status, 409) // waiting for the check now

  // staff see it waiting, return it with a reason
  assert.equal((await admin('GET', '/api/admin/overview')).body.surveysToCheck, 2) // this one and the seeded KR-009
  assert.equal((await admin('POST', `/api/admin/surveys/${kd021.id}/return`, { reason: 'no' })).status, 400)
  assert.equal((await admin('POST', `/api/admin/surveys/${kd021.id}/return`, { reason: 'Stake 2 photo is blurred, please retake it.' })).status, 204)
  const back = (await volunteer('GET', '/api/me/surveys')).body.surveys.find((s) => s.id === kd021.id)
  assert.equal(back.status, 'returned')
  assert.equal(back.reviewNote, 'Stake 2 photo is blurred, please retake it.')

  // fixed and sent again, then verified: it reaches the adopter's plot timeline
  await stake(2, 'Retaken in better light')
  assert.equal((await volunteer('POST', `/api/me/surveys/${kd021.id}/submit`, {})).status, 200)
  assert.equal((await sponsor('GET', '/api/me/plots')).body.plots.find((p) => p.code === 'KD-021').surveys.length, 0) // not yet
  const ok = await admin('POST', `/api/admin/surveys/${kd021.id}/verify`)
  assert.equal(ok.status, 200)
  assert.equal(ok.body.told, 1) // the sponsor adopted KD-021
  assert.equal((await admin('POST', `/api/admin/surveys/${kd021.id}/verify`)).status, 409)
  const timeline = (await sponsor('GET', '/api/me/plots')).body.plots.find((p) => p.code === 'KD-021').surveys
  assert.equal(timeline.length, 1)
  assert.equal(timeline[0].photos.length, 4)
  assert.equal((await volunteer('GET', '/api/me/surveys')).body.stats.verified, 4) // three seeded on KD-014, and this one

  // assigning: volunteers only, not in the past; a survey without photos can be removed
  const plots = (await admin('GET', '/api/plots')).body.plots
  const vols = (await admin('GET', '/api/admin/surveys/volunteers')).body.volunteers
  const bilal = vols.find((v) => v.name === 'Bilal Hussain')
  assert.ok(bilal)
  const kd031 = plots.find((p) => p.code === 'KD-031').id
  const notVolunteer = await admin('POST', '/api/admin/surveys', { plotId: kd031, volunteerId: 1, title: 'Month 1 photo survey', dueOn: inDays(7) })
  assert.equal(notVolunteer.status, 400)
  assert.equal(notVolunteer.body.error.field, 'volunteerId')
  assert.equal((await admin('POST', '/api/admin/surveys', { plotId: kd031, volunteerId: bilal.id, title: 'Month 1 photo survey', dueOn: inDays(-2) })).body.error.field, 'dueOn')
  const made = await admin('POST', '/api/admin/surveys', { plotId: kd031, volunteerId: bilal.id, title: 'Month 1 photo survey', dueOn: inDays(7), instructions: 'Low tide at 10:00.' })
  assert.equal(made.status, 201)
  assert.equal(made.body.survey.plot.code, 'KD-031')
  assert.equal((await admin('DELETE', `/api/admin/surveys/${made.body.survey.id}`)).status, 204)
  assert.equal((await admin('DELETE', `/api/admin/surveys/${kd021.id}`)).status, 409) // verified photos stay
})

test('survey requests: an adopter asks, staff assign a volunteer or decline, and everyone hears about it', async () => {
  const sponsor = await signedIn('sponsor@timar.com')
  const admin = await signedIn('admin@timar.com')
  const volunteer = await signedIn('volunteer@timar.com')
  const company = await signedIn('company@timar.com')

  // only for your own plot, and you must say what you want to see
  assert.equal((await company('POST', '/api/me/plots/KD-014/survey-request', { note: 'Please photograph stake 3.' })).status, 404) // not the company's plot
  assert.equal((await sponsor('POST', '/api/me/plots/KD-014/survey-request', { note: 'hi' })).status, 400)
  const asked = await sponsor('POST', '/api/me/plots/kd-014/survey-request', { note: 'How are the seedlings near stake 3 after the storm?' })
  assert.equal(asked.status, 201)
  assert.equal(asked.body.survey.status, 'requested')
  assert.equal((await sponsor('POST', '/api/me/plots/KD-014/survey-request', { note: 'Again, please.' })).status, 409) // one open request per plot

  // staff get a notification and see the request; the plot's status is not changed by it
  const staffBell = (await admin('GET', '/api/me/notifications')).body
  assert.ok(staffBell.unread >= 1)
  assert.equal(staffBell.notifications[0].title, 'Survey request for KD-014')
  assert.equal(staffBell.notifications[0].link, 'surveys')
  assert.equal((await admin('GET', '/api/admin/overview')).body.surveyRequests, 1)
  const reqRow = (await admin('GET', '/api/admin/surveys')).body.surveys.find((s) => s.id === asked.body.survey.id)
  assert.equal(reqRow.request.by, 'Ayesha Siddiqui')
  assert.equal((await client()('GET', '/api/plots')).body.plots.find((p) => p.code === 'KD-014').status, 'checked')

  // the adopter sees where the request stands on their plot
  let mine = (await sponsor('GET', '/api/me/plots')).body.plots.find((p) => p.code === 'KD-014')
  assert.equal(mine.request.status, 'requested')

  // staff assign a volunteer with a reply: both hear about it, and the volunteer sees what was asked
  const vols = (await admin('GET', '/api/admin/surveys/volunteers')).body.volunteers
  const bilal = vols.find((v) => v.name === 'Bilal Hussain')
  const accepted = await admin('POST', `/api/admin/surveys/${asked.body.survey.id}/accept`, {
    volunteerId: bilal.id,
    title: 'Photo survey you asked for',
    dueOn: inDays(5),
    reply: 'We will go at low tide on Saturday.',
  })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.body.survey.status, 'assigned')
  assert.match(accepted.body.survey.instructions, /The adopter asked: How are the seedlings near stake 3/)
  assert.equal((await admin('POST', `/api/admin/surveys/${asked.body.survey.id}/accept`, { volunteerId: bilal.id, title: 'Again', dueOn: inDays(5) })).status, 409)

  const sponsorBell = (await sponsor('GET', '/api/me/notifications')).body
  assert.equal(sponsorBell.notifications[0].title, 'Your survey of KD-014 is planned')
  assert.match(sponsorBell.notifications[0].body, /low tide on Saturday/)
  const volBell = (await volunteer('GET', '/api/me/notifications')).body
  assert.equal(volBell.notifications[0].title, 'New photo survey: KD-014')
  mine = (await sponsor('GET', '/api/me/plots')).body.plots.find((p) => p.code === 'KD-014')
  assert.equal(mine.request.status, 'assigned')
  assert.equal(mine.request.reply, 'We will go at low tide on Saturday.')

  // marking read: one, then all
  const first = sponsorBell.notifications[0].id
  assert.equal((await sponsor('POST', '/api/me/notifications/read', { ids: [first] })).status, 204)
  assert.equal((await sponsor('GET', '/api/me/notifications')).body.notifications.find((n) => n.id === first).read, true)
  assert.equal((await sponsor('POST', '/api/me/notifications/read', {})).status, 204)
  assert.equal((await sponsor('GET', '/api/me/notifications')).body.unread, 0)
  assert.equal((await client()('GET', '/api/me/notifications')).status, 401)

  // declining another request tells the adopter why
  const second = await sponsor('POST', '/api/me/plots/KD-021/survey-request', { note: 'Could you check the east edge?' })
  assert.equal((await admin('POST', `/api/admin/surveys/${second.body.survey.id}/decline`, { reason: 'x' })).status, 400)
  assert.equal((await admin('POST', `/api/admin/surveys/${second.body.survey.id}/decline`, { reason: 'The next visit to KD-021 is already on 12 December.' })).status, 204)
  const why = (await sponsor('GET', '/api/me/notifications')).body.notifications[0]
  assert.equal(why.title, 'About your survey request for KD-021')
  assert.equal(why.body, 'The next visit to KD-021 is already on 12 December.')
  assert.equal((await sponsor('GET', '/api/me/plots')).body.plots.find((p) => p.code === 'KD-021').request.status, 'declined')
})

test('hours: drives the volunteer came to and their checked surveys, never typed in', async () => {
  const volunteer = await signedIn('volunteer@timar.com')
  const admin = await signedIn('admin@timar.com')
  const before = (await volunteer('GET', '/api/me/hours')).body.record
  assert.equal(before.surveyHoursEach, 2)
  assert.equal(before.surveyHours, before.surveys * 2)

  // a 5 hour drive, the volunteer joins as crew and is marked as there on the day
  const trip = (await admin('POST', '/api/admin/trips', { title: 'Hours test drive', kind: 'drive', date: inDays(3), leavesAt: '07:00', from: 'Rehri Goth jetty', seats: 10, price: 0, hours: 5 })).body.trip
  assert.equal(trip.hours, 5)
  const booking = (await volunteer('POST', '/api/me/bookings', { tripId: trip.id, seats: 1 })).body.booking
  assert.equal((await admin('PUT', `/api/admin/trips/${trip.id}`, { title: 'Hours test drive', kind: 'drive', date: inDays(0), leavesAt: '07:00', from: 'Rehri Goth jetty', seats: 10, price: 0, hours: 5 })).status, 200)
  assert.equal((await volunteer('GET', '/api/me/hours')).body.record.hours, before.hours) // booked is not enough
  assert.equal((await admin('PUT', `/api/admin/bookings/${booking.id}/attended`, { attended: true })).status, 204)

  const after = (await volunteer('GET', '/api/me/hours')).body
  assert.equal(after.record.hours, before.hours + 5)
  assert.equal(after.record.trips, before.trips + 1)
  assert.ok(after.record.entries.some((e) => e.kind === 'trip' && e.title === 'Hours test drive' && e.hours === 5))
  assert.equal(after.name, 'Bilal Hussain')

  // staff see every volunteer with the same numbers, and one volunteer's full record
  const list = (await admin('GET', '/api/admin/volunteers')).body.volunteers
  const bilal = list.find((v) => v.name === 'Bilal Hussain')
  assert.equal(bilal.hours, after.record.hours)
  assert.equal(bilal.area, 'Ibrahim Hyderi')
  const one = (await admin('GET', `/api/admin/volunteers/${bilal.id}`)).body
  assert.equal(one.record.entries.length, after.record.entries.length)
  const sponsor = await signedIn('sponsor@timar.com')
  assert.equal((await sponsor('GET', '/api/admin/volunteers')).status, 403)
  assert.equal((await admin('GET', '/api/admin/volunteers/1')).status, 404) // the sponsor is not a volunteer
})
