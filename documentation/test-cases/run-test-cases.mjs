// Executes the Timar test cases against the real API (in-memory PGlite, seeded demo data) and
// writes the step results to results.json. Stripe is replaced by the same stand-in the backend
// tests use, so card payments can be exercised offline in test mode.
process.env.NODE_ENV = 'test'
process.env.PGLITE_DIR = 'memory://'
process.env.DATABASE_URL = ''
process.env.SMTP_HOST = ''
process.env.STRIPE_SECRET_KEY = 'sk_test_timarStandIn'
const { writeFileSync } = await import('node:fs')
// Uploaded photos and receipts are kept in the database (images table), so no folders are needed.

// Stripe stand-in (as in test/stripe.test.js)
const checkouts = new Map()
const realFetch = globalThis.fetch
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (!u.startsWith('https://api.stripe.com/')) return realFetch(url, opts)
  const reply = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } })
  if (opts.method === 'POST' && u.endsWith('/v1/checkout/sessions')) {
    const f = new URLSearchParams(String(opts.body))
    const id = `cs_test_${checkouts.size + 1}abc`
    const s = { id, url: `https://checkout.stripe.com/c/pay/${id}`, amount_total: Number(f.get('line_items[0][price_data][unit_amount]')), currency: f.get('line_items[0][price_data][currency]'), metadata: Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v])), payment_status: 'unpaid', payment_intent: null }
    checkouts.set(id, s)
    return reply(s)
  }
  const m = u.match(/\/v1\/checkout\/sessions\/([^/?]+)$/)
  if (opts.method === 'GET' && m) return checkouts.has(m[1]) ? reply(checkouts.get(m[1])) : reply({ error: { message: 'No such checkout.session' } }, 404)
  return reply({ error: { message: 'unknown' } }, 400)
}

const { createApp } = await import('../../backend/src/app.js')
const { migrate } = await import('../../backend/src/db/migrate.js')
const { seedDemoUsers, seedFieldWork, DEMO_PASSWORD } = await import('../../backend/src/db/seed.js')
const { seedContent } = await import('../../backend/src/db/seedContent.js')
const { closeDb, getDb } = await import('../../backend/src/db/index.js')
await migrate(); await seedDemoUsers(); await seedFieldWork(); await seedContent()
const server = createApp().listen(0)
const base = `http://localhost:${server.address().port}`

function client() {
  let cookie = ''
  const api = async (method, path, body) => {
    const res = await realFetch(base + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const text = await res.text()
    let b = null
    try { b = text ? JSON.parse(text) : null } catch { b = text }
    return { status: res.status, body: b, headers: res.headers }
  }
  api.cookie = () => cookie
  api.setCookie = (c) => { cookie = c }
  return api
}
const login = async (email, password = DEMO_PASSWORD) => { const a = client(); const r = await a('POST', '/api/auth/login/password', { email, password }); if (r.status !== 200) throw new Error('login ' + email + ' ' + r.status); return a }
const msg = (r) => r.body?.error?.message ?? ''
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const FAKE = 'data:image/png;base64,' + Buffer.from('this is not an image at all').toString('base64')
const ref = (id) => `TMR-${String(id).padStart(4, '0')}`
const q = async (sql, p) => (await (await getDb()).query(sql, p)).rows

// error step: expect status and message; returns [actual, pass]
const err = (r, status, part) => [`${r.status}: "${msg(r)}"`, r.status === status && (!part || msg(r).includes(part))]

const cases = []
const tc = (id, name, desc, prereq, scenario, steps) => cases.push({ id, name, desc, prereq, scenario, steps })
const S = (details, expected, run) => ({ details, expected, run })
const planned = (details, expected) => ({ details, expected, planned: true })

/* ------------------------------------------------------------------ TC-01 Sign up */
const signup = { name: 'Test Adopter', email: 'test.adopter@example.com', phone: '0300 1234567', password: 'Mangrove2026' }
let tc01 = client(), devCode
tc('TC-01', 'Sign Up', 'Verifies that a new user can create an account with a valid name, email, phone and password and confirm the email with the 6 digit code.',
  ['The user has a working email address.', 'The Timar website and API are running.', 'The email is not yet registered.'],
  'A new account is created, the email is verified with the code and the user is taken to profile setup.', [
  S('Submit the sign up form with every field empty.', 'The form is refused and each wrong field is named, starting with "Enter your full name."',
    async () => { const r = await tc01('POST', '/api/auth/signup', { name: '', email: '', phone: '', password: '' }); return err(r, 400, 'Enter your full name.') }),
  S('Enter an invalid email address "ayesha@" and valid other fields.', 'Error: "Enter an email address like name@example.com."',
    async () => err(await tc01('POST', '/api/auth/signup', { ...signup, email: 'ayesha@' }), 400, 'Enter an email address like name@example.com.')),
  S('Enter a password with only letters, "mangroves".', 'Error: "Mix letters and numbers."',
    async () => err(await tc01('POST', '/api/auth/signup', { ...signup, password: 'mangroves' }), 400, 'Mix letters and numbers.')),
  S('Enter a password shorter than 8 characters, "abc12".', 'Error: "Use at least 8 characters."',
    async () => err(await tc01('POST', '/api/auth/signup', { ...signup, password: 'abc12' }), 400, 'Use at least 8 characters.')),
  S('Enter a phone number with too few digits, "12345".', 'Error: "Enter a phone number like 0300 1234567."',
    async () => err(await tc01('POST', '/api/auth/signup', { ...signup, phone: '12345' }), 400, 'Enter a phone number like 0300 1234567.')),
  S('Enter an email that already has a verified account, sponsor@timar.com.', 'Error: "This email already has an account."',
    async () => err(await tc01('POST', '/api/auth/signup', { ...signup, email: 'sponsor@timar.com' }), 409, 'This email already has an account.')),
  S('Enter valid details and click Create account.', 'The account is created as unverified and a 6 digit code is emailed (valid 5 minutes).',
    async () => { const r = await tc01('POST', '/api/auth/signup', signup); devCode = r.body?.devCode; const u = (await q('SELECT email_verified FROM users WHERE email = $1', [signup.email]))[0]; return [`${r.status}: account created, unverified; code sent (resend after ${r.body?.resendIn} s)`, r.status === 201 && /^\d{6}$/.test(devCode) && u?.email_verified === false] }),
  S('Enter a wrong 6 digit code.', 'Error: "That code is not right. 4 tries left."',
    async () => err(await tc01('POST', '/api/auth/verify', { email: signup.email, code: devCode === '000000' ? '111111' : '000000' }), 400, '4 tries left')),
  S('Enter a code that is not 6 digits, "12ab".', 'Error: "Enter the 6 digit code."',
    async () => err(await tc01('POST', '/api/auth/verify', { email: signup.email, code: '12ab' }), 400, 'Enter the 6 digit code.')),
  S('Click Resend code straight away.', 'Error: "Please wait N seconds before asking for another code."',
    async () => err(await tc01('POST', '/api/auth/resend', { email: signup.email, purpose: 'verify' }), 429, 'before asking for another code')),
  S('Enter the correct code from the email.', 'The email is marked verified, a session starts and the user goes to profile setup (profile not complete).',
    async () => { const r = await tc01('POST', '/api/auth/verify', { email: signup.email, code: devCode }); return [`${r.status}: signed in, verified = ${r.body?.user?.verified}, profileComplete = ${r.body?.user?.profileComplete}`, r.status === 200 && r.body.user.verified && !r.body.user.profileComplete && !!tc01.cookie()] }),
  S('Enter the same code again.', 'The used code is refused: "That code has expired. Send a new one."',
    async () => err(await client()('POST', '/api/auth/verify', { email: signup.email, code: devCode }), 400, 'expired')),
])

/* ------------------------------------------------------------------ TC-02 Sign in with password */
tc('TC-02', 'Sign In with Password', 'Verifies sign in with email and password, the error for wrong details, the unverified account path and the delay after repeated failures.',
  ['A verified account exists (sponsor@timar.com, password Timar2026).', 'The user is signed out.'],
  'The user signs in with the right password and lands on the dashboard for their role.', [
  S('Click Sign in with both fields empty.', 'Error asks for a valid email ("Enter an email address like name@example.com.").',
    async () => err(await client()('POST', '/api/auth/login/password', { email: '', password: '' }), 400, 'Enter an email address')),
  S('Enter a registered email with a wrong password.', 'Error: "The email or password is incorrect."',
    async () => err(await client()('POST', '/api/auth/login/password', { email: 'sponsor@timar.com', password: 'Wrong1234' }), 401, 'The email or password is incorrect.')),
  S('Enter an email that has no account.', 'The same error as a wrong password, so it does not reveal which emails exist.',
    async () => err(await client()('POST', '/api/auth/login/password', { email: 'nobody@example.com', password: 'Wrong1234' }), 401, 'The email or password is incorrect.')),
  S('Enter the email in capitals, SPONSOR@TIMAR.COM, with the right password.', 'Sign in works; emails are not case sensitive.',
    async () => { const r = await client()('POST', '/api/auth/login/password', { email: 'SPONSOR@TIMAR.COM', password: DEMO_PASSWORD }); return [`${r.status}: signed in as ${r.body?.user?.name}`, r.status === 200] }),
  S('Sign in to an account that never verified its email (sign up, then sign in before entering the code).', 'Error: "This account is not verified yet. We sent you a new code."',
    async () => { const a = client(); await a('POST', '/api/auth/signup', { ...signup, email: 'unverified@example.com' }); await sleep(31_000); return err(await a('POST', '/api/auth/login/password', { email: 'unverified@example.com', password: signup.password }), 403, 'not verified yet') }),
  S('Enter the right email and password for sponsor@timar.com.', 'A 7 day session cookie (httpOnly) is set and the user data comes back with role "visitor".',
    async () => { const a = client(); const r = await a('POST', '/api/auth/login/password', { email: 'sponsor@timar.com', password: DEMO_PASSWORD }); const sc = r.headers.get('set-cookie') ?? ''; return [`${r.status}: signed in, role ${r.body?.user?.role}; cookie HttpOnly = ${/HttpOnly/i.test(sc)}, Max-Age = ${(sc.match(/Max-Age=(\d+)/) ?? [])[1]} s`, r.status === 200 && /HttpOnly/i.test(sc) && sc.includes('Max-Age=604800')] }),
  S('Enter a wrong password 5 times in a row, then the right one.', 'After the fifth failure: "Too many failed attempts. Try again in N seconds." even for the right password.',
    async () => { const a = client(); for (let i = 0; i < 5; i++) await a('POST', '/api/auth/login/password', { email: 'sponsor@timar.com', password: 'Wrong1234' }); const r = await a('POST', '/api/auth/login/password', { email: 'sponsor@timar.com', password: DEMO_PASSWORD }); return err(r, 429, 'Too many failed attempts') }),
  S('Wait 30 seconds and sign in with the right password.', 'Sign in works again.',
    async () => { await sleep(31_000); const r = await client()('POST', '/api/auth/login/password', { email: 'sponsor@timar.com', password: DEMO_PASSWORD }); return [`${r.status}: signed in after the wait`, r.status === 200] }),
])

/* ------------------------------------------------------------------ TC-03 Sign in with email code */
tc('TC-03', 'Sign In with Email Code', 'Verifies signing in with a one time 6 digit code sent to the email address instead of a password, and the lock after five wrong codes.',
  ['A verified account exists (test.adopter@example.com from TC-01).', 'The user is signed out.'],
  'The user asks for a code, enters it and is signed in.', [
  S('Ask for a code for an email that has no account.', 'The screen looks the same as for a real account (no account is revealed).',
    async () => { const r = await client()('POST', '/api/auth/login/code', { email: 'nobody@example.com' }); return [`${r.status}: same reply, resendIn ${r.body?.resendIn} s, no code`, r.status === 200 && !r.body.devCode] }),
  S('Ask for a code for test.adopter@example.com.', 'A 6 digit code is emailed and the code entry screen opens.',
    async () => { const r = await client()('POST', '/api/auth/login/code', { email: signup.email }); devCode = r.body?.devCode; return [`${r.status}: code sent`, r.status === 200 && /^\d{6}$/.test(devCode ?? '')] }),
  S('Enter a wrong code five times.', 'Each wrong code shows the tries left; the fifth shows "Too many wrong attempts. Send a new code."',
    async () => { let r; const a = client(); const wrong = devCode === '000000' ? '111111' : '000000'; const seen = []; for (let i = 0; i < 5; i++) { r = await a('POST', '/api/auth/login/code/verify', { email: signup.email, code: wrong }); seen.push(msg(r)) } return [`400 x5; last: "${msg(r)}"`, r.status === 400 && msg(r).includes('Too many wrong attempts') && seen[0].includes('4 tries left')] }),
  S('Enter the correct code after the lock.', 'Still refused: the code is locked, a new one is needed.',
    async () => err(await client()('POST', '/api/auth/login/code/verify', { email: signup.email, code: devCode }), 400, 'Too many wrong attempts')),
  S('Wait 30 seconds, click Resend code and enter the new code.', 'The user is signed in.',
    async () => { await sleep(31_000); const a = client(); const s = await a('POST', '/api/auth/resend', { email: signup.email, purpose: 'login' }); const r = await a('POST', '/api/auth/login/code/verify', { email: signup.email, code: s.body?.devCode }); return [`${r.status}: signed in as ${r.body?.user?.email}`, r.status === 200] }),
  S('Enter a code that has passed its 5 minute expiry.', 'Error: "That code has expired. Send a new one."',
    async () => { await sleep(31_000); const a = client(); const s = await a('POST', '/api/auth/login/code', { email: signup.email }); await q(`UPDATE otp_codes SET expires_at = now() - interval '1 second' WHERE purpose = 'login'`); return err(await a('POST', '/api/auth/login/code/verify', { email: signup.email, code: s.body?.devCode }), 400, 'expired') }),
])

/* ------------------------------------------------------------------ TC-04 Reset password */
tc('TC-04', 'Forgot and Reset Password', 'Verifies that a user who forgot the password can set a new one with an emailed code, and that the old password stops working.',
  ['A verified account exists (test.adopter@example.com).'],
  'The user resets the password with the emailed code and is signed in with the new password.', [
  S('Click "Forgot password" and enter the email.', 'A reset code is emailed.',
    async () => { const r = await client()('POST', '/api/auth/password/forgot', { email: signup.email }); devCode = r.body?.devCode; return [`${r.status}: reset code sent`, r.status === 200 && !!devCode] }),
  S('Enter the code and a weak new password "password".', 'Error: "Mix letters and numbers."',
    async () => err(await client()('POST', '/api/auth/password/reset', { email: signup.email, code: devCode, password: 'password' }), 400, 'Mix letters and numbers.')),
  S('Enter the code and a valid new password "NewMangrove7".', 'The password is changed and the user is signed in.',
    async () => { const r = await client()('POST', '/api/auth/password/reset', { email: signup.email, code: devCode, password: 'NewMangrove7' }); return [`${r.status}: password changed, signed in`, r.status === 200] }),
  S('Sign in with the old password.', 'Error: "The email or password is incorrect."',
    async () => err(await client()('POST', '/api/auth/login/password', { email: signup.email, password: signup.password }), 401, 'incorrect')),
  S('Sign in with the new password.', 'Sign in works.',
    async () => { const r = await client()('POST', '/api/auth/login/password', { email: signup.email, password: 'NewMangrove7' }); signup.password = 'NewMangrove7'; return [`${r.status}: signed in`, r.status === 200] }),
])

/* ------------------------------------------------------------------ TC-05 Session and sign out */
tc('TC-05', 'Session and Sign Out', 'Verifies that protected pages need a valid session, that forged or ended sessions are refused and that sign out ends the session.',
  ['The user has an account.'],
  'Only a signed in user with a valid session can open their dashboard data.', [
  S('Open the dashboard data (GET /api/auth/me) without signing in.', 'Refused with 401: "Sign in to do this. If you were signed in, your session has ended."',
    async () => err(await client()('GET', '/api/auth/me'), 401, 'Sign in to do this')),
  S('Send a forged session token.', 'Refused with 401.',
    async () => { const a = client(); a.setCookie('timar_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjF9.forged'); return err(await a('GET', '/api/auth/me'), 401) }),
  S('Sign in and open the dashboard data.', 'The signed in user is returned.',
    async () => { const a = await login('sponsor@timar.com'); const r = await a('GET', '/api/auth/me'); tc05 = a; return [`${r.status}: ${r.body?.user?.email}`, r.status === 200] }),
  S('Click Sign out.', 'The session cookie is cleared (204).',
    async () => { const r = await tc05('POST', '/api/auth/logout'); const sc = r.headers.get('set-cookie') ?? ''; return [`${r.status}: cookie cleared (${/Expires=Thu, 01 Jan 1970/.test(sc) ? 'expired' : sc})`, r.status === 204 && /timar_session=;/.test(sc)] }),
  S('Open the dashboard data again after signing out.', 'Refused with 401.',
    async () => err(await tc05('GET', '/api/auth/me'), 401)),
])
let tc05

/* ------------------------------------------------------------------ TC-06 Profile setup */
let pv, pc, pvol
tc('TC-06', 'Profile Setup and Account Type', 'Verifies the profile setup after sign up, where everyone starts as a visitor, and the later switches: asking to volunteer from the Volunteer tab and switching to a company account from the For companies tab.',
  ['Three new verified accounts that have not set up their profile.'],
  'Each user finishes profile setup as a visitor; one switches to a company account and one asks to volunteer.', [
  S('Open the dashboard before setting up the profile.', 'The user is sent to profile setup first (profileComplete is false).',
    async () => { pv = await newVerified('visitor.one@example.com'); const r = await pv('GET', '/api/auth/me'); return [`${r.status}: profileComplete = ${r.body?.user?.profileComplete}`, r.body?.user?.profileComplete === false] }),
  S('Leave the city empty and save.', 'Error: "Enter the city you live in."',
    async () => err(await pv('PUT', '/api/me/profile', { details: { city: '' } }), 400, 'Enter the city you live in.')),
  S('Upload a profile photo that is not an image type (text/plain data).', 'Error: "Use a PNG, JPG, WebP or GIF image."',
    async () => err(await pv('PUT', '/api/me/profile', { photo: 'data:text/plain;base64,aGk=', details: { city: 'Karachi' } }), 400, 'Use a PNG, JPG, WebP or GIF image.')),
  S('Enter city Karachi and interests, save.', 'Profile saved; the account is a visitor and the profile is complete.',
    async () => { const r = await pv('PUT', '/api/me/profile', { bio: 'I love the creeks', details: { city: 'Karachi', interests: ['Trips'] } }); return [`${r.status}: role ${r.body?.user?.role}, profileComplete ${r.body?.user?.profileComplete}`, r.status === 200 && r.body.user.role === 'visitor' && r.body.user.profileComplete] }),
  S('As a second new user finish setup, open For companies and switch without choosing a size.', 'Error: "Choose how many people work at the company."',
    async () => { pc = await newVerified('company.one@example.com'); await pc('PUT', '/api/me/profile', { details: { city: 'Karachi' } }); return err(await pc('POST', '/api/me/company-account', { company: 'Green Ltd', industry: 'Energy' }), 400, 'Choose how many people work at the company.') }),
  S('Fill company name, industry and size, and switch.', 'The account becomes a company account.',
    async () => { const r = await pc('POST', '/api/me/company-account', { company: 'Green Ltd', designation: 'CSR lead', industry: 'Energy', size: '51 to 200' }); return [`${r.status}: role ${r.body?.user?.role}, company ${r.body?.user?.profile?.company}`, r.status === 200 && r.body?.user?.role === 'company'] }),
  S('Switch to a company account again.', 'Error 409: "This is already a company account."',
    async () => err(await pc('POST', '/api/me/company-account', { company: 'Green Ltd', industry: 'Energy', size: '51 to 200' }), 409, 'already a company account')),
  S('As the company, ask to volunteer.', 'Refused 403: "Volunteering is for personal accounts. ..."',
    async () => err(await pc('POST', '/api/me/volunteer-request', { area: 'Rehri Goth', days: ['Sat'], boat: 'No', emergency: '0300 7654321' }), 403, 'Volunteering is for personal accounts')),
  S('As a third new user finish setup, open Volunteer and ask to volunteer without picking any day.', 'Error: "Pick at least one day you can usually come."',
    async () => { pvol = await newVerified('volunteer.one@example.com'); await pvol('PUT', '/api/me/profile', { details: { city: 'Karachi' } }); return err(await pvol('POST', '/api/me/volunteer-request', { area: 'Rehri Goth', days: [], boat: 'No', emergency: '0300 7654321' }), 400, 'Pick at least one day you can usually come.') }),
  S('Fill area, days, boat and emergency number, and send the request.', 'The user stays a visitor and a pending volunteer request is filed; staff get a "New volunteer request" notification.',
    async () => { const r = await pvol('POST', '/api/me/volunteer-request', { area: 'Rehri Goth', days: ['Sat'], boat: 'No', emergency: '0300 7654321' }); const n = (await (await login('admin@timar.com'))('GET', '/api/me/notifications')).body.notifications[0]; return [`${r.status}: role ${r.body?.user?.role}, volunteerStatus ${r.body?.user?.volunteerStatus}; staff notification "${n?.title}"`, r.body?.user?.role === 'visitor' && r.body.user.volunteerStatus === 'pending' && n?.title === 'New volunteer request'] }),
  S('Ask to volunteer as the demo volunteer (already approved).', 'Error 409: "You are already a Timar volunteer."',
    async () => err(await (await login('volunteer@timar.com'))('POST', '/api/me/volunteer-request', { area: 'Rehri Goth', days: ['Sat'], boat: 'No', emergency: '0300 7654321' }), 409, 'already a Timar volunteer')),
])
async function newVerified(email) {
  const a = client()
  const r = await a('POST', '/api/auth/signup', { ...signup, email, password: 'Mangrove2026' })
  await a('POST', '/api/auth/verify', { email, code: r.body.devCode })
  return a
}

/* ------------------------------------------------------------------ TC-07 Edit profile and password */
tc('TC-07', 'Edit Profile and Change Password', 'Verifies that a signed in user can edit the profile details and change the password from the profile page.',
  ['Signed in as the visitor from TC-06 (visitor.one@example.com).'],
  'The user updates the name and phone, then changes the password.', [
  S('Change the name to one letter, "A".', 'Error: "Enter your full name, at least 2 letters."',
    async () => err(await pv('PUT', '/api/me/account', { name: 'A', phone: '0300 1234567', notify: { surveys: true, trips: true, news: false }, details: { city: 'Karachi', interests: [] } }), 400, 'at least 2 letters')),
  S('Enter an "About you" text over 160 characters.', 'Error: Keep "About you" to 160 characters.',
    async () => err(await pv('PUT', '/api/me/account', { name: 'Visitor One', phone: '0300 1234567', bio: 'x'.repeat(161), notify: { surveys: true, trips: true, news: false }, details: { city: 'Karachi', interests: [] } }), 400, '160 characters')),
  S('Change the name to "Visitor One", the phone and the city, save.', 'The profile is saved and the new values are shown.',
    async () => { const r = await pv('PUT', '/api/me/account', { name: 'Visitor One', phone: '0321 5550000', notify: { surveys: true, trips: false, news: true }, details: { city: 'Hyderabad', interests: ['Trips'] } }); return [`${r.status}: ${r.body?.user?.name}, ${r.body?.user?.phone}, ${r.body?.user?.profile?.city}`, r.status === 200 && r.body.user.name === 'Visitor One' && r.body.user.profile.city === 'Hyderabad'] }),
  S('Change the password with a wrong current password.', 'Error: "That is not your current password. ..."',
    async () => err(await pv('PUT', '/api/me/password', { current: 'Wrong1234', password: 'Another2026' }), 400, 'That is not your current password.')),
  S('Use the current password as the new password.', 'Error: "The new password is the same as the current one. ..."',
    async () => err(await pv('PUT', '/api/me/password', { current: 'Mangrove2026', password: 'Mangrove2026' }), 400, 'same as the current one')),
  S('Enter the right current password and a new valid password.', 'Password changed (204); signing in with the new password works.',
    async () => { const r = await pv('PUT', '/api/me/password', { current: 'Mangrove2026', password: 'Another2026' }); const l = await client()('POST', '/api/auth/login/password', { email: 'visitor.one@example.com', password: 'Another2026' }); return [`${r.status}: changed; new sign in ${l.status}`, r.status === 204 && l.status === 200] }),
])

/* ------------------------------------------------------------------ TC-08 Adopt mangroves */
let adopter, adId, adId2
tc('TC-08', 'Adopt Mangroves (Place and Cancel)', 'Verifies that a visitor or company can place an adoption of mangroves in fives at Rs. 300 each and cancel it while it is unpaid.',
  ['Signed in as a visitor (visitor.one@example.com) with a complete profile.'],
  'The user places an adoption, gets a TMR reference and can cancel it before paying.', [
  S('Open "Adopt a mangrove" and enter 0 mangroves.', 'Error: "Adopt at least 5 mangroves."',
    async () => { adopter = await login('visitor.one@example.com', 'Another2026'); return err(await adopter('POST', '/api/me/adoptions', { quantity: 0 }), 400, 'Adopt at least 5 mangroves.') }),
  S('Enter 7 mangroves (not a multiple of 5).', 'Error: "Mangroves are adopted in fives: 5, 10, 15 and so on."',
    async () => err(await adopter('POST', '/api/me/adoptions', { quantity: 7 }), 400, 'Mangroves are adopted in fives')),
  S('Enter 10,005 mangroves.', 'Error: "For more than 10,000 mangroves, please contact Saltwater Marina."',
    async () => err(await adopter('POST', '/api/me/adoptions', { quantity: 10005 }), 400, 'For more than 10,000 mangroves')),
  S('Enter 5 mangroves and click Adopt.', 'Adoption created with a TMR-xxxx reference, amount Rs. 1,500, status waiting for payment.',
    async () => { const r = await adopter('POST', '/api/me/adoptions', { quantity: 5 }); adId = r.body?.adoption?.id; return [`${r.status}: ${r.body?.adoption?.reference}, Rs. ${r.body?.adoption?.amount}, status ${r.body?.adoption?.status}`, r.status === 201 && r.body.adoption.amount === 1500 && r.body.adoption.status === 'pending'] }),
  S('Try to adopt while signed in as a volunteer (volunteer@timar.com).', 'Refused: "Only visitors and companies can do this. ..."',
    async () => err(await (await login('volunteer@timar.com'))('POST', '/api/me/adoptions', { quantity: 5 }), 403, 'Only visitors and companies')),
  S('Place a second adoption of 5 and cancel it.', 'The unpaid adoption is cancelled (204) and leaves the list.',
    async () => { const r = await adopter('POST', '/api/me/adoptions', { quantity: 5 }); const d = await adopter('DELETE', `/api/me/adoptions/${r.body.adoption.id}`); const list = await adopter('GET', '/api/me/adoptions'); return [`${d.status}: cancelled; ${list.body.adoptions.length} adoption(s) left`, d.status === 204 && list.body.adoptions.length === 1] }),
  S('Try to cancel another user\'s adoption by its number.', 'Refused with 404: "You have no adoption with that reference. ..."',
    async () => { const other = (await q(`SELECT a.id FROM adoptions a JOIN users u ON u.id = a.user_id WHERE u.email = 'sponsor@timar.com' LIMIT 1`))[0].id; return err(await adopter('DELETE', `/api/me/adoptions/${other}`), 404, 'You have no adoption with that reference') }),
])

/* ------------------------------------------------------------------ TC-09 Transfer proof */
let staff
tc('TC-09', 'Pay by Transfer and Send Proof', 'Verifies that an adopter who paid by bank or JazzCash transfer can send the transaction ID and a receipt screenshot for staff to check.',
  ['An unpaid adoption exists (from TC-08).', 'The adopter is signed in.'],
  'The adopter sends valid proof and the adoption waits for staff to check it.', [
  S('Send the proof without a receipt screenshot.', 'Error: "Attach a screenshot of the payment receipt from your bank or JazzCash app."',
    async () => err(await adopter('PUT', `/api/me/adoptions/${adId}/proof`, { transactionId: 'JC12345678' }), 400, 'Attach a screenshot')),
  S('Paste the whole SMS text as the transaction ID ("Paid Rs.1500 to Saltwater!").', 'Error: "A transaction ID has only letters, numbers and dashes. ..."',
    async () => err(await adopter('PUT', `/api/me/adoptions/${adId}/proof`, { transactionId: 'Paid Rs.1500 to Saltwater!', receipt: PNG }), 400, 'only letters, numbers and dashes')),
  S('Attach a file that is named .png but is not a real image.', 'Error: "That file is not a real JPG, PNG or WebP image. ..."',
    async () => err(await adopter('PUT', `/api/me/adoptions/${adId}/proof`, { transactionId: 'JC12345678', receipt: FAKE }), 400, 'not a real JPG, PNG or WebP')),
  S('Enter transaction ID "jc12345678" and attach a real screenshot.', 'Proof saved; the ID is stored in capitals and the adoption shows "proof sent".',
    async () => { const r = await adopter('PUT', `/api/me/adoptions/${adId}/proof`, { transactionId: 'jc12345678', receipt: PNG }); const p = r.body?.adoption?.proof; return [`${r.status}: ID ${p?.transactionId}, receipt ${p?.hasReceipt}, sent ${!!p?.sentAt}`, r.status === 200 && p.transactionId === 'JC12345678' && p.hasReceipt] }),
  S('Open the own receipt; then try to open it signed in as a different user.', 'The owner gets the image; another user gets 404.',
    async () => { const own = await adopter('GET', `/api/me/adoptions/${adId}/receipt`); const other = await (await login('sponsor@timar.com'))('GET', `/api/me/adoptions/${adId}/receipt`); return [`owner ${own.status} (${own.headers.get('content-type')}), other user ${other.status}`, own.status === 200 && other.status === 404] }),
])

/* ------------------------------------------------------------------ TC-10 Pay by card */
tc('TC-10', 'Pay by Card (Stripe Test Mode)', 'Verifies that an adopter can pay by card through Stripe Checkout and that only a paid checkout for the right adoption and amount marks it paid.',
  ['A Stripe test key is configured (a Stripe stand-in answering like the Stripe API was used).', 'The adopter has an unpaid adoption.'],
  'The adopter pays by card and the adoption becomes paid by card.', [
  S('Place an adoption of 10 and click Pay by card.', 'A Stripe Checkout page address is returned for Rs. 3,000.',
    async () => { const r = await adopter('POST', '/api/me/adoptions', { quantity: 10 }); adId2 = r.body.adoption.id; const c = await adopter('POST', `/api/me/adoptions/${adId2}/checkout`); tc10.session = [...checkouts.values()].at(-1); return [`${c.status}: checkout ${tc10.session?.id}, amount ${tc10.session?.amount_total / 100} ${tc10.session?.currency}`, c.status === 200 && !!c.body?.url && tc10.session.amount_total === 300000] }),
  S('Come back from Stripe before paying (checkout unpaid).', 'Error 402: "Stripe has not received this card payment yet, ..."',
    async () => err(await adopter('POST', `/api/me/adoptions/${adId2}/checkout/confirm`, { session: tc10.session.id }), 402, 'Stripe has not received')),
  S('Use the checkout of this adoption to confirm a different adoption.', 'Error: "That Stripe checkout belongs to a different adoption."',
    async () => err(await adopter('POST', `/api/me/adoptions/${adId}/checkout/confirm`, { session: tc10.session.id }), 400, 'belongs to a different adoption')),
  S('Pay with the Stripe test card and come back.', 'The adoption is marked paid by card and a confirmation is shown.',
    async () => { tc10.session.payment_status = 'paid'; tc10.session.payment_intent = 'pi_test_1'; const r = await adopter('POST', `/api/me/adoptions/${adId2}/checkout/confirm`, { session: tc10.session.id }); return [`${r.status}: status ${r.body?.adoption?.status}, paid by ${r.body?.adoption?.paidBy}`, r.status === 200 && r.body.adoption.status === 'paid' && r.body.adoption.paidBy === 'card'] }),
  S('Reload the confirmation page (confirm the same checkout again).', 'Nothing changes; the page says it is already paid.',
    async () => { const r = await adopter('POST', `/api/me/adoptions/${adId2}/checkout/confirm`, { session: tc10.session.id }); return [`${r.status}: already = ${r.body?.already}`, r.status === 200 && r.body.already === true] }),
])
const tc10 = {}

/* ------------------------------------------------------------------ TC-11 Staff verify payment */
tc('TC-11', 'Verify Payment Proof (Staff)', 'Verifies that Saltwater Marina staff can view a transfer proof, turn it down with a reason or mark the adoption paid.',
  ['Signed in as admin@timar.com.', 'An adoption with proof sent exists (from TC-09).'],
  'Staff turn down a wrong proof, the adopter sends it again, and staff mark it paid.', [
  S('Open Payments and view the receipt screenshot.', 'The receipt image opens for staff.',
    async () => { staff = await login('admin@timar.com'); const r = await staff('GET', `/api/admin/adoptions/${adId}/receipt`); return [`${r.status}: ${r.headers.get('content-type')}`, r.status === 200 && /image/.test(r.headers.get('content-type'))] }),
  S('Click "Not accepted" with a reason of 3 letters, "bad".', 'Error: "Say why the proof was not accepted, so the adopter knows what to fix."',
    async () => err(await staff('POST', `/api/admin/adoptions/${adId}/reject-proof`, { reason: 'bad' }), 400, 'Say why the proof was not accepted')),
  S('Turn the proof down with reason "Amount does not match the transfer".', 'The proof is cleared, the adopter sees the reason and an email is sent.',
    async () => { const r = await staff('POST', `/api/admin/adoptions/${adId}/reject-proof`, { reason: 'Amount does not match the transfer' }); const a = (await adopter('GET', '/api/me/adoptions')).body.adoptions.find((x) => x.id === adId); return [`${r.status}: adopter sees "${a.proof.rejectedNote}", status ${a.status}`, r.status === 204 && a.proof.rejectedNote && a.status === 'pending' && !a.proof.sentAt] }),
  S('Click "Not accepted" again while no new proof has been sent.', 'Error 409: "The adopter has not sent proof for TMR-xxxx yet, ..."',
    async () => err(await staff('POST', `/api/admin/adoptions/${adId}/reject-proof`, { reason: 'Amount does not match' }), 409, 'has not sent proof')),
  S('The adopter sends the proof again; staff click "Mark paid".', 'The adoption becomes paid (by transfer) and the adopter is emailed.',
    async () => { await adopter('PUT', `/api/me/adoptions/${adId}/proof`, { transactionId: 'JC12345679', receipt: PNG }); const r = await staff('POST', `/api/admin/adoptions/${adId}/paid`); const a = (await adopter('GET', '/api/me/adoptions')).body.adoptions.find((x) => x.id === adId); return [`${r.status}: status ${a.status}, paid by ${a.paidBy}`, r.status === 204 && a.status === 'paid' && a.paidBy === 'transfer'] }),
  S('Click "Mark paid" again on the same adoption.', 'Error 409: "TMR-xxxx is already marked paid, so there is nothing to confirm."',
    async () => err(await staff('POST', `/api/admin/adoptions/${adId}/paid`), 409, 'already marked paid')),
  S('Try to cancel the paid adoption as the adopter.', 'Refused 409: paid adoptions cannot be cancelled.',
    async () => err(await adopter('DELETE', `/api/me/adoptions/${adId}`), 409, 'cannot be cancelled')),
])

/* ------------------------------------------------------------------ TC-12 Assign plot */
let freePlot
tc('TC-12', 'Assign Adoption to a Plot (Staff)', 'Verifies that staff can plant a paid adoption in a free plot or in the adopter\'s own plot, and that plots are never shared between adopters.',
  ['Signed in as admin@timar.com.', 'Paid adoptions from TC-10 and TC-11 exist.', 'A free plot exists (added in this test).'],
  'A paid adoption is assigned to a free plot, and a later one is added to the same plot.', [
  S('Choose a plot for an unpaid adoption (sponsor@timar.com\'s pending one).', 'Error: "TMR-xxxx is not paid yet. ..."',
    async () => { const pend = (await q(`SELECT a.id FROM adoptions a JOIN users u ON u.id = a.user_id WHERE u.email = 'sponsor@timar.com' AND a.status = 'pending'`))[0].id; return err(await staff('PUT', `/api/admin/adoptions/${pend}/plot`, { plot: 'KD-014' }), 400, 'is not paid yet') }),
  S('Enter a plot code in the wrong format, "K14".', 'Error: "Use a plot code like KD-014."',
    async () => err(await staff('PUT', `/api/admin/adoptions/${adId}/plot`, { plot: 'K14' }), 400, 'Use a plot code like KD-014.')),
  S('Enter a plot that does not exist, "KD-999".', 'Error: "There is no plot KD-999. Add it under Plots first, ..."',
    async () => err(await staff('PUT', `/api/admin/adoptions/${adId}/plot`, { plot: 'KD-999' }), 400, 'There is no plot KD-999')),
  S('Choose plot KD-014, which belongs to another adopter.', 'Error 409: "KD-014 belongs to another adopter. Plots are not shared; ..."',
    async () => err(await staff('PUT', `/api/admin/adoptions/${adId}/plot`, { plot: 'KD-014' }), 409, 'belongs to another adopter')),
  S('Add a new plot on Buddo Island and choose it for the adoption.', 'The adoption is planted in the new plot; the adopter is emailed.',
    async () => { const p = await staff('POST', '/api/admin/plots', { site: 'Buddo Island', location: 'test strip', species: 'Avicennia marina', plantedOn: '2026-12-01', seedlings: 5 }); freePlot = p.body.plot.code; const r = await staff('PUT', `/api/admin/adoptions/${adId}/plot`, { plot: freePlot, note: 'Near stake 2' }); return [`${r.status}: planted in ${r.body?.plot}, added to existing = ${r.body?.added}`, r.status === 200 && r.body.plot === freePlot && r.body.added === false] }),
  S('Choose the same plot for the adopter\'s second (card) adoption of 10.', 'Added to the adopter\'s own plot; its seedling count goes up by 10.',
    async () => { const r = await staff('PUT', `/api/admin/adoptions/${adId2}/plot`, { plot: freePlot }); const s = (await q('SELECT seedlings FROM plots WHERE code = $1', [freePlot]))[0].seedlings; return [`${r.status}: added = ${r.body?.added}, plot now has ${s} seedlings`, r.status === 200 && r.body.added === true && s === 15] }),
  S('Choose a plot again for an adoption that already has one.', 'Error 409: "TMR-xxxx is already planted in ..."',
    async () => err(await staff('PUT', `/api/admin/adoptions/${adId}/plot`, { plot: freePlot }), 409, 'is already planted in')),
])

/* ------------------------------------------------------------------ TC-13 Track adopted plot */
tc('TC-13', 'Track Adopted Plot', 'Verifies that an adopter sees where their mangroves were planted and the verified survey photos of their plots.',
  ['Adoptions planted in plots (TC-12, and the demo adopter sponsor@timar.com).'],
  'The adopter opens "My mangroves" and sees their plots and photo timeline.', [
  S('Open "My mangroves" as visitor.one@example.com.', 'One plot is listed with 15 mangroves.',
    async () => { const r = await adopter('GET', '/api/me/plots'); const p = r.body?.plots ?? []; return [`${r.status}: ${p.map((x) => `${x.code} (${x.mine})`).join(', ')}`, p.length === 1 && p[0].mine === 15] }),
  S('Open "My mangroves" as sponsor@timar.com.', 'Plots KD-014 and KD-021 are listed; KD-014 shows its verified survey photos only.',
    async () => { const r = await (await login('sponsor@timar.com'))('GET', '/api/me/plots'); const p = r.body.plots; const kd = p.find((x) => x.code === 'KD-014'); return [`${r.status}: ${p.map((x) => x.code).join(', ')}; KD-014 has ${kd?.surveys.length} verified surveys`, p.length === 2 && kd.surveys.length === 3] }),
  S('Open the dashboard user data as the adopter.', 'The account counts as an adopter (adopted = number of paid mangroves).',
    async () => { const r = await adopter('GET', '/api/auth/me'); return [`${r.status}: adopted = ${r.body?.user?.adopted}`, r.body?.user?.adopted === 15] }),
  S('Open "My mangroves" for a user with no adoptions.', 'An empty list is shown.',
    async () => { const r = await pc('GET', '/api/me/plots'); return [`${r.status}: ${r.body?.plots?.length} plots`, r.status === 200 && r.body.plots.length === 0] }),
])

/* ------------------------------------------------------------------ TC-14 Volunteer requests */
tc('TC-14', 'Review Volunteer Requests (Staff)', 'Verifies that staff can approve or decline volunteer requests and that approval turns the applicant into a volunteer.',
  ['A pending volunteer request exists (volunteer.one@example.com from TC-06).', 'Signed in as admin@timar.com.'],
  'Staff approve a pending request and the person gets the volunteer dashboard.', [
  S('Open Volunteers.', 'The pending request from volunteer.one@example.com is listed (only pending requests are shown) with area and days.',
    async () => { const r = await staff('GET', '/api/admin/volunteer-applications'); const a = r.body.applications.find((x) => x.email === 'volunteer.one@example.com'); tc14.id = a?.id; return [`${r.status}: listed among ${r.body.applications.length} pending; ${a?.email}, ${a?.area}, ${a?.days?.join(' ')}`, !!a] }),
  S('Use an unknown decision in the address (/hold).', 'Refused with 404.',
    async () => err(await staff('POST', `/api/admin/volunteer-applications/${tc14.id}/hold`), 404)),
  S('Click Approve.', 'The request is approved and the user\'s role becomes volunteer.',
    async () => { const r = await staff('POST', `/api/admin/volunteer-applications/${tc14.id}/approve`); const u = await pvol('GET', '/api/auth/me'); return [`${r.status}: role now ${u.body.user.role}`, r.status === 204 && u.body.user.role === 'volunteer'] }),
  S('Click Approve again on the same request.', 'Error 404: "That request was already handled or does not exist."',
    async () => err(await staff('POST', `/api/admin/volunteer-applications/${tc14.id}/approve`), 404, 'already handled')),
  S('A new user applies and staff click Decline.', 'The request is declined and the user stays a visitor.',
    async () => { const a = await newVerified('volunteer.two@example.com'); await a('PUT', '/api/me/profile', { details: { city: 'Karachi' } }); await a('POST', '/api/me/volunteer-request', { area: 'Kaderu Island', days: ['Sun'], boat: 'Yes', emergency: '0300 7654321' }); const id = (await staff('GET', '/api/admin/volunteer-applications')).body.applications.find((x) => x.email === 'volunteer.two@example.com').id; const r = await staff('POST', `/api/admin/volunteer-applications/${id}/decline`); const u = await a('GET', '/api/auth/me'); return [`${r.status}: role ${u.body.user.role}, request ${u.body.user.volunteerStatus}`, r.status === 204 && u.body.user.role === 'visitor' && u.body.user.volunteerStatus === 'declined'] }),
  S('Open Volunteers signed in as a volunteer (not staff).', 'Refused 403: "Only admins and field coordinators can do this. ..."',
    async () => err(await pvol('GET', '/api/admin/volunteer-applications'), 403, 'Only admins and field coordinators')),
])
const tc14 = {}

/* ------------------------------------------------------------------ TC-15 Users and roles */
tc('TC-15', 'Manage Users and Roles (Admin)', 'Verifies that an admin can change a user\'s role, and that coordinators and the admin\'s own account cannot be changed this way.',
  ['Signed in as admin@timar.com.'],
  'The admin makes a user a field coordinator.', [
  S('Open Users and roles.', 'All accounts are listed with role, verified flag and adopted count.',
    async () => { const r = await staff('GET', '/api/admin/users'); return [`${r.status}: ${r.body.users.length} users listed`, r.status === 200 && r.body.users.length > 5] }),
  S('Change visitor.one@example.com to "coordinator".', 'Role changed (204).',
    async () => { const id = (await q(`SELECT id FROM users WHERE email = 'visitor.one@example.com'`))[0].id; tc15.id = id; const r = await staff('PUT', `/api/admin/users/${id}/role`, { role: 'coordinator' }); return [`${r.status}: role changed`, r.status === 204] }),
  S('Pick a role that does not exist, "superuser".', 'Refused with 400 (invalid option).',
    async () => { const r = await staff('PUT', `/api/admin/users/${tc15.id}/role`, { role: 'superuser' }); return [`${r.status}: "${msg(r)}"`, r.status === 400] }),
  S('Change the admin\'s own role.', 'Error: "You cannot change your own role."',
    async () => { const me = (await q(`SELECT id FROM users WHERE email = 'admin@timar.com'`))[0].id; return err(await staff('PUT', `/api/admin/users/${me}/role`, { role: 'visitor' }), 400, 'You cannot change your own role.') }),
  S('Sign in as the new coordinator and try to change a role.', 'Error 403: "Only an admin can change roles."',
    async () => { tc15.coord = await login('visitor.one@example.com', 'Another2026'); return err(await tc15.coord('PUT', `/api/admin/users/${tc15.id}/role`, { role: 'admin' }), 403, 'Only an admin can change roles.') }),
  S('As the coordinator open the admin overview.', 'The overview numbers load (coordinators share the admin dashboard).',
    async () => { const r = await tc15.coord('GET', '/api/admin/overview'); return [`${r.status}: ${r.body?.plots} plots, ${r.body?.adopted} mangroves adopted`, r.status === 200] }),
])
const tc15 = {}

/* ------------------------------------------------------------------ TC-16 Plot management */
let newPlotId, newPlotCode
tc('TC-16', 'Plot Management (Add, Edit, Delete)', 'Verifies that staff can add a plot with an outline, edit it and delete it, and that plots with adoptions or surveys cannot be deleted.',
  ['Signed in as admin@timar.com (or a field coordinator).'],
  'Staff add a plot on Kaderu Island, edit it and delete it.', [
  S('Open Plots; the public plot list loads for anyone.', 'All plots are listed with code, site, seedlings and status.',
    async () => { const r = await client()('GET', '/api/plots'); return [`${r.status}: ${r.body.plots.length} plots`, r.status === 200 && r.body.plots.length >= 6] }),
  S('Click "Add plot" and pick Kaderu Island.', 'The next code on the site is suggested (KD-032, after KD-031).',
    async () => { const r = await staff('GET', '/api/admin/plots/next-code?site=Kaderu%20Island'); return [`${r.status}: ${r.body?.code}`, r.body?.code === 'KD-032'] }),
  S('Draw an outline with only 3 corners and save.', 'Error: "Draw at least four corners for the outline."',
    async () => err(await staff('POST', '/api/admin/plots', { site: 'Kaderu Island', species: 'Avicennia marina', plantedOn: '2026-12-05', seedlings: 50, boundary: [[24.77, 67.25], [24.771, 67.25], [24.771, 67.251]] }), 400, 'Draw at least four corners')),
  S('Leave the planting date empty.', 'Error: "Pick the planting date."',
    async () => err(await staff('POST', '/api/admin/plots', { site: 'Kaderu Island', species: 'Avicennia marina', plantedOn: '', seedlings: 50 }), 400, 'Pick the planting date.')),
  S('Fill all fields with a 4 corner outline and save.', 'Plot KD-032 is created with status "new".',
    async () => { const r = await staff('POST', '/api/admin/plots', { site: 'Kaderu Island', location: 'west bank', species: 'Avicennia marina', plantedOn: '2026-12-05', seedlings: 50, lat: 24.77, lng: 67.25, boundary: [[24.77, 67.25], [24.771, 67.25], [24.771, 67.251], [24.77, 67.251]] }); newPlotId = r.body?.plot?.id; newPlotCode = r.body?.plot?.code; return [`${r.status}: ${newPlotCode}, status ${r.body?.plot?.status}`, r.status === 201 && newPlotCode === 'KD-032'] }),
  S('Edit the plot and change its code to KD-014 (already used).', 'Error 409: "Another plot already uses that code."',
    async () => err(await staff('PUT', `/api/admin/plots/${newPlotId}`, { code: 'KD-014', site: 'Kaderu Island', species: 'Avicennia marina', plantedOn: '2026-12-05', seedlings: 60 }), 409, 'Another plot already uses that code.')),
  S('Edit the seedlings to 60 and save.', 'The plot is updated.',
    async () => { const r = await staff('PUT', `/api/admin/plots/${newPlotId}`, { code: newPlotCode, site: 'Kaderu Island', location: 'west bank', species: 'Avicennia marina', plantedOn: '2026-12-05', seedlings: 60 }); return [`${r.status}: seedlings ${r.body?.plot?.seedlings}`, r.body?.plot?.seedlings === 60] }),
  S('Try to add a plot signed in as an adopter (sponsor@timar.com).', 'Refused with 403.',
    async () => err(await (await login('sponsor@timar.com'))('POST', '/api/admin/plots', { site: 'Kaderu Island', species: 'Avicennia marina', plantedOn: '2026-12-05', seedlings: 5 }), 403)),
  S('Delete plot KD-014, which has adoptions and surveys.', 'Error 409: "This plot has adoptions or surveys, so it cannot be deleted."',
    async () => { const id = (await q(`SELECT id FROM plots WHERE code = 'KD-014'`))[0].id; return err(await staff('DELETE', `/api/admin/plots/${id}`), 409, 'cannot be deleted') }),
  S('Delete the new plot KD-032.', 'The plot is deleted (204) and no longer listed.',
    async () => { const r = await staff('DELETE', `/api/admin/plots/${newPlotId}`); const l = await client()('GET', '/api/plots'); return [`${r.status}: listed afterwards = ${l.body.plots.some((p) => p.code === newPlotCode)}`, r.status === 204 && !l.body.plots.some((p) => p.code === newPlotCode)] }),
])

/* ------------------------------------------------------------------ TC-17 Drives */
let driveId
tc('TC-17', 'Publish a Plantation Drive Record (Staff)', 'Verifies that staff can create a drive record with photos, keep it as a draft, publish it in the Journal and delete it.',
  ['Signed in as admin@timar.com.'],
  'Staff create a drive as a draft, upload a photo, publish it and the public sees it.', [
  S('Upload a drive photo that is not a real image.', 'Error: "That file is not a real JPG, PNG or WebP image. ..."',
    async () => err(await staff('POST', '/api/uploads', { data: FAKE }), 400, 'not a real JPG, PNG or WebP')),
  S('Upload a real PNG photo.', 'The photo is saved in the images table and its /uploads/... address opens the image.',
    async () => { const r = await staff('POST', '/api/uploads', { data: PNG }); tc17.src = r.body?.url; const g = await client()('GET', r.body.url); return [`${r.status}: ${r.body?.url}; served from the database: ${g.status} ${g.headers.get('content-type')}`, r.status === 201 && /^\/uploads\/[\w-]+\.png$/.test(r.body.url) && g.status === 200] }),
  S('Save a new drive with a 2 letter title "Go".', 'Error: "Give the drive a title."',
    async () => err(await staff('POST', '/api/admin/drives', { title: 'Go', date: '2026-12-06', site: 'Kaderu Island' }), 400, 'Give the drive a title.')),
  S('Enter a start time "7:5".', 'Error: "Use a time like 07:30."',
    async () => err(await staff('POST', '/api/admin/drives', { title: 'Test drive', date: '2026-12-06', startTime: '7:5', site: 'Kaderu Island' }), 400, 'Use a time like 07:30.')),
  S('Fill the form with the photo and save as draft.', 'The drive is saved, not published, and the public Journal does not show it.',
    async () => { const r = await staff('POST', '/api/admin/drives', { title: 'Test drive December', date: '2026-12-06', startTime: '07:00', endTime: '11:30', site: 'Kaderu Island', people: 20, saplings: 400, summary: 'Test drive.', photos: [{ src: tc17.src, caption: 'Planting' }] }); driveId = r.body?.drive?.id; const pub = await client()('GET', `/api/drives/${driveId}`); return [`${r.status}: draft saved; public view ${pub.status}`, r.status === 201 && pub.status === 404] }),
  S('Edit the drive and tick Published.', 'The drive appears in the public Journal.',
    async () => { const r = await staff('PUT', `/api/admin/drives/${driveId}`, { title: 'Test drive December', date: '2026-12-06', site: 'Kaderu Island', saplings: 400, photos: [{ src: tc17.src }], published: true }); const pub = await client()('GET', '/api/drives'); return [`${r.status}: in public list = ${pub.body.drives.some((d) => d.id === driveId)}`, r.status === 200 && pub.body.drives.some((d) => d.id === driveId)] }),
  S('Delete the drive.', 'The drive is deleted and the public link shows "There is no field drive with that number. ..."',
    async () => { const r = await staff('DELETE', `/api/admin/drives/${driveId}`); const pub = await client()('GET', `/api/drives/${driveId}`); return [`${r.status}; then public ${pub.status}: "${msg(pub)}"`, r.status === 204 && pub.status === 404] }),
])
const tc17 = {}

/* ------------------------------------------------------------------ TC-18 Articles */
let artId
tc('TC-18', 'Publish an Awareness Article (Staff)', 'Verifies that staff can write, publish, unpublish and delete articles and that each gets a unique web address (slug).',
  ['Signed in as admin@timar.com.'],
  'Staff publish an awareness article and the public can read it at /journal/<slug>.', [
  S('Save an article with a body of a few words.', 'Error: "Write at least a few sentences."',
    async () => err(await staff('POST', '/api/admin/articles', { title: 'Why mangroves', body: 'Too short.' }), 400, 'Write at least a few sentences.')),
  S('Enter a web address with spaces, "Why Mangroves".', 'Error: "Use lowercase words joined by dashes."',
    async () => { const r = await staff('POST', '/api/admin/articles', { title: 'Why mangroves', slug: 'why mangroves!', body: 'Mangroves protect the coast from storms and waves.' }); return err(r, 400, 'Use lowercase words joined by dashes.') }),
  S('Publish an article titled "Why mangroves matter" with no address given.', 'The article is published at the address why-mangroves-matter.',
    async () => { const r = await staff('POST', '/api/admin/articles', { title: 'Why mangroves matter', kind: 'awareness', body: 'Mangroves protect the coast from storms and waves, and they store carbon.', published: true }); artId = r.body?.article?.id; const pub = await client()('GET', `/api/articles/${r.body?.article?.slug}`); return [`${r.status}: /journal/${r.body?.article?.slug}; public ${pub.status}`, r.status === 201 && r.body.article.slug === 'why-mangroves-matter' && pub.status === 200] }),
  S('Publish a second article with the same title.', 'It gets the address why-mangroves-matter-2.',
    async () => { const r = await staff('POST', '/api/admin/articles', { title: 'Why mangroves matter', body: 'A second piece about why mangroves matter for Karachi.' }); tc18.second = r.body?.article?.id; return [`${r.status}: ${r.body?.article?.slug}`, r.body?.article?.slug === 'why-mangroves-matter-2'] }),
  S('Untick Published on the first article and save.', 'It disappears from the public Journal: "There is no article at that address. ..."',
    async () => { await staff('PUT', `/api/admin/articles/${artId}`, { title: 'Why mangroves matter', slug: 'why-mangroves-matter', kind: 'awareness', body: 'Mangroves protect the coast from storms and waves, and they store carbon.', published: false }); const pub = await client()('GET', '/api/articles/why-mangroves-matter'); return [`public ${pub.status}: "${msg(pub)}"`, pub.status === 404] }),
  S('Try to create an article signed in as a company user.', 'Refused with 403.',
    async () => err(await pc('POST', '/api/admin/articles', { title: 'Company post', body: 'This should never be allowed for companies.' }), 403)),
  S('Delete both test articles.', 'Both are deleted (204).',
    async () => { const a = await staff('DELETE', `/api/admin/articles/${artId}`); const b = await staff('DELETE', `/api/admin/articles/${tc18.second}`); return [`${a.status}, ${b.status}`, a.status === 204 && b.status === 204] }),
])
const tc18 = {}

/* ------------------------------------------------------------------ TC-19 Public journal */
tc('TC-19', 'Read the Journal (Public)', 'Verifies that any visitor can read published drives and articles without signing in, and never sees drafts.',
  ['Seeded journal content exists.', 'The user is not signed in.'],
  'A visitor opens the Journal and reads a drive and an article.', [
  S('Open the Journal.', 'Published drives and articles are listed.',
    async () => { const a = client(); const d = await a('GET', '/api/drives'); const r = await a('GET', '/api/articles'); tc19.d = d.body.drives[0]; tc19.a = r.body.articles[0]; return [`${d.status}/${r.status}: ${d.body.drives.length} drives, ${r.body.articles.length} articles`, d.body.drives.length > 0 && r.body.articles.length > 0 && d.body.drives.every((x) => x.published)] }),
  S('Filter by awareness pieces.', 'Only awareness items are listed.',
    async () => { const r = await client()('GET', '/api/articles?kind=awareness'); return [`${r.status}: ${r.body.articles.length} items, all awareness = ${r.body.articles.every((x) => x.kind === 'awareness')}`, r.body.articles.every((x) => x.kind === 'awareness')] }),
  S('Open a drive record.', 'The drive, its photos and numbers are shown.',
    async () => { const r = await client()('GET', `/api/drives/${tc19.d.id}`); return [`${r.status}: "${r.body?.drive?.title}", ${r.body?.drive?.photos?.length} photos`, r.status === 200] }),
  S('Open an article.', 'The full article with reading time is shown.',
    async () => { const r = await client()('GET', `/api/articles/${tc19.a.slug}`); return [`${r.status}: "${r.body?.article?.title}", ${r.body?.article?.minutes} min read`, r.status === 200 && !!r.body.article.body] }),
  S('Open an article address that does not exist.', 'Error 404: "There is no article at that address. ..."',
    async () => err(await client()('GET', '/api/articles/no-such-article'), 404, 'There is no article at that address')),
])
const tc19 = {}

/* ------------------------------------------------------------------ TC-20 Security */
tc('TC-20', 'Role Based Access and Request Safety', 'Verifies that each role reaches only its own functions and that requests from other websites are blocked.',
  ['Demo accounts for every role exist.'],
  'Non staff users cannot use staff functions; cross site requests are refused.', [
  S('Open the admin overview without signing in.', 'Refused with 401.',
    async () => err(await client()('GET', '/api/admin/overview'), 401)),
  S('Open the admin overview as an adopter (sponsor@timar.com).', 'Refused 403: "Only admins and field coordinators can do this. You are signed in as a visitor."',
    async () => err(await (await login('sponsor@timar.com'))('GET', '/api/admin/overview'), 403, 'You are signed in as a visitor')),
  S('Open the admin overview as a company.', 'Refused with 403.',
    async () => err(await (await login('company@timar.com'))('GET', '/api/admin/overview'), 403)),
  S('Send a sign in request from another website (Origin: https://evil.example).', 'Refused 403: "Request blocked."',
    async () => { const r = await realFetch(base + '/api/auth/login/password', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: JSON.stringify({ email: 'sponsor@timar.com', password: DEMO_PASSWORD }) }); const b = await r.json(); return [`${r.status}: "${b.error.message}"`, r.status === 403] }),
  S('Check that passwords and codes are never stored in plain text.', 'Passwords are bcrypt hashes and codes are HMAC hashes.',
    async () => { const u = (await q(`SELECT password_hash FROM users WHERE email = 'sponsor@timar.com'`))[0]; const c = await q('SELECT code_hash FROM otp_codes LIMIT 1'); return [`password stored as ${u.password_hash.slice(0, 7)}...; code stored as ${c[0]?.code_hash.length}-char hex`, u.password_hash.startsWith('$2') && c[0]?.code_hash.length === 64] }),
  S('Call an API address that does not exist.', 'A clear 404 message, no server error.',
    async () => err(await client()('GET', '/api/nothing-here'), 404, 'The server has no GET /api/nothing-here')),
])

/* ------------------------------------------------------------------ Trips, surveys, notifications, hours, privacy */
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const tripIn = { title: 'Test drive, Buddo Island', kind: 'drive', date: inDays(10), leavesAt: '07:30', from: 'Rehri Goth jetty', seats: 5, price: 2000, hours: 5, summary: 'Small test boat.' }
const T = {}
const fieldErr = (r, field, part) => [`${r.status}: ${field} "${r.body?.error?.fields?.[field] ?? msg(r)}"`, r.status === 400 && String(r.body?.error?.fields?.[field] ?? '').includes(part)]
const idOf = async (email) => (await q('SELECT id FROM users WHERE email = $1', [email]))[0].id
const unread = async (api) => (await api('GET', '/api/me/notifications')).body
const latest = async (api) => (await unread(api)).notifications[0]?.title ?? ''

/* TC-21 Manage trips */
tc('TC-21', 'Add and Edit a Trip (Staff)', 'Verifies that staff can add a plantation drive, Mangrove Safari or visit with seats, price and length, that wrong values are refused, and that an empty trip can be deleted.',
  ['Signed in as admin@timar.com (or a field coordinator).'],
  'Staff add a trip with 5 seats and it appears in the public trip list.', [
  S('Try to add a trip signed in as an adopter (sponsor@timar.com).', 'Refused with 403.',
    async () => { T.sponsor = await login('sponsor@timar.com'); return err(await T.sponsor('POST', '/api/admin/trips', tripIn), 403) }),
  S('Enter the departure time as "7am".', 'Error on the time field: "Enter when the boat leaves, like 07:00."',
    async () => fieldErr(await staff('POST', '/api/admin/trips', { ...tripIn, leavesAt: '7am' }), 'leavesAt', 'Enter when the boat leaves, like 07:00.')),
  S('Enter 0 seats.', 'Error on the seats field: "A trip needs at least one seat."',
    async () => fieldErr(await staff('POST', '/api/admin/trips', { ...tripIn, seats: 0 }), 'seats', 'A trip needs at least one seat.')),
  S('Enter a trip length of 30 hours.', 'Error on the hours field: "A trip takes at most 24 hours."',
    async () => fieldErr(await staff('POST', '/api/admin/trips', { ...tripIn, hours: 30 }), 'hours', 'A trip takes at most 24 hours.')),
  S('Add "Test drive, Buddo Island" in 10 days, 5 seats, Rs. 2,000 a seat, 5 hours.', 'The trip is created, open, with 5 seats left.',
    async () => { const r = await staff('POST', '/api/admin/trips', tripIn); T.trip = r.body?.trip; return [`${r.status}: "${T.trip?.title}" on ${T.trip?.date}, status ${T.trip?.status}, ${T.trip?.left} seats left`, r.status === 201 && T.trip.left === 5 && T.trip.status === 'open'] }),
  S('Open Trips without signing in.', 'The new trip is listed with 5 seats left and its price.',
    async () => { const r = await client()('GET', '/api/trips'); const t = r.body.trips.find((x) => x.id === T.trip.id); return [`${r.status}: ${r.body.trips.length} upcoming trips; test trip ${t?.left} seats left, Rs. ${t?.price}`, !!t && t.left === 5] }),
  S('Add a second trip with no bookings and delete it.', 'The empty trip is deleted (204).',
    async () => { const e = (await staff('POST', '/api/admin/trips', { ...tripIn, title: 'Empty test trip' })).body.trip; const r = await staff('DELETE', `/api/admin/trips/${e.id}`); return [`${r.status}: deleted`, r.status === 204] }),
])

/* TC-22 Book seats */
tc('TC-22', 'Book Seats on a Trip', 'Verifies that adopters and companies can book seats up to the seat limit, that volunteers join free as crew with one seat, that staff do not book, and that a booking can be cancelled before the trip day.',
  ['The trip from TC-21 has 5 free seats.', 'Demo accounts for each role exist.'],
  'A visitor books 3 seats, a volunteer joins as crew, a company books the last seat and later cancels it.', [
  S('Book 0 seats.', 'Error: "Book at least one seat."',
    async () => err(await T.sponsor('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 0 }), 400, 'Book at least one seat.')),
  S('Book 3 seats as sponsor@timar.com.', 'A TRB-xxxx booking for Rs. 6,000 is created, waiting for payment.',
    async () => { const r = await T.sponsor('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 3 }); T.mine = r.body?.booking; return [`${r.status}: ${T.mine?.reference}, Rs. ${T.mine?.amount}, ${T.mine?.status}`, r.status === 201 && T.mine.amount === 6000 && T.mine.status === 'pending' && /^TRB-\d{4}$/.test(T.mine.reference)] }),
  S('Book the same trip again.', 'Error 409: "You already have TRB-xxxx on this trip. ..."',
    async () => err(await T.sponsor('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 1 }), 409, 'You already have TRB-')),
  S('As company@timar.com book 3 seats when 2 are left.', 'Error 409: "Only 2 seats left on ... Book 2 or fewer."',
    async () => { T.company = await login('company@timar.com'); return err(await T.company('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 3 }), 409, 'Only 2 seats left') }),
  S('As volunteer@timar.com book 2 seats.', 'Error: "Volunteers join as crew, one seat each. ..."',
    async () => { T.vol = await login('volunteer@timar.com'); return err(await T.vol('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 2 }), 400, 'Volunteers join as crew') }),
  S('As the volunteer book 1 seat.', 'The volunteer is confirmed straight away, free (Rs. 0, paid by "free").',
    async () => { const r = await T.vol('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 1 }); T.crew = r.body?.booking; return [`${r.status}: ${T.crew?.status}, Rs. ${T.crew?.amount}, paid by ${T.crew?.paidBy}`, r.status === 201 && T.crew.status === 'paid' && T.crew.paidBy === 'free'] }),
  S('As the company book the last seat; then another visitor tries to book.', 'The company gets the seat; the next person is told the trip is full (409).',
    async () => { const c = await T.company('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 1 }); T.taken = c.body?.booking; const o = await (await login('volunteer.two@example.com', 'Mangrove2026'))('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 1 }); return [`company ${c.status}; next person ${o.status}: "${msg(o)}"`, c.status === 201 && o.status === 409 && msg(o).includes('is full')] }),
  S('As admin@timar.com book a seat.', 'Refused 403: "Staff go on trips as organisers, so they do not book seats."',
    async () => err(await staff('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 1 }), 403, 'Staff go on trips as organisers')),
  S('The company cancels its booking.', 'The booking is cancelled and the seat is free again (1 left).',
    async () => { const r = await T.company('DELETE', `/api/me/bookings/${T.taken.id}`); const left = (await client()('GET', '/api/trips')).body.trips.find((t) => t.id === T.trip.id).left; return [`${r.status}: cancelled; ${left} seat left`, r.status === 200 && left === 1] }),
  S('Cancel the same booking again.', 'Error 409: "TRB-xxxx is already cancelled."',
    async () => err(await T.company('DELETE', `/api/me/bookings/${T.taken.id}`), 409, 'already cancelled')),
  S('As the sponsor cancel the volunteer\'s booking.', 'Refused 404: "You have no booking with that reference. ..."',
    async () => err(await T.sponsor('DELETE', `/api/me/bookings/${T.crew.id}`), 404, 'You have no booking with that reference')),
])

/* TC-23 Pay for a booking */
tc('TC-23', 'Pay for a Trip Booking', 'Verifies paying for seats by bank or JazzCash transfer with proof that staff confirm, and by card through Stripe Checkout in test mode.',
  ['The sponsor has the unpaid booking from TC-22.', 'A Stripe test key is configured (a Stripe stand-in answering like the Stripe API was used).'],
  'The sponsor sends transfer proof and staff confirm it; a second booking is paid by card.', [
  S('Send the proof without a receipt screenshot.', 'Error: "Attach a screenshot of the payment receipt from your bank or JazzCash app."',
    async () => err(await T.sponsor('PUT', `/api/me/bookings/${T.mine.id}/proof`, { transactionId: 'JC55550001' }), 400, 'Attach a screenshot')),
  S('Send transaction ID "jc55550001" with a real screenshot.', 'Proof saved (ID in capitals); staff get a "Booking proof for TRB-xxxx" notification.',
    async () => { const r = await T.sponsor('PUT', `/api/me/bookings/${T.mine.id}/proof`, { transactionId: 'jc55550001', receipt: PNG }); const n = await latest(staff); return [`${r.status}: ID ${r.body?.booking?.proof?.transactionId}, receipt ${r.body?.booking?.proof?.hasReceipt}; staff notification "${n}"`, r.status === 200 && r.body.booking.proof.transactionId === 'JC55550001' && n.startsWith('Booking proof for TRB-')] }),
  S('Open the receipt as the sponsor, as another user and as staff.', 'The sponsor and staff get the image; another user gets 404.',
    async () => { const own = await T.sponsor('GET', `/api/me/bookings/${T.mine.id}/receipt`); const other = await T.company('GET', `/api/me/bookings/${T.mine.id}/receipt`); const st = await staff('GET', `/api/admin/bookings/${T.mine.id}/receipt`); return [`owner ${own.status} (${own.headers.get('content-type')}), other ${other.status}, staff ${st.status}`, own.status === 200 && other.status === 404 && st.status === 200] }),
  S('Staff click "Mark paid".', 'The booking becomes paid by transfer; the sponsor gets "Seats confirmed: TRB-xxxx".',
    async () => { const r = await staff('POST', `/api/admin/bookings/${T.mine.id}/paid`); const b = (await T.sponsor('GET', '/api/me/bookings')).body.bookings.find((x) => x.id === T.mine.id); const n = await latest(T.sponsor); return [`${r.status}: ${b.status} by ${b.paidBy}; sponsor notification "${n}"`, r.status === 204 && b.status === 'paid' && b.paidBy === 'transfer' && n.startsWith('Seats confirmed')] }),
  S('Click "Mark paid" again.', 'Error 409: "TRB-xxxx is already paid, so there is nothing to confirm."',
    async () => err(await staff('POST', `/api/admin/bookings/${T.mine.id}/paid`), 409, 'already paid')),
  S('Book 2 seats on a second trip and click Pay by card.', 'A Stripe Checkout page is returned for Rs. 4,000.',
    async () => { T.trip2 = (await staff('POST', '/api/admin/trips', { ...tripIn, title: 'Mangrove Safari test', kind: 'safari', date: inDays(12) })).body.trip; T.card = (await T.sponsor('POST', '/api/me/bookings', { tripId: T.trip2.id, seats: 2 })).body.booking; const c = await T.sponsor('POST', `/api/me/bookings/${T.card.id}/checkout`); T.session = [...checkouts.values()].at(-1); return [`${c.status}: checkout ${T.session?.id}, ${T.session?.amount_total / 100} ${T.session?.currency}`, c.status === 200 && T.session.amount_total === 400000] }),
  S('Come back from Stripe before paying.', 'Error 402: "Stripe has not received this card payment yet, ..."',
    async () => err(await T.sponsor('POST', `/api/me/bookings/${T.card.id}/checkout/confirm`, { session: T.session.id }), 402, 'Stripe has not received')),
  S('Use this checkout to confirm the other booking.', 'Error: "That Stripe checkout belongs to a different booking."',
    async () => { const b3 = (await T.sponsor('POST', '/api/me/bookings', { tripId: (await staff('POST', '/api/admin/trips', { ...tripIn, title: 'Third test trip', date: inDays(14) })).body.trip.id, seats: 1 })).body.booking; return err(await T.sponsor('POST', `/api/me/bookings/${b3.id}/checkout/confirm`, { session: T.session.id }), 400, 'belongs to a different booking') }),
  S('Pay with the Stripe test card and come back.', 'The booking is paid by card.',
    async () => { T.session.payment_status = 'paid'; T.session.payment_intent = 'pi_test_trip'; const r = await T.sponsor('POST', `/api/me/bookings/${T.card.id}/checkout/confirm`, { session: T.session.id }); return [`${r.status}: ${r.body?.booking?.status} by ${r.body?.booking?.paidBy}`, r.status === 200 && r.body.booking.status === 'paid' && r.body.booking.paidBy === 'card'] }),
])

/* TC-24 Trip day */
tc('TC-24', 'Run a Trip: Seats, Attendance and Cancelling (Staff)', 'Verifies that staff cannot shrink a trip below its booked seats, that bookings close and attendance opens on the trip day, and that cancelling a trip tells everyone who booked.',
  ['Trips and bookings from TC-21 to TC-23.', 'Signed in as admin@timar.com.'],
  'Staff see the booking list, tick attendance on the day and cancel the second trip.', [
  S('Change the seats of the test trip to 3 while 4 are booked.', 'Error: "4 seats are already booked, so the trip needs at least that many seats."',
    async () => err(await staff('PUT', `/api/admin/trips/${T.trip.id}`, { ...tripIn, seats: 3 }), 400, '4 seats are already booked')),
  S('Open the booking list for the trip.', 'All 3 bookings are listed with name, phone, seats, status and how they paid.',
    async () => { const r = await staff('GET', `/api/admin/trips/${T.trip.id}/bookings`); const l = r.body.bookings; return [`${r.status}: ${l.map((b) => `${b.reference} ${b.status}${b.paidBy ? ' (' + b.paidBy + ')' : ''}`).join(', ')}; sponsor phone ${l.find((b) => b.id === T.mine.id)?.user?.phone}`, l.length === 3 && !!l.find((b) => b.id === T.mine.id).user.phone] }),
  S('Tick attendance before the trip day.', 'Error 409: "The trip is on ... Attendance can be marked on the day or after."',
    async () => err(await staff('PUT', `/api/admin/bookings/${T.crew.id}/attended`, { attended: true }), 409, 'Attendance can be marked on the day or after')),
  S('Move the trip to today; then a company tries to book.', 'Saved; the booking is refused: "Booking for ... has closed ..."',
    async () => { const u = await staff('PUT', `/api/admin/trips/${T.trip.id}`, { ...tripIn, date: inDays(0) }); return err(await T.company('POST', '/api/me/bookings', { tripId: T.trip.id, seats: 1 }), 409, 'has closed') }),
  S('On the trip day the sponsor tries to cancel.', 'Error 409: "TRB-xxxx can no longer be cancelled here: the trip is today ..."',
    async () => err(await T.sponsor('DELETE', `/api/me/bookings/${T.mine.id}`), 409, 'can no longer be cancelled')),
  S('Tick the volunteer as attended.', 'Saved (204); the booking list shows attended.',
    async () => { const r = await staff('PUT', `/api/admin/bookings/${T.crew.id}/attended`, { attended: true }); const b = (await staff('GET', `/api/admin/trips/${T.trip.id}/bookings`)).body.bookings.find((x) => x.id === T.crew.id); return [`${r.status}: attended = ${b.attended}`, r.status === 204 && b.attended === true] }),
  S('Tick the cancelled company booking as attended.', 'Error 409: "... Only confirmed bookings can be marked as attended."',
    async () => err(await staff('PUT', `/api/admin/bookings/${T.taken.id}/attended`, { attended: true }), 409, 'Only confirmed bookings')),
  S('Delete the trip that has bookings.', 'Error 409: "This trip has bookings, so it cannot be deleted. Set it to cancelled instead; ..."',
    async () => err(await staff('DELETE', `/api/admin/trips/${T.trip.id}`), 409, 'cannot be deleted')),
  S('Set the second trip (Mangrove Safari test) to cancelled.', 'The trip leaves the public list and the sponsor gets "Mangrove Safari test is cancelled".',
    async () => { const r = await staff('PUT', `/api/admin/trips/${T.trip2.id}`, { ...tripIn, title: 'Mangrove Safari test', kind: 'safari', date: inDays(12), status: 'cancelled' }); const listed = (await client()('GET', '/api/trips')).body.trips.some((t) => t.id === T.trip2.id); const n = await latest(T.sponsor); return [`${r.status}: status ${r.body?.trip?.status}; still listed = ${listed}; sponsor notification "${n}"`, r.body?.trip?.status === 'cancelled' && !listed && n === 'Mangrove Safari test is cancelled'] }),
])

/* TC-25 Photo survey */
tc('TC-25', 'Photo Survey (Volunteer and Coordinator)', 'Verifies that a coordinator can give a plot survey to a volunteer, the volunteer uploads one photo per stake and submits, and the coordinator returns or verifies it so the adopter sees the photos.',
  ['Signed in as admin@timar.com and as volunteer@timar.com.', 'Plot KD-014 is adopted by sponsor@timar.com.'],
  'The volunteer submits 4 stake photos, the coordinator returns it once, the volunteer fixes it and the coordinator verifies it.', [
  S('Give a survey of KD-014 to sponsor@timar.com, who is not a volunteer.', 'Error: "Surveys go to approved volunteers only. ..."',
    async () => { T.kd014 = (await q(`SELECT id FROM plots WHERE code = 'KD-014'`))[0].id; T.volId = await idOf('volunteer@timar.com'); return err(await staff('POST', '/api/admin/surveys', { plotId: T.kd014, volunteerId: await idOf('sponsor@timar.com'), title: 'Month 8 photo survey', dueOn: inDays(7) }), 400, 'Surveys go to approved volunteers only') }),
  S('Pick yesterday as the due date.', 'Error: "The due date has already passed. Pick today or a later day."',
    async () => err(await staff('POST', '/api/admin/surveys', { plotId: T.kd014, volunteerId: T.volId, title: 'Month 8 photo survey', dueOn: inDays(-1) }), 400, 'The due date has already passed')),
  S('Give "Month 8 photo survey" of KD-014 to volunteer@timar.com, due in 7 days.', 'The survey is assigned; the volunteer gets "New photo survey: KD-014".',
    async () => { const r = await staff('POST', '/api/admin/surveys', { plotId: T.kd014, volunteerId: T.volId, title: 'Month 8 photo survey', dueOn: inDays(7), instructions: 'Low tide is at 9.' }); T.sv = r.body?.survey; const n = await latest(T.vol); return [`${r.status}: status ${T.sv?.status}; volunteer notification "${n}"`, r.status === 201 && T.sv.status === 'assigned' && n === 'New photo survey: KD-014'] }),
  S('As the volunteer open Surveys.', 'The new survey is listed as assigned with the plot and due date.',
    async () => { const r = await T.vol('GET', '/api/me/surveys'); const s = r.body.surveys.find((x) => x.id === T.sv.id); return [`${r.status}: ${s?.title}, ${s?.plot?.code}, due ${s?.dueOn}, ${s?.status}; ${r.body.stats.toDo} to do`, s?.status === 'assigned'] }),
  S('Upload a photo for stake 5.', 'Error: "Stakes are numbered 1 to 4."',
    async () => err(await T.vol('PUT', `/api/me/surveys/${T.sv.id}/stakes/5`, { data: PNG }), 400, 'Stakes are numbered 1 to 4.')),
  S('Upload a photo for stake 1 with a note over 200 characters.', 'Error: "Keep the note on this stake under 200 characters."',
    async () => err(await T.vol('PUT', `/api/me/surveys/${T.sv.id}/stakes/1`, { data: PNG, note: 'x'.repeat(201) }), 400, 'under 200 characters')),
  S('Upload photos for stakes 1 and 2 and click Submit.', 'Error: "Add a photo from stake 3 and 4 first. Every stake needs one, ..."',
    async () => { for (const n of [1, 2]) await T.vol('PUT', `/api/me/surveys/${T.sv.id}/stakes/${n}`, { data: PNG, note: `Stake ${n}` }); return err(await T.vol('POST', `/api/me/surveys/${T.sv.id}/submit`, {}), 400, 'Add a photo from stake 3 and 4 first') }),
  S('Upload stakes 3 and 4 and submit.', 'The survey is submitted; staff get "Survey of KD-014 to check".',
    async () => { for (const n of [3, 4]) await T.vol('PUT', `/api/me/surveys/${T.sv.id}/stakes/${n}`, { data: PNG }); const r = await T.vol('POST', `/api/me/surveys/${T.sv.id}/submit`, { notes: 'Seedlings look healthy.' }); const n = await latest(staff); return [`${r.status}: ${r.body?.survey?.status}, ${r.body?.survey?.photos?.length} photos; staff notification "${n}"`, r.status === 200 && r.body.survey.status === 'submitted' && n === 'Survey of KD-014 to check'] }),
  S('Replace a photo after submitting.', 'Error 409: "You already sent ... A coordinator is checking it."',
    async () => err(await T.vol('PUT', `/api/me/surveys/${T.sv.id}/stakes/2`, { data: PNG }), 409, 'You already sent')),
  S('The coordinator sends it back with the reason "bad".', 'Error: "Say what needs fixing, so the volunteer knows what to redo."',
    async () => err(await staff('POST', `/api/admin/surveys/${T.sv.id}/return`, { reason: 'bad' }), 400, 'Say what needs fixing')),
  S('Send it back with "Stake 2 photo is blurred".', 'Status returned; the volunteer sees the reason and gets a notification.',
    async () => { const r = await staff('POST', `/api/admin/surveys/${T.sv.id}/return`, { reason: 'Stake 2 photo is blurred' }); const s = (await T.vol('GET', '/api/me/surveys')).body.surveys.find((x) => x.id === T.sv.id); const n = await latest(T.vol); return [`${r.status}: ${s.status}, note "${s.reviewNote}"; notification "${n}"`, r.status === 204 && s.status === 'returned' && n.startsWith('Please redo part')] }),
  S('The volunteer replaces stake 2 and submits again; the coordinator verifies it.', 'Status verified; 1 adopter is told and gets "New photos of KD-014".',
    async () => { await T.vol('PUT', `/api/me/surveys/${T.sv.id}/stakes/2`, { data: PNG, note: 'Sharper' }); await T.vol('POST', `/api/me/surveys/${T.sv.id}/submit`, {}); const r = await staff('POST', `/api/admin/surveys/${T.sv.id}/verify`); const n = await latest(T.sponsor); return [`${r.status}: ${r.body?.survey?.status}, adopters told ${r.body?.told}; sponsor notification "${n}"`, r.status === 200 && r.body.survey.status === 'verified' && r.body.told === 1 && n === 'New photos of KD-014'] }),
  S('The adopter opens "My mangroves".', 'KD-014 now shows 4 verified surveys on its photo timeline.',
    async () => { const kd = (await T.sponsor('GET', '/api/me/plots')).body.plots.find((p) => p.code === 'KD-014'); return [`KD-014 timeline: ${kd.surveys.length} surveys`, kd.surveys.length === 4] }),
  S('Verify the same survey again.', 'Error 409: "... is verified, not waiting to be checked."',
    async () => err(await staff('POST', `/api/admin/surveys/${T.sv.id}/verify`), 409, 'not waiting to be checked')),
  S('Remove the verified survey; then remove a new survey that has no photos.', 'The verified one is refused (409, photos are part of the plot record); the empty one is removed (204).',
    async () => { const a = await staff('DELETE', `/api/admin/surveys/${T.sv.id}`); const e = (await staff('POST', '/api/admin/surveys', { plotId: T.kd014, volunteerId: T.volId, title: 'Given by mistake', dueOn: inDays(3) })).body.survey; const b = await staff('DELETE', `/api/admin/surveys/${e.id}`); return [`verified ${a.status}: "${msg(a)}"; empty ${b.status}`, a.status === 409 && b.status === 204] }),
])

/* TC-26 Survey request */
tc('TC-26', 'Ask for a Photo Survey (Adopter)', 'Verifies that an adopter can ask for a photo survey of their own plot, and that staff can decline it with a reason or accept it by giving it to a volunteer.',
  ['Signed in as sponsor@timar.com, who adopted KD-014 and KD-021.', 'Signed in as admin@timar.com.'],
  'The adopter asks for a survey of KD-021; staff decline it once, then accept the next request.', [
  S('Ask for a survey of KR-009, which belongs to someone else.', 'Error 404: "You can ask for a survey of your own plots only."',
    async () => err(await T.sponsor('POST', '/api/me/plots/KR-009/survey-request', { note: 'How are the trees doing?' }), 404, 'your own plots only')),
  S('Ask for KD-021 with the note "pls".', 'Error: "Say what you would like to see, ..."',
    async () => err(await T.sponsor('POST', '/api/me/plots/KD-021/survey-request', { note: 'pls' }), 400, 'Say what you would like to see')),
  S('Ask for KD-021: "How are the seedlings near stake 3 after the storm?"', 'The request is filed as "requested"; staff get "Survey request for KD-021".',
    async () => { const r = await T.sponsor('POST', '/api/me/plots/KD-021/survey-request', { note: 'How are the seedlings near stake 3 after the storm?' }); T.req = r.body?.survey; const n = await latest(staff); return [`${r.status}: ${T.req?.status}; staff notification "${n}"`, r.status === 201 && T.req.status === 'requested' && n === 'Survey request for KD-021'] }),
  S('Ask again for KD-021.', 'Error 409: "You already asked for a survey of KD-021. ..."',
    async () => err(await T.sponsor('POST', '/api/me/plots/KD-021/survey-request', { note: 'Another look please.' }), 409, 'You already asked')),
  S('Staff decline with the reason "no".', 'Error: "Tell the adopter why, ..."',
    async () => err(await staff('POST', `/api/admin/surveys/${T.req.id}/decline`, { reason: 'no' }), 400, 'Tell the adopter why')),
  S('Staff decline: "The next visit to Kaderu is already on 20 December".', 'Declined; "My mangroves" shows the reply and the adopter is notified.',
    async () => { const r = await staff('POST', `/api/admin/surveys/${T.req.id}/decline`, { reason: 'The next visit to Kaderu is already on 20 December' }); const p = (await T.sponsor('GET', '/api/me/plots')).body.plots.find((x) => x.code === 'KD-021'); const n = await latest(T.sponsor); return [`${r.status}: request ${p.request?.status}, reply "${p.request?.reply}"; notification "${n}"`, r.status === 204 && p.request.status === 'declined' && n === 'About your survey request for KD-021'] }),
  S('Staff try to accept the declined request.', 'Error 409: "This request is already answered (declined)."',
    async () => err(await staff('POST', `/api/admin/surveys/${T.req.id}/accept`, { volunteerId: T.volId, title: 'Photo survey you asked for', dueOn: inDays(5) }), 409, 'already answered')),
  S('The adopter asks again; staff accept it for volunteer@timar.com, due in 5 days.', 'The request becomes an assigned survey; "My mangroves" shows it is under way.',
    async () => { const n = (await T.sponsor('POST', '/api/me/plots/KD-021/survey-request', { note: 'Please check stake 3 after the storm.' })).body.survey; const r = await staff('POST', `/api/admin/surveys/${n.id}/accept`, { volunteerId: T.volId, title: 'Photo survey you asked for', dueOn: inDays(5), reply: 'A volunteer will go this week.' }); const p = (await T.sponsor('GET', '/api/me/plots')).body.plots.find((x) => x.code === 'KD-021'); return [`${r.status}: ${r.body?.survey?.status}, volunteer ${r.body?.survey?.volunteer?.name}; adopter sees ${p.request?.status}`, r.status === 200 && r.body.survey.status === 'assigned' && p.request.status === 'assigned'] }),
])

/* TC-27 Notifications */
tc('TC-27', 'Notifications Bell', 'Verifies that each user sees only their own notifications with an unread count, and can mark one or all as read.',
  ['The sponsor has notifications from TC-23 to TC-26.'],
  'The sponsor opens the bell, reads one notification and marks the rest read.', [
  S('Open the notifications without signing in.', 'Refused with 401.',
    async () => err(await client()('GET', '/api/me/notifications'), 401)),
  S('Open the bell as sponsor@timar.com.', 'The newest notifications are listed first, with an unread count.',
    async () => { const b = await unread(T.sponsor); T.n = b; return [`200: ${b.notifications.length} notifications, ${b.unread} unread; newest "${b.notifications[0]?.title}"`, b.unread > 0 && b.notifications.length >= b.unread] }),
  S('Open one notification.', 'It is marked read and the unread count drops by 1.',
    async () => { const r = await T.sponsor('POST', '/api/me/notifications/read', { ids: [T.n.notifications[0].id] }); const b = await unread(T.sponsor); return [`${r.status}: unread ${T.n.unread} -> ${b.unread}`, r.status === 204 && b.unread === T.n.unread - 1] }),
  S('Send the id of another user\'s notification as read.', 'Nothing changes for the other user.',
    async () => { const before = (await unread(staff)).unread; const theirs = (await unread(staff)).notifications.find((x) => !x.read); await T.sponsor('POST', '/api/me/notifications/read', { ids: [theirs.id] }); const after = (await unread(staff)).unread; return [`staff unread ${before} -> ${after}`, before === after && before > 0] }),
  S('Click "Mark all read".', 'The unread count becomes 0.',
    async () => { const r = await T.sponsor('POST', '/api/me/notifications/read', {}); const b = await unread(T.sponsor); return [`${r.status}: unread ${b.unread}`, r.status === 204 && b.unread === 0] }),
])

/* TC-28 Hours */
tc('TC-28', 'Volunteer Hours and Records', 'Verifies that volunteer hours are counted from attended trips (the trip length) and checked surveys (2 hours each), never typed in, and that staff see every volunteer\'s record.',
  ['volunteer@timar.com has 4 verified surveys (3 demo, 1 from TC-25) and attended the 5 hour test trip (TC-24).'],
  'The volunteer opens the Hours page and staff open the Volunteers list.', [
  S('As the volunteer open Hours.', '13 hours: 8 from 4 surveys (2 h each) and 5 from 1 attended trip.',
    async () => { const r = await T.vol('GET', '/api/me/hours'); const x = r.body.record; return [`${r.status}: ${x.hours} h = ${x.surveyHours} h from ${x.surveys} surveys + ${x.tripHours} h from ${x.trips} trip(s)`, x.hours === 13 && x.surveyHours === 8 && x.tripHours === 5] }),
  S('Open the volunteer dashboard numbers.', 'Shows 4 verified surveys and 1 trip joined.',
    async () => { const st = (await T.vol('GET', '/api/me/surveys')).body.stats; return [`verified ${st.verified}, trips joined ${st.tripsJoined}, to do ${st.toDo}`, st.verified === 4 && st.tripsJoined === 1] }),
  S('Staff open Volunteers.', 'Every approved volunteer is listed with hours; the demo volunteer has 13, the new one from TC-14 has 0.',
    async () => { const r = await staff('GET', '/api/admin/volunteers'); const v = r.body.volunteers; const d = v.find((x) => x.email === 'volunteer@timar.com'); const n = v.find((x) => x.email === 'volunteer.one@example.com'); return [`${r.status}: ${v.length} volunteers; demo ${d?.hours} h, new ${n?.hours} h`, d?.hours === 13 && n?.hours === 0] }),
  S('Staff open the record of a person who is not a volunteer.', 'Error 404: "That person is not a volunteer. Reload the list."',
    async () => err(await staff('GET', `/api/admin/volunteers/${await idOf('sponsor@timar.com')}`), 404, 'not a volunteer')),
  S('Open the volunteer list as a volunteer.', 'Refused with 403.',
    async () => err(await T.vol('GET', '/api/admin/volunteers'), 403)),
])

/* TC-29 Plot privacy */
tc('TC-29', 'Plot Map Privacy', 'Verifies that the public plot map shows which plots are adopted but names only companies, so private adopters stay private; staff see every adopter.',
  ['KD-014 is adopted by a private person (sponsor@timar.com); BU-003 by Indus Textiles Ltd (company@timar.com).'],
  'A visitor opens the plot map; staff open the same list.', [
  S('Open the plot map without signing in and look at KD-014.', 'KD-014 shows as adopted with no adopter name.',
    async () => { const p = (await client()('GET', '/api/plots')).body.plots.find((x) => x.code === 'KD-014'); return [`adopted = ${p.adopted}, adopter = ${JSON.stringify(p.adopter)}`, p.adopted === true && p.adopter === null] }),
  S('Look at BU-003.', 'BU-003 shows the company name.',
    async () => { const p = (await client()('GET', '/api/plots')).body.plots.find((x) => x.code === 'BU-003'); return [`adopted = ${p.adopted}, adopter = ${JSON.stringify(p.adopter)}`, p.adopted === true && !!p.adopter] }),
  S('Open the plot map signed in as another adopter (company@timar.com).', 'KD-014 still shows no name.',
    async () => { const p = (await T.company('GET', '/api/plots')).body.plots.find((x) => x.code === 'KD-014'); return [`adopter = ${JSON.stringify(p.adopter)}`, p.adopter === null] }),
  S('Open the plot list as staff.', 'KD-014 shows the adopter\'s name.',
    async () => { const p = (await staff('GET', '/api/plots')).body.plots.find((x) => x.code === 'KD-014'); return [`adopter = ${JSON.stringify(p.adopter)}`, !!p.adopter] }),
])

/* ------------------------------------------------------------------ run */
const out = []
for (const c of cases) {
  const steps = []
  for (const [i, s] of c.steps.entries()) {
        let actual, pass
    try { [actual, pass] = await s.run() } catch (e) { actual = `Error in test: ${e.message}`; pass = false }
    steps.push({ no: i + 1, details: s.details, expected: s.expected, actual, result: pass ? 'Pass' : 'Fail' })
    console.log(c.id, i + 1, pass ? 'PASS' : 'FAIL', '|', actual)
  }
  out.push({ ...c, steps })
}
writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify({ executedAt: new Date().toISOString(), cases: out }, null, 2))
server.close(); await closeDb()
const all = out.flatMap((c) => c.steps)
console.log('steps', all.length, 'pass', all.filter((s) => s.result === 'Pass').length, 'fail', all.filter((s) => s.result === 'Fail').length, 'not executed', all.filter((s) => s.result === 'Not executed').length)
process.exit(0)
