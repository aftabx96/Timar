// Timar state chart diagrams. Run: node states.cjs <outdir>
const fs = require('fs')
const path = require('path')
const { build, LEGEND } = require('./lib/diagram.cjs')
const OUT = process.argv[2]
const T = (from, to, label, extra = {}) => ({ from, to, label, ...extra })
const st = (id, label, body, extra = {}) => ({ id, label, body, ...extra })
const ini = (id = 'start') => ({ id, kind: 'initial' })
const fin = (id = 'end') => ({ id, kind: 'final' })
const legend = [LEGEND.built, LEGEND.planned]

const D = []

/* ===================== actor state charts (screens a user moves through) ===================== */

D.push({
  id: 'SC-01', file: 'SC-01-visitor-guest', name: 'SC-01 Visitor (not signed in)',
  title: 'SC-01: Visitor (not signed in)',
  subtitle: 'The public website and the sign in and sign up screens. Routes: /, /about, /journal, /login, /signup.',
  nodes: [
    ini(),
    st('home', 'Home page', ['do / show sites map, impact, how it works']),
    st('about', 'About page'),
    st('journal', 'Journal', ['do / list published drives and articles']),
    st('drive', 'Drive record', ['do / show drive, photos, saplings']),
    st('article', 'Article', ['do / show article and reading time']),
    st('signup', 'Sign up form'),
    st('verify', 'Verify email', ['entry / 6 digit code emailed', 'do / accept code, resend after 30 s']),
    st('login', 'Sign in', ['do / password or email code']),
    st('code', 'Enter sign in code'),
    st('reset', 'Reset password', ['do / code + new password']),
    st('wait', 'Locked for 30 s'),
    st('signedin', 'Signed in', ['go to profile setup or the dashboard (SC-02 to SC-05)']),
  ],
  edges: [
    T('start', 'home', 'open website'),
    T('home', 'about', 'select About'), T('about', 'home', 'select Home'),
    T('home', 'journal', 'select Journal'), T('journal', 'drive', 'open drive'), T('drive', 'journal', 'back'),
    T('journal', 'article', 'open article'), T('article', 'journal', 'back'),
    T('home', 'signup', 'select Sign up'), T('signup', 'signup', 'invalid field or\nemail taken'),
    T('signup', 'verify', 'valid details\n/ create unverified account'),
    T('verify', 'verify', 'wrong code [tries left]'),
    T('verify', 'signedin', 'correct code\n/ start 7 day session'),
    T('home', 'login', 'select Sign in'),
    T('login', 'signedin', 'correct password [verified]'),
    T('login', 'verify', 'correct password\n[unverified] / send code'),
    T('login', 'wait', '5th wrong password'), T('wait', 'login', 'after 30 s'),
    T('login', 'code', 'email me a code'), T('code', 'signedin', 'correct code'),
    T('login', 'reset', 'forgot password'), T('reset', 'signedin', 'correct code,\nvalid password'),
  ],
  legend: [LEGEND.built],
})

D.push({
  id: 'SC-02', file: 'SC-02-public-user-adopter', name: 'SC-02 Public user and adopter',
  title: 'SC-02: Public user and adopter',
  subtitle: 'Everyone starts as a visitor and becomes an adopter once one adoption is paid. Tabs: Overview, Adopt, My mangroves, Trips, Volunteer, For companies.',
  direction: 'DOWN',
  layerSpacing: 46,
  nodes: [
    ini(),
    st('setup', 'Profile setup', ['do / city, interests, about you, photo']),
    { id: 'dash', kind: 'composite', label: 'Dashboard', children: [
      st('overview', 'Overview', ['do / stats, plots map, adoptions, next trip']),
      st('adopt', 'Adopt a mangrove', ['do / quantity in fives x Rs. 300']),
      st('waiting', 'Waiting for payment', ['do / reference TMR-xxxx, bank and JazzCash details']),
      st('proof', 'Send transfer proof', ['do / transaction ID + receipt']),
      st('stripe', 'Stripe checkout', ['do / card details on Stripe']),
      st('confirmed', 'Payment confirmed'),
      st('mine', 'My mangroves', ['do / plots, map, photo timeline, stake compare']),
      st('ask', 'Ask for a photo survey', ['do / say what to look at']),
      st('trips', 'Trips', ['do / book seats, pay, cancel (SC-13)']),
      st('volunteer', 'Volunteer tab', ['do / volunteer request form (SC-03)']),
      st('company', 'For companies tab', ['do / switch to company account (SC-04)']),
      st('bell', 'Notifications', ['do / newest 30, unread count']),
      st('health', 'Plant health and feed', [], { planned: true }),
    ] },
    st('profile', 'Profile page', ['do / edit details, photo, password']),
    fin(),
  ],
  edges: [
    T('start', 'setup', 'sign in [profile not set up]'),
    T('setup', 'setup', 'city missing or\nphoto not an image'),
    T('setup', 'overview', 'save / role = visitor'),
    T('overview', 'adopt', 'select Adopt'),
    T('adopt', 'adopt', 'quantity not in fives\nor over 10,000'),
    T('adopt', 'waiting', 'Adopt [valid]\n/ create adoption'),
    T('waiting', 'proof', 'Paid by transfer'),
    T('proof', 'overview', 'send [valid]\n/ notify staff'),
    T('waiting', 'stripe', 'Pay by card'),
    T('stripe', 'confirmed', 'paid / mark paid (card)'),
    T('stripe', 'waiting', 'cancel or unpaid'),
    T('confirmed', 'overview', 'continue'),
    T('waiting', 'overview', 'cancel adoption'),
    T('overview', 'mine', 'select My mangroves\n[adopted > 0]'),
    T('mine', 'ask', 'Ask for a survey\n[no open request]'),
    T('ask', 'mine', 'send [note >= 5 letters]\n/ notify staff'),
    T('overview', 'trips', 'select Trips'),
    T('overview', 'volunteer', 'select Volunteer'),
    T('overview', 'company', 'select For companies'),
    T('overview', 'health', 'view panels', { planned: true }),
    T('dash', 'bell', 'open bell'), T('bell', 'dash', 'open a notification\n/ mark read, go to its tab'),
    T('dash', 'profile', 'open profile'), T('profile', 'dash', 'back'),
    T('dash', 'end', 'sign out'),
  ],
  legend,
})

D.push({
  id: 'SC-03', file: 'SC-03-volunteer', name: 'SC-03 Volunteer',
  title: 'SC-03: Volunteer',
  subtitle: 'A visitor asks to volunteer from the Volunteer tab; once approved they get the field dashboard: Overview, Photo surveys, Trips, Hours.',
  direction: 'DOWN',
  layerSpacing: 46,
  nodes: [
    ini(),
    st('visitor', 'Visitor dashboard', ['(see SC-02)']),
    st('apply', 'Volunteer request form', ['do / area, days, boat, emergency number']),
    st('pending', 'Request pending view', ['do / field dashboard with "request pending" note']),
    { id: 'dash', kind: 'composite', label: 'Volunteer dashboard', children: [
      st('overview', 'Overview', ['do / surveys to do, next trip, hours chart']),
      st('surveys', 'Photo surveys', ['do / to do (assigned, returned) and sent']),
      st('doing', 'Doing a survey', ['do / one photo per stake (1 to 4) + notes']),
      st('sent', 'Survey sent', ['do / wait for the coordinator']),
      st('trips', 'Trips', ['do / join as crew: 1 seat, free']),
      st('hours', 'Hours', ['do / hours from attended trips and', 'checked surveys, print certificate']),
      st('alerts', 'Field alerts', [], { planned: true }),
    ] },
    st('profile', 'Profile page'),
    fin(),
  ],
  edges: [
    T('start', 'visitor', 'sign in [visitor]'),
    T('visitor', 'apply', 'select Volunteer'),
    T('apply', 'apply', 'no day picked or\nbad emergency number'),
    T('apply', 'pending', 'send / file request,\nnotify staff'),
    T('pending', 'overview', 'staff approve\n/ role = volunteer, notify'),
    T('pending', 'visitor', 'staff decline / notify'),
    T('overview', 'surveys', 'select Photo surveys'),
    T('surveys', 'doing', 'open a survey\n[assigned or returned]'),
    T('doing', 'doing', 'upload or replace a stake photo;\nsubmit [a stake has no photo]'),
    T('doing', 'sent', 'submit [all 4 stakes]\n/ notify staff'),
    T('sent', 'doing', 'coordinator returns it\n/ notify, email reason'),
    T('sent', 'surveys', 'coordinator verifies\n/ notify'),
    T('overview', 'trips', 'select Trips'),
    T('trips', 'trips', 'book 1 seat\n/ confirmed, free'),
    T('overview', 'hours', 'select Hours'),
    T('overview', 'alerts', 'view alerts', { planned: true }),
    T('dash', 'profile', 'open profile'), T('profile', 'dash', 'back'),
    T('dash', 'end', 'sign out'),
  ],
  legend,
})

D.push({
  id: 'SC-04', file: 'SC-04-company', name: 'SC-04 Company',
  title: 'SC-04: Company',
  subtitle: 'A visitor switches to a company account from the For companies tab, then adopts mangroves for its CSR record and books staff drives.',
  direction: 'DOWN',
  nodes: [
    ini(),
    st('visitor', 'Visitor dashboard', ['(see SC-02)']),
    st('form', 'Company account form', ['do / company, designation, industry, size']),
    { id: 'dash', kind: 'composite', label: 'Company dashboard', children: [
      st('overview', 'Overview', ['do / mangroves adopted, plots, contributed']),
      st('plots', 'Plots', ['do / plots, photo timeline, ask for a survey']),
      st('adopt', 'Adopt mangroves', ['do / place adoption, pay by transfer or card (as in SC-02)']),
      st('drives', 'Staff drives', ['do / book seats for the team, pay (SC-13)']),
      st('report', 'Impact report and plant health', [], { planned: true }),
    ] },
    st('profile', 'Profile page'),
    fin(),
  ],
  edges: [
    T('start', 'visitor', 'sign up and set up profile'),
    T('visitor', 'form', 'select For companies'),
    T('form', 'form', 'missing company,\nindustry or size'),
    T('form', 'overview', 'switch / role = company,\npending volunteer request withdrawn'),
    T('overview', 'plots', 'select Plots'),
    T('overview', 'adopt', 'select Adopt'),
    T('adopt', 'overview', 'adoption placed or paid'),
    T('overview', 'drives', 'select Staff drives'),
    T('overview', 'report', 'view panels', { planned: true }),
    T('dash', 'profile', 'open profile'), T('profile', 'dash', 'back'),
    T('dash', 'end', 'sign out'),
  ],
  legend,
})

D.push({
  id: 'SC-05', file: 'SC-05-admin-coordinator', name: 'SC-05 Admin and field coordinator',
  title: 'SC-05: Admin and field coordinator (Saltwater Marina staff)',
  subtitle: 'Both share the admin dashboard; only an admin can change roles. The overview lists what needs attention and links to each tab.',
  direction: 'DOWN',
  layerSpacing: 46,
  nodes: [
    ini(),
    { id: 'dash', kind: 'composite', label: 'Admin dashboard', children: [
      st('overview', 'Overview', ['do / numbers, needs your attention, charts']),
      st('payments', 'Payments', ['do / proofs to check, receipts']),
      st('adoptions', 'Adoptions', ['do / paid adoptions without a plot']),
      st('pickplot', 'Choosing a plot', ['do / adopter\'s plots or a free plot']),
      st('volunteers', 'Volunteers', ['do / pending requests, volunteer records and hours']),
      st('users', 'Users and roles', ['do / list accounts']),
      st('content', 'Content', ['do / drives and articles, drafts']),
      st('editor', 'Drive or article editor', ['do / text, photos, publish']),
      st('plots', 'Plots', ['do / list and map']),
      st('plotform', 'Plot form', ['do / site, outline on map, seedlings']),
      st('trips', 'Trips', ['do / trips with seats booked']),
      st('tripform', 'Trip form', ['do / kind, date, time, seats, price, hours']),
      st('bookings', 'Trip bookings', ['do / names, phones, how they paid']),
      st('surveys', 'Surveys', ['do / to check, requests, late, all']),
      st('assign', 'Assign a survey', ['do / plot, volunteer, due date']),
      st('check', 'Checking a survey', ['do / stake photos and notes']),
      st('request', 'Answering a request', ['do / adopter\'s note']),
      st('panels', 'Satellite alerts, reports, audit log', [], { planned: true }),
    ] },
    fin(),
  ],
  edges: [
    T('start', 'overview', 'sign in [admin or coordinator]'),
    T('overview', 'payments', 'select Payments'),
    T('payments', 'payments', 'mark paid or\nturn proof down'),
    T('overview', 'adoptions', 'select Adoptions'),
    T('adoptions', 'pickplot', 'choose plot'),
    T('pickplot', 'adoptions', 'save [plot free or adopter\'s own]'),
    T('overview', 'volunteers', 'select Volunteers'),
    T('volunteers', 'volunteers', 'approve or decline'),
    T('overview', 'users', 'select Users'),
    T('users', 'users', 'change role [admin, not self]'),
    T('overview', 'content', 'select Content'),
    T('content', 'editor', 'new or edit'),
    T('editor', 'content', 'save or delete'),
    T('overview', 'plots', 'select Plots'),
    T('plots', 'plotform', 'add or edit plot'),
    T('plotform', 'plots', 'save / next code on site'),
    T('overview', 'trips', 'select Trips'),
    T('trips', 'tripform', 'add or edit trip'),
    T('tripform', 'trips', 'save [seats >= booked]\n/ cancelled: notify, email'),
    T('trips', 'bookings', 'open bookings'),
    T('bookings', 'bookings', 'mark paid; tick attended\n[on or after trip day]'),
    T('overview', 'surveys', 'select Surveys'),
    T('surveys', 'assign', 'assign survey'),
    T('assign', 'surveys', 'save [approved volunteer,\ndue date not past]'),
    T('surveys', 'check', 'open a submitted survey'),
    T('check', 'surveys', 'verify or return\n[reason]'),
    T('surveys', 'request', 'open a request'),
    T('request', 'surveys', 'accept (pick volunteer)\nor decline [reason]'),
    T('overview', 'panels', 'view panels', { planned: true }),
    T('dash', 'end', 'sign out'),
  ],
  legend,
})

/* ===================== object state charts (lifecycle of the main records) ===================== */

D.push({
  id: 'SC-06', file: 'SC-06-user-account', name: 'SC-06 User account',
  title: 'SC-06: User account',
  subtitle: 'users.email_verified, users.profile_complete and users.role. Everyone starts as a visitor; an adopter is a visitor or company with a paid adoption.',
  nodes: [
    ini(),
    st('unverified', 'Unverified', ['entry / hash password, email 6 digit code']),
    st('noprofile', 'Verified, no profile', ['do / dashboard sends user to setup']),
    { id: 'active', kind: 'composite', label: 'Active (profile complete)', children: [
      st('visitor', 'Visitor'),
      st('adopter', 'Adopter', ['visitor or company with', 'paid adoptions > 0']),
      st('company', 'Company'),
      st('volunteer', 'Volunteer'),
      st('coordinator', 'Field coordinator'),
      st('admin', 'Admin'),
    ] },
  ],
  edges: [
    T('start', 'unverified', 'sign up [valid details]'),
    T('unverified', 'unverified', 'sign up again\n/ new details, new code'),
    T('unverified', 'noprofile', 'correct code (verify, sign in\nby code or password reset)'),
    T('noprofile', 'visitor', 'profile setup saved'),
    T('visitor', 'company', 'switch to company account'),
    T('visitor', 'adopter', 'adoption marked paid'),
    T('company', 'adopter', 'adoption marked paid'),
    T('visitor', 'volunteer', 'volunteer request approved'),
    T('active', 'active', 'admin changes role\n[not own account]'),
  ],
})
D.push({
  id: 'SC-07', file: 'SC-07-sign-in-session', name: 'SC-07 Sign in session',
  title: 'SC-07: Sign in session',
  subtitle: 'A signed JWT in an httpOnly cookie lasting 7 days. Five wrong passwords from one address lock sign in for 30 seconds.',
  nodes: [
    ini(),
    st('out', 'Signed out'),
    st('throttled', 'Throttled', ['do / refuse every password for 30 s']),
    st('codewait', 'Waiting for code', ['entry / email code (5 min)', 'do / count wrong tries']),
    st('codedead', 'Code locked or expired', ['do / ask user to send a new code']),
    st('in', 'Signed in', ['entry / set timar_session cookie', 'do / requireAuth checks the token']),
  ],
  edges: [
    T('start', 'out'),
    T('out', 'in', 'correct password [verified]'),
    T('out', 'out', 'wrong password\n[< 5 failures]'),
    T('out', 'throttled', '5th wrong password'),
    T('throttled', 'out', 'after 30 s'),
    T('out', 'codewait', 'email me a code / forgot password /\ncorrect password [unverified]'),
    T('codewait', 'codewait', 'wrong code\n[tries left]'),
    T('codewait', 'codedead', '5th wrong code\nor 5 minutes pass'),
    T('codedead', 'codewait', 'resend [30 s since last code]'),
    T('codewait', 'in', 'correct code\n(+ new password for reset)'),
    T('in', 'out', 'sign out, token expires (7 days)\nor account removed'),
  ],
})

D.push({
  id: 'SC-08', file: 'SC-08-email-code', name: 'SC-08 Email code (OTP)',
  title: 'SC-08: Email code (one time code)',
  subtitle: 'otp_codes row for one user and purpose (verify, login or reset). Only an HMAC of the code is stored.',
  nodes: [
    ini(),
    st('active', 'Active', ['entry / delete older codes for the purpose', 'entry / attempts = 0, expires in 5 min']),
    st('locked', 'Locked', ['attempts = 5']),
    st('expired', 'Expired'),
    st('used', 'Used'),
    fin('gone'),
    fin('done'),
  ],
  edges: [
    T('start', 'active', 'issueCode()'),
    T('active', 'active', 'wrong code [attempts < 4]\n/ attempts + 1'),
    T('active', 'locked', 'wrong code [attempts = 4]'),
    T('active', 'expired', 'after 5 minutes'),
    T('active', 'used', 'correct code / used = true'),
    T('used', 'done'),
    T('locked', 'gone', 'new code issued\n(row deleted)'),
    T('expired', 'gone', 'new code issued\n(row deleted)'),
  ],
})

D.push({
  id: 'SC-09', file: 'SC-09-adoption', name: 'SC-09 Adoption',
  title: 'SC-09: Adoption',
  subtitle: 'adoptions.status (pending, paid, refunded), proof_sent_at and plot_code. Reference TMR-xxxx, Rs. 300 per mangrove, adopted in fives.',
  nodes: [
    ini(),
    { id: 'pending', kind: 'composite', label: 'Pending', children: [
      st('waiting', 'Waiting for payment', ['entry / amount = quantity x 300']),
      st('proof', 'Proof sent', ['entry / save transaction ID, receipt', 'in the images table, notify staff']),
    ] },
    st('paid', 'Paid, not planted', ['entry / paid_by = transfer or card', 'entry / notify and email the adopter']),
    st('planted', 'Planted', ['entry / plot_code set, notify and email', 'do / adopter follows plot photos']),
    st('refunded', 'Refunded', [], { planned: true }),
    fin('cancelled'),
  ],
  edges: [
    T('start', 'waiting', 'adopt [5 to 10,000, in fives]'),
    T('waiting', 'proof', 'adopter sends proof [valid ID and image]'),
    T('proof', 'waiting', 'staff turn proof down\n/ save reason, notify, email'),
    T('pending', 'paid', 'staff mark paid or\nStripe checkout paid\n[right adoption and amount]'),
    T('pending', 'cancelled', 'adopter cancels\n/ row deleted'),
    T('paid', 'planted', 'staff choose plot [free plot\nor adopter\'s own plot]'),
    T('planted', 'planted', 'later adoption added\nto the same plot'),
    T('paid', 'refunded', 'refund', { planned: true }),
  ],
  legend,
})

D.push({
  id: 'SC-10', file: 'SC-10-volunteer-request', name: 'SC-10 Volunteer request',
  title: 'SC-10: Volunteer request',
  subtitle: 'volunteer_applications.status. Filed from the Volunteer tab; the latest request decides what the user sees.',
  nodes: [
    ini(),
    st('pending', 'Pending', ['entry / notify staff', 'do / applicant sees the field view with a "pending" note']),
    st('approved', 'Approved', ['entry / users.role = volunteer (if visitor)', 'entry / notify the user']),
    st('declined', 'Declined', ['entry / notify the user', 'do / user keeps the visitor dashboard']),
    fin(),
    fin('withdrawn'),
  ],
  edges: [
    T('start', 'pending', 'visitor sends the request\n[valid details]'),
    T('pending', 'pending', 'sent again\n/ update area, days'),
    T('pending', 'approved', 'staff approve'),
    T('pending', 'declined', 'staff decline'),
    T('pending', 'withdrawn', 'user switches to a company\naccount / request deleted'),
    T('declined', 'pending', 'asks again / new request'),
    T('approved', 'end'),
  ],
})

D.push({
  id: 'SC-11', file: 'SC-11-plot', name: 'SC-11 Plot',
  title: 'SC-11: Plantation plot',
  subtitle: 'Who a plot belongs to comes from its adoptions; its status in the list comes from the latest photo survey (SC-12).',
  nodes: [
    ini(),
    st('free', 'Free', ['entry / code = next on site, like KD-032']),
    { id: 'owned', kind: 'composite', label: 'Owned by one adopter', children: [
      st('new', 'New', ['no submitted survey yet']),
      st('review', 'Waiting for review', ['latest survey submitted']),
      st('checked', 'Checked', ['latest survey verified', 'do / photos on the adopter\'s timeline']),
      st('returned', 'Returned', ['latest survey returned']),
    ] },
    fin('deleted'),
  ],
  edges: [
    T('start', 'free', 'staff add plot\n[outline >= 4 corners]'),
    T('free', 'free', 'staff edit\n[code unique]'),
    T('free', 'new', 'first paid adoption\nplanted here'),
    T('owned', 'owned', 'same adopter\'s adoption added\n/ seedlings + quantity'),
    T('new', 'review', 'survey submitted'),
    T('review', 'checked', 'coordinator verifies'),
    T('review', 'returned', 'coordinator returns'),
    T('returned', 'review', 'resubmitted'),
    T('checked', 'review', 'next survey submitted'),
    T('free', 'deleted', 'staff delete [no adoptions\nand no surveys]'),
  ],
})

D.push({
  id: 'SC-12', file: 'SC-12-photo-survey', name: 'SC-12 Photo survey',
  title: 'SC-12: Photo survey',
  subtitle: 'surveys.status: requested, declined, assigned, submitted, returned, verified. One photo from each of the plot\'s 4 marked stakes.',
  nodes: [
    ini(),
    st('requested', 'Requested', ['entry / save adopter\'s note, notify staff']),
    st('declined', 'Declined', ['entry / save reason, notify and email adopter']),
    st('assigned', 'Assigned', ['entry / notify and email the volunteer', 'do / volunteer adds stake photos', '(overdue after the due date)']),
    st('submitted', 'Submitted', ['entry / submitted_at = now, notify staff']),
    st('returned', 'Returned', ['entry / save review note, notify, email']),
    st('verified', 'Verified', ['entry / checked_at = now', 'entry / notify adopters and volunteer', 'do / photos on the plot timeline']),
    fin(),
    fin('removed'),
  ],
  edges: [
    T('start', 'requested', 'adopter asks [own plot,\nno open request]'),
    T('start', 'assigned', 'staff assign [approved volunteer,\ndue date not past]'),
    T('requested', 'assigned', 'staff accept\n/ pick volunteer, due date'),
    T('requested', 'declined', 'staff decline [reason]'),
    T('assigned', 'assigned', 'upload or replace\na stake photo'),
    T('assigned', 'submitted', 'submit [photo for\nevery stake]'),
    T('assigned', 'removed', 'staff remove\n[no photos yet]'),
    T('submitted', 'verified', 'coordinator verifies'),
    T('submitted', 'returned', 'coordinator returns\n[reason >= 5 letters]'),
    T('returned', 'returned', 'replace photos'),
    T('returned', 'submitted', 'volunteer resubmits'),
    T('verified', 'end'),
    T('declined', 'end'),
  ],
})

D.push({
  id: 'SC-13', file: 'SC-13-trip-booking', name: 'SC-13 Trip booking',
  title: 'SC-13: Trip booking',
  subtitle: 'trip_bookings.status (pending, paid, cancelled), paid_by and attended. Reference TRB-xxxx; amount = seats x price.',
  nodes: [
    ini(),
    { id: 'pending', kind: 'composite', label: 'Pending', children: [
      st('waiting', 'Waiting for payment', ['entry / amount = seats x price']),
      st('proof', 'Proof sent', ['entry / save transaction ID and receipt', 'entry / notify staff']),
    ] },
    st('paid', 'Confirmed (paid)', ['entry / paid_by = transfer, card or free', 'entry / notify and email (if not free)']),
    st('attended', 'Attended', ['entry / attended = true', 'do / counts toward volunteer hours']),
    st('cancelled', 'Cancelled', ['entry / seats free again', '(paid seats refunded by Saltwater Marina)']),
    st('tripoff', 'Trip cancelled', ['entry / notify and email the booker']),
    fin(),
  ],
  edges: [
    T('start', 'waiting', 'book seats [trip open, before trip day,\nseats left, no booking yet]'),
    T('start', 'paid', 'volunteer books 1 seat\n/ free crew'),
    T('waiting', 'proof', 'send proof\n[valid ID and image]'),
    T('proof', 'proof', 'send again\n/ replace proof'),
    T('pending', 'paid', 'staff mark paid or\nStripe checkout paid\n[right booking and amount]'),
    T('pending', 'cancelled', 'person cancels\n[before trip day]'),
    T('paid', 'cancelled', 'person cancels\n[before trip day]'),
    T('pending', 'tripoff', 'staff cancel the trip'),
    T('paid', 'tripoff', 'staff cancel the trip'),
    T('paid', 'attended', 'staff tick attended\n[on or after trip day]'),
    T('attended', 'paid', 'staff untick'),
    T('attended', 'end'),
    T('cancelled', 'end'),
    T('tripoff', 'end'),
  ],
})

D.push({
  id: 'SC-14', file: 'SC-14-trip', name: 'SC-14 Trip',
  title: 'SC-14: Trip',
  subtitle: 'trips.status (open, closed, cancelled) and its date. A trip is full when booked seats reach the seat limit.',
  nodes: [
    ini(),
    { id: 'listed', kind: 'composite', label: 'Listed for booking', children: [
      st('open', 'Open', ['do / seats left = seats - booked']),
      st('full', 'Full', ['booked = seats']),
    ] },
    st('closed', 'Booking closed', ['do / staff tick attendance']),
    st('cancelled', 'Cancelled', ['entry / notify and email everyone booked', 'do / hidden from the trip list']),
    fin('done'),
    fin('deleted'),
  ],
  edges: [
    T('start', 'open', 'staff add trip [valid kind, date,\ntime, seats, price, hours]'),
    T('open', 'full', 'last seat booked'),
    T('full', 'open', 'a booking is cancelled\nor seats raised'),
    T('listed', 'listed', 'staff edit\n[seats >= booked]'),
    T('listed', 'closed', 'trip day comes\nor staff set closed'),
    T('listed', 'cancelled', 'staff set cancelled'),
    T('closed', 'cancelled', 'staff set cancelled'),
    T('open', 'deleted', 'staff delete [no bookings]'),
    T('closed', 'done', 'trip day passes'),
  ],
})

D.push({
  id: 'SC-15', file: 'SC-15-notification', name: 'SC-15 Notification',
  title: 'SC-15: Notification',
  subtitle: 'notifications.read_at. Written by notify() or notifyStaff() when something happens that a person should see in the bell.',
  nodes: [
    ini(),
    st('unread', 'Unread', ['do / counted in the bell badge']),
    st('read', 'Read', ['entry / read_at = now']),
  ],
  edges: [
    T('start', 'unread', 'event: payment confirmed, proof turned down,\nplot assigned, request answered, survey assigned,\nreturned or verified, trip cancelled, ...'),
    T('unread', 'read', 'person opens it or\nclicks Mark all read'),
  ],
})

;(async () => {
  const only = process.argv[3]
  for (const d of D) {
    if (only && !d.id.includes(only)) continue
    fs.writeFileSync(path.join(OUT, `${d.file}.drawio`), await build(d))
    console.log('wrote', d.file)
  }
})()
module.exports = D
