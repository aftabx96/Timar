/*
  Starts the whole project for development with one command, from this folder:
    npm run dev
  It runs the backend (http://localhost:4000) and the website (http://localhost:5173) together,
  shows both outputs with [api] and [web] in front, and stops both on Ctrl+C.
  Before starting it checks that port 4000 is free, because a second backend cannot start while
  an old one is still running, and then sign in fails.
*/
import { spawn, execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import net from 'node:net'

const windows = process.platform === 'win32'
const colour = { api: '\x1b[32m', web: '\x1b[36m', end: '\x1b[0m' }

// free when nothing answers on it (trying to listen is not enough on Windows, which can share a port)
const answers = (host, port) =>
  new Promise((resolve) => {
    const c = net.connect({ host, port })
    c.setTimeout(1000)
    c.once('connect', () => (c.destroy(), resolve(true)))
    c.once('timeout', () => (c.destroy(), resolve(false)))
    c.once('error', () => resolve(false))
  })
const portFree = async (port) => !(await answers('127.0.0.1', port)) && !(await answers('::1', port))

for (const dir of ['backend', 'frontend']) {
  if (!existsSync(`${dir}/node_modules`)) {
    console.log(`Installing packages in ${dir} (first run only)...`)
    execSync('npm install', { cwd: dir, stdio: 'inherit' })
  }
}
if (!existsSync('backend/.env')) {
  console.log('Note: backend/.env is missing, so the backend uses its local test database instead of Neon.')
}

if (!(await portFree(4000))) {
  console.error(
    '\nPort 4000 is already in use, so the Timar backend cannot start.\n' +
      'Another backend is probably still running: close that window (or press Ctrl+C in it) and run npm run dev again.\n' +
      (windows ? 'To see what uses the port:  netstat -ano | findstr :4000\n' : 'To see what uses the port:  lsof -i :4000\n'),
  )
  process.exit(1)
}

const children = []
function run(name, dir, script) {
  const child = spawn(`npm run ${script}`, { cwd: dir, shell: true, env: { ...process.env, FORCE_COLOR: '1' } })
  const print = (stream) => (data) =>
    String(data)
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .forEach((line) => stream.write(`${colour[name]}[${name}]${colour.end} ${line}\n`))
  child.stdout.on('data', print(process.stdout))
  child.stderr.on('data', print(process.stderr))
  child.on('exit', (code) => {
    console.log(`${colour[name]}[${name}]${colour.end} stopped${code ? ` (exit code ${code})` : ''}`)
    stopAll()
  })
  children.push(child)
}

let stopping = false
function stopAll() {
  if (stopping) return
  stopping = true
  for (const c of children) {
    if (c.exitCode !== null) continue
    // npm starts node in its own process; on Windows the whole tree has to be ended
    if (windows) {
      try {
        execSync(`taskkill /pid ${c.pid} /T /F`, { stdio: 'ignore' })
      } catch {
        /* already gone */
      }
    } else c.kill('SIGINT')
  }
  setTimeout(() => process.exit(0), 300)
}
process.on('SIGINT', stopAll)
process.on('SIGTERM', stopAll)

// the backend answers /api/health once it has reached the database and is listening
const healthy = () =>
  fetch('http://localhost:4000/api/health', { signal: AbortSignal.timeout(2000) })
    .then((r) => r.ok)
    .catch(() => false)

console.log('Starting Timar (Ctrl+C stops it)')
const oldWebsite = !(await portFree(5173))
console.log('')

// The backend runs without a file watcher: on Windows, Node's watcher can restart it with no real
// change, and a restart in the middle of a sign in makes the sign in fail. Restart this command
// after changing backend code. The website still reloads by itself.
run('api', 'backend', 'start')

// The website starts only when the backend is ready. Before that, signing in would fail with
// "server not responding", because the backend first connects to the database (Neon can take a
// few seconds to wake up).
console.log(`${colour.api}[api]${colour.end} connecting to the database, the website starts once the backend is ready...`)
const started = Date.now()
let ready = false
while (!stopping && !ready && Date.now() - started < 120_000) {
  await new Promise((r) => setTimeout(r, 1000))
  ready = await healthy()
}
if (stopping) process.exit(1)
if (!ready) {
  console.error('\nThe backend did not get ready within 2 minutes. Look at the [api] lines above for the reason (often the database or backend/.env).')
  stopAll()
} else {
  run('web', 'frontend', 'dev')
  const secs = Math.round((Date.now() - started) / 1000)
  console.log(`\n  Backend ready after ${secs} s.`)
  console.log(
    oldWebsite
      ? '  An older website window already uses port 5173, so open the "Local:" address the [web] lines show, and close the old window when you can.\n'
      : '  Open http://localhost:5173 when the [web] lines say ready.\n',
  )
}
