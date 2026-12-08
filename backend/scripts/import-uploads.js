/*
  One-off: copies pictures saved on disk by older versions of Timar into the images table.
    npm run uploads:import
  backend/uploads holds public photos and backend/receipts holds private payment receipts. Names
  stay the same, so links already saved in the database keep working. Running it twice is safe:
  pictures already in the table are skipped. The folders are left as they are.
*/
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getDb, closeDb } from '../src/db/index.js'
import { migrate } from '../src/db/migrate.js'

const FOLDERS = [
  { dir: 'uploads', hidden: false },
  { dir: 'receipts', hidden: true },
]

await migrate() // makes sure the images table exists
const db = await getDb()
for (const { dir, hidden } of FOLDERS) {
  if (!existsSync(dir)) continue
  const names = readdirSync(dir).filter((n) => /\.(jpg|png|webp)$/.test(n))
  let added = 0
  for (const name of names) {
    const { rowCount } = await db.query('INSERT INTO images (name, data, private) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING', [
      name,
      readFileSync(join(dir, name)),
      hidden,
    ])
    added += rowCount
  }
  console.log(`${dir}: ${added} copied, ${names.length - added} already there`)
}
await closeDb()
