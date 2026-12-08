// Timar component diagrams. Run: node components.cjs <outdir>
const fs = require('fs')
const path = require('path')
const { build, LEGEND } = require('./lib/diagram.cjs')
const OUT = process.argv[2]
const cmp = (id, label, sub, extra = {}) => ({ id, kind: 'component', label, sub, ...extra })
const ext = (id, label, sub, extra = {}) => ({ id, kind: 'external', label, sub, ...extra })
const db = (id, label, sub, extra = {}) => ({ id, kind: 'db', label, sub, ...extra })
const art = (id, label, sub, extra = {}) => ({ id, kind: 'artifact', label, sub, ...extra })
const grp = (id, label, stereo, children, extra = {}) => ({ id, kind: 'group', label, stereo, children, ...extra })
const actor = (id, label) => ({ id, kind: 'actor', label })
const U = (from, to, label, extra = {}) => ({ from, to, label, kind: 'depend', ...extra })
const legend = [
  ['shape=line;html=1;dashed=1;', 40, 2, 'Dashed arrow: uses (depends on)'],
  LEGEND.planned,
]

const D = []

D.push({
  id: 'CMP-01', file: 'CMP-01-system', name: 'CMP-01 System component diagram',
  title: 'CMP-01: Timar system components',
  subtitle: 'Three tiers: the React single page app in the browser, the Express API on Node.js (deployed on Vercel), and PostgreSQL. Paths are the folders in the repository.',
  direction: 'RIGHT',
  nodeSpacing: 26,
  layerSpacing: 60,
  nodes: [
    grp('browser', 'Web browser (desktop or phone)', 'device', [
      grp('spa', 'Timar web app: React 19 + Vite (frontend/src)', 'component', [
        cmp('pub', 'Public pages', 'Home, About, Journal (pages/)'),
        cmp('authui', 'Sign in and sign up screens', 'Login, Signup, VerifyCode'),
        cmp('setup', 'Profile setup and profile', 'ProfileSetup, ProfilePage'),
        cmp('dash', 'Role dashboards', 'Sponsor, Volunteer, Company, Admin'),
        cmp('field', 'Field screens', 'Trips, Surveys, Hours, MyPlots, VolunteerApply, CompanyApply'),
        cmp('mgr', 'Staff managers', 'Adoptions, Content, Plots, Users, Trips, Surveys, Volunteers'),
        cmp('bell', 'Notification bell', 'NotificationBell.jsx'),
        cmp('maps', 'Maps', 'PlotsMap, PlotPickerMap, PlotHero (Leaflet)'),
        cmp('authctx', 'Auth context', 'lib/auth.jsx: who is signed in'),
        cmp('apic', 'API client', 'lib/api.js: fetch /api, shrink photos'),
        cmp('preview', 'Preview panels', 'FeaturePanels: alerts, health, feed, reports', { planned: true }),
      ]),
    ]),
    grp('server', 'Timar server: Node.js 22 + Express (backend/src), on Vercel', 'execution environment', [
      cmp('mw', 'Request guard', 'helmet CSP, origin check, rate limit, JSON errors (app.js)'),
      cmp('guard', 'Auth guard', 'requireAuth, requireRole (middleware/auth.js)'),
      grp('routes', 'API routes (routes/)', null, [
        cmp('rauth', 'Auth API', '/api/auth: sign up, codes, password, sign out'),
        cmp('rme', 'Profile and adoption API', '/api/me: profile, volunteer request, company account, adoptions'),
        cmp('rplot', 'Plot API', '/api/plots, /api/me/plots, /api/admin/plots'),
        cmp('rtrip', 'Trip API', '/api/trips, /api/me/bookings, /api/admin/trips|bookings'),
        cmp('rsur', 'Survey API', '/api/me/surveys, /api/me/hours, survey requests, /api/admin/surveys'),
        cmp('rnot', 'Notification API', '/api/me/notifications'),
        cmp('rcont', 'Content API', '/api/drives, /api/articles, /api/admin/drives|articles'),
        cmp('radm', 'Admin API', '/api/admin: overview, adoptions, volunteers, users'),
        cmp('rup', 'Image API', '/api/uploads, /uploads/:name (from the database)'),
      ]),
      cmp('otp', 'Code service', 'lib/otp.js: HMAC codes, 5 min, 5 tries'),
      cmp('sess', 'Session service', 'lib/session.js: JWT in httpOnly cookie'),
      cmp('notify', 'Notifier', 'lib/notify.js: notify, notifyStaff'),
      cmp('hours', 'Hours counter', 'lib/hours.js: volunteerRecord'),
      cmp('mail', 'Mailer', 'lib/mailer.js: Nodemailer'),
      cmp('pay', 'Stripe client', 'lib/stripe.js: createCheckout, test mode only'),
      cmp('dal', 'Database access', 'db/index.js: pg or PGlite, migrate, seed'),
    ]),
    db('pg', 'PostgreSQL', 'Neon in the cloud, or PGlite locally; 12 tables incl. images'),
    ext('smtp', 'SMTP mail server', 'Gmail or any SMTP'),
    ext('stripe', 'Stripe Checkout', 'test mode'),
    ext('tiles', 'Map tiles', 'Sentinel-2 cloudless (EOX), Esri World Imagery'),
    cmp('ai', 'AI model service', 'Python FastAPI: plant health, seedling count', { planned: true }),
    ext('sat', 'Sentinel-2 imagery', 'Copernicus, read with rasterio', { planned: true }),
  ],
  edges: [
    U('pub', 'apic'), U('authui', 'authctx'), U('setup', 'apic'), U('dash', 'field'), U('dash', 'mgr'), U('dash', 'bell'), U('dash', 'preview', '', { planned: true }),
    U('field', 'apic'), U('mgr', 'apic'), U('bell', 'apic'), U('field', 'maps'), U('mgr', 'maps'),
    U('authctx', 'apic'),
    U('apic', 'mw', 'HTTPS, JSON\n(session cookie)'),
    U('maps', 'tiles', 'HTTPS tiles'),
    U('mw', 'routes'),
    U('routes', 'guard'),
    U('rauth', 'otp'), U('rauth', 'sess'), U('guard', 'sess'),
    U('otp', 'mail'), U('radm', 'mail'), U('rtrip', 'mail'), U('rsur', 'mail'),
    U('rme', 'notify'), U('radm', 'notify'), U('rtrip', 'notify'), U('rsur', 'notify'),
    U('rsur', 'hours'), U('radm', 'hours'),
    U('rme', 'pay'), U('rtrip', 'pay'),
    U('routes', 'dal'), U('notify', 'dal'),
    U('dal', 'pg', 'SQL'),
    U('mail', 'smtp', 'SMTP'),
    U('pay', 'stripe', 'HTTPS'),
    U('rplot', 'ai', 'HTTP', { planned: true }),
    U('ai', 'sat', '', { planned: true }),
  ],
  legend,
})

D.push({
  id: 'CMP-02', file: 'CMP-02-public-user-adopter', name: 'CMP-02 Public user and adopter',
  title: 'CMP-02: Components used by a public user and adopter',
  subtitle: 'Reading the journal, signing up, adopting mangroves, paying, following the plot, asking for a survey and booking trips.',
  direction: 'RIGHT',
  nodes: [
    actor('a', 'Public user / Adopter'),
    grp('ui', 'Web app', 'component', [
      cmp('pub', 'Public pages', 'Home, About, Journal'),
      cmp('auth', 'Sign in and sign up', 'Login, Signup, VerifyCode'),
      cmp('setup', 'Profile setup', 'city, interests'),
      cmp('sd', 'Adopter dashboard', 'SponsorDashboard'),
      cmp('adopt', 'Adopt panel', 'Adopt.jsx, PayChoice: transfer proof or card'),
      cmp('conf', 'Payment confirmed', 'PaymentConfirmed.jsx'),
      cmp('my', 'My mangroves', 'MyPlots, PlotPhotos, StakeCompare, survey request'),
      cmp('trips', 'Trips', 'Trips.jsx: book, pay, cancel'),
      cmp('apply', 'Volunteer and company tabs', 'VolunteerApply, CompanyApply'),
      cmp('bell', 'Notification bell'),
      cmp('feed', 'Plant health and feed', 'sample data', { planned: true }),
    ]),
    grp('api', 'Express API', 'component', [
      cmp('rcont', 'Content API', 'published drives and articles'),
      cmp('rauth', 'Auth API'),
      cmp('rme', 'Profile and adoption API'),
      cmp('rplot', 'Plot API', '/api/me/plots'),
      cmp('rsur', 'Survey API', 'survey request'),
      cmp('rtrip', 'Trip API', 'bookings, proof, checkout'),
      cmp('rnot', 'Notification API'),
    ]),
    cmp('otp', 'Code service'), cmp('mail', 'Mailer'), cmp('pay', 'Stripe client'), cmp('notify', 'Notifier'),
    db('pg', 'PostgreSQL', 'users, adoptions, plots, surveys, trips, bookings, notifications, images'),
    ext('stripe', 'Stripe Checkout', 'test mode'),
  ],
  edges: [
    U('a', 'pub', 'uses'), U('a', 'auth', 'uses'), U('a', 'sd', 'uses'),
    U('auth', 'setup'), U('sd', 'adopt'), U('sd', 'my'), U('sd', 'trips'), U('sd', 'apply'), U('sd', 'bell'), U('adopt', 'conf'), U('sd', 'feed', '', { planned: true }),
    U('pub', 'rcont'), U('auth', 'rauth'), U('setup', 'rme'), U('adopt', 'rme'), U('conf', 'rme'), U('apply', 'rme'), U('my', 'rplot'), U('my', 'rsur'),
    U('trips', 'rtrip'), U('bell', 'rnot'),
    U('rauth', 'otp'), U('otp', 'mail'), U('rme', 'pay'), U('rtrip', 'pay'), U('pay', 'stripe'),
    U('rme', 'notify'), U('rsur', 'notify'), U('rtrip', 'notify'),
    U('api', 'pg'), U('adopt', 'stripe', 'redirect to checkout'),
  ],
  legend,
})

D.push({
  id: 'CMP-03', file: 'CMP-03-volunteer', name: 'CMP-03 Volunteer',
  title: 'CMP-03: Components used by a volunteer',
  subtitle: 'Asking to volunteer, then photo surveys (one photo per stake), trips as crew and the hours record.',
  direction: 'RIGHT',
  nodes: [
    actor('a', 'Volunteer'),
    grp('ui', 'Web app', 'component', [
      cmp('apply', 'Volunteer request', 'VolunteerApply: area, days, boat, emergency number'),
      cmp('vd', 'Volunteer dashboard', 'NeedsYou, next trip, hours chart'),
      cmp('surv', 'Photo surveys', 'Surveys.jsx: stake slots, submit'),
      cmp('trips', 'Trips', 'join as crew'),
      cmp('hours', 'Hours', 'Hours.jsx: record, certificate'),
      cmp('bell', 'Notification bell'),
      cmp('prof', 'Profile page', 'edit field details'),
      cmp('alerts', 'Field alerts', 'sample data', { planned: true }),
    ]),
    grp('api', 'Express API', 'component', [
      cmp('rme', 'Profile API', 'volunteer request, account'),
      cmp('rsur', 'Survey API', 'my surveys, stake photos, submit, hours'),
      cmp('rtrip', 'Trip API'),
      cmp('rnot', 'Notification API'),
    ]),
    cmp('hrs', 'Hours counter', 'lib/hours.js'),
    cmp('notify', 'Notifier'),
    db('pg', 'PostgreSQL', 'volunteer_applications, surveys, trip_bookings, images'),
  ],
  edges: [
    U('a', 'apply', 'uses'), U('a', 'vd', 'uses'), U('a', 'prof', 'uses'),
    U('vd', 'surv'), U('vd', 'trips'), U('vd', 'hours'), U('vd', 'bell'), U('vd', 'alerts', '', { planned: true }),
    U('apply', 'rme'), U('prof', 'rme'), U('surv', 'rsur'), U('hours', 'rsur'), U('trips', 'rtrip'), U('bell', 'rnot'),
    U('rsur', 'hrs'), U('rsur', 'notify'), U('rme', 'notify'),
    U('api', 'pg'),
  ],
  legend,
})

D.push({
  id: 'CMP-04', file: 'CMP-04-company', name: 'CMP-04 Company',
  title: 'CMP-04: Components used by a company',
  subtitle: 'A visitor switches to a company account, adopts mangroves for its CSR record, follows them by plot and books staff drives.',
  direction: 'RIGHT',
  nodes: [
    actor('a', 'Company'),
    grp('ui', 'Web app', 'component', [
      cmp('switch', 'For companies tab', 'CompanyApply: company, industry, size'),
      cmp('cd', 'Company dashboard', 'CompanyDashboard'),
      cmp('adopt', 'Adopt panel', 'same as for adopters'),
      cmp('plots', 'Plots', 'MyPlots: timeline, survey request'),
      cmp('drives', 'Staff drives', 'Trips.jsx: book seats, pay'),
      cmp('bell', 'Notification bell'),
      cmp('report', 'Impact report and plant health', 'sample data', { planned: true }),
    ]),
    grp('api', 'Express API', 'component', [
      cmp('rme', 'Profile and adoption API'),
      cmp('rplot', 'Plot API'),
      cmp('rsur', 'Survey API'),
      cmp('rtrip', 'Trip API'),
      cmp('rnot', 'Notification API'),
    ]),
    cmp('pay', 'Stripe client'),
    db('pg', 'PostgreSQL'),
    ext('stripe', 'Stripe Checkout', 'test mode'),
  ],
  edges: [
    U('a', 'switch', 'uses'), U('a', 'cd', 'uses'),
    U('cd', 'adopt'), U('cd', 'plots'), U('cd', 'drives'), U('cd', 'bell'), U('cd', 'report', '', { planned: true }),
    U('switch', 'rme'), U('adopt', 'rme'), U('plots', 'rplot'), U('plots', 'rsur'), U('drives', 'rtrip'), U('bell', 'rnot'),
    U('rme', 'pay'), U('rtrip', 'pay'), U('pay', 'stripe'), U('api', 'pg'),
  ],
  legend,
})

D.push({
  id: 'CMP-05', file: 'CMP-05-admin-coordinator', name: 'CMP-05 Admin and field coordinator',
  title: 'CMP-05: Components used by Saltwater Marina staff (admin and field coordinator)',
  subtitle: 'Every staff route goes through the auth guard with requireRole(admin, coordinator); changing roles needs admin.',
  direction: 'RIGHT',
  nodes: [
    actor('a', 'Admin / Field coordinator'),
    grp('ui', 'Web app: admin dashboard', 'component', [
      cmp('ov', 'Overview', 'NeedsYou, charts, surveys to check'),
      cmp('am', 'Payments and adoptions', 'AdoptionsManager: receipts, mark paid, choose plot'),
      cmp('vol', 'Volunteers', 'requests and VolunteersList (hours)'),
      cmp('um', 'Users and roles', 'UsersManager'),
      cmp('cm', 'Content manager', 'ContentManager: drives, articles, photos'),
      cmp('pm', 'Plots manager', 'PlotsManager + PlotPickerMap'),
      cmp('tm', 'Trips manager', 'TripsManager: trips, bookings, attendance'),
      cmp('sm', 'Surveys manager', 'SurveysManager: assign, check, requests'),
      cmp('bell', 'Notification bell'),
      cmp('panels', 'Alerts, reports, audit log', 'sample data', { planned: true }),
    ]),
    cmp('guard', 'Auth guard', 'requireAuth, requireRole'),
    grp('api', 'Express API', 'component', [
      cmp('radm', 'Admin API', 'overview, adoptions, volunteers, users'),
      cmp('rcont', 'Content API (staff)'),
      cmp('rplot', 'Plot API (staff)'),
      cmp('rtrip', 'Trip API (staff)'),
      cmp('rsur', 'Survey API (staff)'),
      cmp('rnot', 'Notification API'),
      cmp('rup', 'Image API'),
    ]),
    cmp('notify', 'Notifier'),
    cmp('hrs', 'Hours counter'),
    cmp('mail', 'Mailer'),
    db('pg', 'PostgreSQL', 'incl. images table (photos, receipts)'),
    ext('smtp', 'SMTP mail server'),
  ],
  edges: [
    U('a', 'ov', 'uses'),
    U('ov', 'am'), U('ov', 'vol'), U('ov', 'um'), U('ov', 'cm'), U('ov', 'pm'), U('ov', 'tm'), U('ov', 'sm'), U('ov', 'bell'), U('ov', 'panels', '', { planned: true }),
    U('ov', 'radm'), U('am', 'radm'), U('vol', 'radm'), U('um', 'radm'), U('cm', 'rcont'), U('cm', 'rup'), U('pm', 'rplot'), U('tm', 'rtrip'), U('sm', 'rsur'), U('bell', 'rnot'),
    U('api', 'guard'),
    U('radm', 'notify'), U('rtrip', 'notify'), U('rsur', 'notify'), U('radm', 'hrs'),
    U('radm', 'mail'), U('rtrip', 'mail'), U('rsur', 'mail'), U('mail', 'smtp', 'SMTP'),
    U('api', 'pg', 'SQL'), U('notify', 'pg'),
  ],
  legend,
})

;(async () => {
  for (const d of D) {
    fs.writeFileSync(path.join(OUT, `${d.file}.drawio`), await build(d))
    console.log('wrote', d.file)
  }
})()
