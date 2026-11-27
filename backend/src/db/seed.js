import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import { getDb, closeDb } from './index.js'
import { migrate } from './migrate.js'

/*
  Demo accounts and their data, so every dashboard has something to show. Test values only;
  never run in production. All demo accounts sign in with DEMO_PASSWORD and never receive email.
  Each row is added only if it is not there yet, so running this again changes nothing.
  `joined` back dates the demo accounts so the sign ups chart has history.
*/
export const DEMO_PASSWORD = 'Timar2026'

const PRICE = 300 // rupees per mangrove

const DEMO = [
  {
    name: 'Ayesha Siddiqui',
    email: 'sponsor@timar.com',
    joined: '2026-04-08',
    phone: '+92 300 1112233',
    role: 'visitor',
    city: 'Karachi',
    interests: ['Adopting mangroves', 'Trips'],
    adoptions: [
      { quantity: 25, plot: 'KD-014', status: 'paid', on: '2026-04-10' },
      { quantity: 15, plot: 'KD-021', status: 'paid', on: '2026-08-22' },
      { quantity: 10, plot: null, status: 'pending', on: '2026-11-01' },
    ],
  },
  {
    name: 'Bilal Hussain',
    email: 'volunteer@timar.com',
    joined: '2026-06-30',
    phone: '+92 321 4445566',
    role: 'volunteer',
    volunteer: { status: 'approved', area: 'Ibrahim Hyderi', days: ['Sat', 'Sun'], boat: 'Yes', on: '2026-07-02' },
  },
  {
    name: 'Sana Rehman',
    email: 'company@timar.com',
    joined: '2026-01-12',
    phone: '+92 333 7778899',
    role: 'company',
    company: { name: 'Indus Textiles Ltd', designation: 'CSR manager', industry: 'Manufacturing', size: '500+' },
    adoptions: [
      { quantity: 4000, plot: 'BU-003', status: 'paid', on: '2026-01-15' },
      { quantity: 800, plot: 'KD-031', status: 'paid', on: '2026-03-08' },
      { quantity: 1200, plot: 'KR-009', status: 'paid', on: '2026-04-10' },
      { quantity: 1000, plot: 'KD-027', status: 'paid', on: '2026-10-05' },
    ],
  },
  {
    name: 'Rafay Ahmed',
    email: 'admin@timar.com',
    joined: '2026-01-05',
    phone: '+92 345 0001122',
    role: 'admin',
  },
  // people waiting for the admin to answer their volunteer request
  {
    name: 'Zainab Qureshi',
    email: 'zainab@timar.com',
    joined: '2026-10-27',
    phone: '+92 300 2223344',
    role: 'visitor',
    city: 'Karachi',
    volunteer: { status: 'pending', area: 'Ibrahim Hyderi', days: ['Sat', 'Sun'], boat: 'Yes', on: '2026-10-28' },
  },
  {
    name: 'Hamza Baig',
    email: 'hamza@timar.com',
    joined: '2026-10-30',
    phone: '+92 312 5556677',
    role: 'visitor',
    city: 'Karachi',
    volunteer: { status: 'pending', area: 'Kaderu Island', days: ['Fri', 'Sat'], boat: 'A few times', on: '2026-10-30' },
  },
  {
    name: 'Areeba Noor',
    email: 'areeba@timar.com',
    joined: '2026-11-02',
    phone: '+92 333 8889900',
    role: 'visitor',
    city: 'Karachi',
    volunteer: { status: 'pending', area: 'Buddo Island', days: ['Sun'], boat: 'No', on: '2026-11-02' },
  },
]

export async function seedDemoUsers() {
  const db = await getDb()
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10)
  for (const u of DEMO) {
    await db.tx(async (q) => {
      await q(
        `INSERT INTO users (full_name, email, phone, password_hash, role, email_verified, profile_complete,
           city, interests, company_name, designation, industry, company_size, created_at)
         VALUES ($1, $2, $3, $4, $5, true, true, $6, $7, $8, $9, $10, $11, $12::date)
         ON CONFLICT (email) DO UPDATE SET created_at = EXCLUDED.created_at WHERE users.created_at > EXCLUDED.created_at`,
        [u.name, u.email, u.phone, hash, u.role, u.city ?? null, u.interests ?? [], u.company?.name ?? null, u.company?.designation ?? null, u.company?.industry ?? null, u.company?.size ?? null, u.joined],
      )
      const id = (await q('SELECT id FROM users WHERE email = $1', [u.email])).rows[0].id

      const v = u.volunteer
      if (v) {
        await q(
          `INSERT INTO volunteer_applications (user_id, status, area, days, boat, created_at)
           SELECT $1, $2, $3, $4, $5, $6::date WHERE NOT EXISTS (SELECT 1 FROM volunteer_applications WHERE user_id = $1)`,
          [id, v.status, v.area, v.days, v.boat, v.on],
        )
      }

      for (const a of u.adoptions ?? []) {
        await q(
          `INSERT INTO adoptions (user_id, quantity, amount_pkr, plot_code, status, created_at)
           SELECT $1, $2, $3, $4, $5, $6::date
           WHERE NOT EXISTS (SELECT 1 FROM adoptions WHERE user_id = $1 AND quantity = $2 AND created_at::date = $6::date)`,
          [id, a.quantity, a.quantity * PRICE, a.plot, a.status, a.on],
        )
      }
    })
  }
}

/*
  Demo field work: plots, trips with a few bookings, and photo surveys in every state, so the
  plot, trip and survey screens have something to show. Added only if not there yet.
*/
// Pins and outlines checked against the Esri World Imagery and Sentinel-2 maps: all on island land.
const r6 = (n) => Math.round(n * 1e6) / 1e6
// a square around the pin, big enough for the seedlings at about 1.5 m apart (at least 20 m a side)
const box = (lat, lng, seedlings) => {
  const half = Math.max(20, Math.sqrt(seedlings * 2.25)) / 2
  const dLat = half / 111320
  const dLng = half / (111320 * Math.cos((lat * Math.PI) / 180))
  return [[lat + dLat, lng - dLng], [lat + dLat, lng + dLng], [lat - dLat, lng + dLng], [lat - dLat, lng - dLng]].map(([a, b]) => [r6(a), r6(b)])
}
// each plot belongs to one adoption, so its seedlings are the saplings that adopter paid for
const PLOTS = [
  { code: 'KD-014', site: 'Kaderu Island', location: 'north shore', species: 'Avicennia marina', planted: '2026-04-14', seedlings: 25, lat: 24.7824, lng: 67.2562, boundary: box(24.7824, 67.2562, 25) },
  { code: 'KD-021', site: 'Kaderu Island', location: 'east channel', species: 'Avicennia marina', planted: '2026-03-02', seedlings: 15, lat: 24.7784, lng: 67.2595, boundary: box(24.7784, 67.2595, 15) },
  { code: 'KD-027', site: 'Kaderu Island', location: 'islet by the sand spit', species: 'Avicennia marina', planted: '2026-10-03', seedlings: 1000, lat: 24.7791, lng: 67.247, boundary: box(24.7791, 67.247, 1000) },
  { code: 'KD-031', site: 'Kaderu Island', location: 'south creek', species: 'Rhizophora mucronata', planted: '2025-11-20', seedlings: 800, lat: 24.7725, lng: 67.2616, boundary: box(24.7725, 67.2616, 800) },
  { code: 'BU-003', site: 'Buddo Island', location: 'inner flat', species: 'Avicennia marina', planted: '2026-01-15', seedlings: 4000, lat: 24.7286, lng: 67.2072, boundary: box(24.7286, 67.2072, 4000) },
  { code: 'KR-009', site: 'Kairi Creek', location: 'creek mouth', species: 'Avicennia marina', planted: '2025-12-08', seedlings: 1200, lat: null, lng: null },
]

const TRIPS = [
  { title: 'Plantation drive, Kaderu Island', kind: 'drive', date: '2026-12-05', leaves: '07:00', seats: 40, price: 2000 },
  { title: 'Mangrove Safari, Buddo Island', kind: 'safari', date: '2026-12-06', leaves: '08:30', seats: 25, price: 2000 },
  { title: 'Company drive, Kaderu Island', kind: 'drive', date: '2026-12-12', leaves: '07:00', seats: 30, price: 2000 },
  { title: 'School visit, Rehri Goth creeks', kind: 'visit', date: '2026-12-17', leaves: '09:00', seats: 35, price: 1000 },
  { title: 'Plantation drive, Kaderu Island', kind: 'drive', date: '2026-12-19', leaves: '07:00', seats: 40, price: 2000 },
]

// [email, trip date, trip title, seats, status]
const BOOKINGS = [
  ['sponsor@timar.com', '2026-12-05', 'Plantation drive, Kaderu Island', 2, 'paid'],
  ['company@timar.com', '2026-12-12', 'Company drive, Kaderu Island', 30, 'pending'],
]

const stake = (file, n) => ({ src: `/field/${file}-1600.webp`, stake: n, note: '' })

// [plot, title, due, status, photos]; all by the demo volunteer
const SURVEYS = [
  // demo photos from the field day; each visit gets its own set until real survey photos are uploaded
  ['KD-014', 'Month 1 photo survey', '2026-05-16', 'verified', [stake('dsc02039', 1), stake('dsc02056', 2), stake('dsc02044', 3), stake('dsc02067', 4)]],
  ['KD-014', 'Month 3 photo survey', '2026-07-18', 'verified', [stake('dsc02029', 1), stake('dsc02034', 2), stake('dsc02036', 3), stake('dsc02087', 4)]],
  ['KD-014', 'Month 6 photo survey', '2026-10-12', 'verified', [stake('dsc02038', 1), stake('dsc02036', 2), stake('dsc02012', 3), stake('dsc02011', 4)]],
  ['KR-009', 'Photo check after the heat spell', '2026-11-18', 'submitted', [stake('dsc02029', 1), stake('dsc02034', 2), stake('dsc02053', 3), stake('dsc02067', 4)]],
  ['KD-021', 'Month 9 photo survey', '2026-12-02', 'assigned', []],
  ['KD-027', 'Month 1 check on new plot', '2026-12-08', 'assigned', []],
]

export async function seedFieldWork() {
  const db = await getDb()
  await db.tx(async (q) => {
    for (const p of PLOTS) {
      await q(
        `INSERT INTO plots (code, site, location, species, planted_on, seedlings, lat, lng, boundary)
         VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9::jsonb)
         ON CONFLICT (code) DO NOTHING`,
        [p.code, p.site, p.location, p.species, p.planted, p.seedlings, p.lat, p.lng, p.boundary ? JSON.stringify(p.boundary) : null],
      )
    }
    for (const t of TRIPS) {
      await q(
        `INSERT INTO trips (title, kind, trip_date, leaves_at, seats, price_pkr)
         SELECT $1, $2, $3::date, $4, $5, $6 WHERE NOT EXISTS (SELECT 1 FROM trips WHERE title = $1 AND trip_date = $3::date)`,
        [t.title, t.kind, t.date, t.leaves, t.seats, t.price],
      )
    }
    for (const [email, date, title, seats, status] of BOOKINGS) {
      await q(
        `INSERT INTO trip_bookings (trip_id, user_id, seats, amount_pkr, status)
         SELECT t.id, u.id, $4, $4 * t.price_pkr, $5 FROM trips t, users u
         WHERE t.title = $3 AND t.trip_date = $2::date AND u.email = $1
           AND NOT EXISTS (SELECT 1 FROM trip_bookings b WHERE b.trip_id = t.id AND b.user_id = u.id)`,
        [email, date, title, seats, status],
      )
    }
    for (const [plot, title, due, status, photos] of SURVEYS) {
      const done = status !== 'assigned'
      await q(
        `INSERT INTO surveys (plot_id, volunteer_id, title, due_on, status, photos, submitted_at, checked_at)
         SELECT p.id, u.id, $2, $3::date, $4, $5::jsonb,
                CASE WHEN $6 THEN $3::date + time '10:00' END,
                CASE WHEN $4 = 'verified' THEN $3::date + interval '1 day' END
         FROM plots p, users u
         WHERE p.code = $1 AND u.email = 'volunteer@timar.com'
           AND NOT EXISTS (SELECT 1 FROM surveys s WHERE s.plot_id = p.id AND s.title = $2)`,
        [plot, title, due, status, JSON.stringify(photos), done],
      )
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrate()
    .then(seedDemoUsers)
    .then(seedFieldWork)
    .then(closeDb)
    .catch((e) => {
      console.error(e)
      process.exit(1)
    })
}
