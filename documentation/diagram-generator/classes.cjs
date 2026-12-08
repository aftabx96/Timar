// Timar class diagram. Run: node classes.cjs <outdir>
const fs = require('fs')
const path = require('path')
const { build, LEGEND } = require('./lib/diagram.cjs')
const OUT = process.argv[2]
const C = (id, label, attrs, ops, extra = {}) => ({ id, kind: 'class', label, attrs, ops, ...extra })
const E = (from, to, kind, label, tail, head, extra = {}) => ({ from, to, kind, label, tail, head, ...extra })

const spec = {
  id: 'CLS-01', name: 'Class diagram',
  title: 'Timar class diagram',
  subtitle: 'Domain classes from backend/src/db/schema.sql and the route handlers in backend/src/routes. Updated for the latest code: trips, bookings, photo surveys, notifications and stored images are built.',
  direction: 'DOWN',
  nodeSpacing: 36,
  layerSpacing: 60,
  nodes: [
    C('User', 'User', [
      '- id: int', '- fullName: string', '- email: string {unique, lowercase}', '- phone: string', '- passwordHash: string (bcrypt)',
      '- role: Role', '- emailVerified: boolean', '- profileComplete: boolean', '- bio: string', '- photo: string', '- notifySurveys, notifyTrips, notifyNews: boolean', '- createdAt: datetime',
    ], [
      '+ signUp(name, email, phone, password)', '+ verifyEmail(code)', '+ signInWithPassword(email, password)', '+ signInWithCode(email, code)',
      '+ resetPassword(email, code, password)', '+ setUpProfile(city, interests)', '+ editProfile(details)', '+ changePassword(current, new)', '+ signOut()', '+ adopted(): int', '+ bookSeats(trip, seats): TripBooking', '+ readNotifications(ids?)',
    ]),
    C('Role', 'Role', ['visitor', 'volunteer', 'company', 'coordinator', 'admin'], [], { stereo: 'enumeration', enum: true }),
    C('Visitor', 'Visitor', ['- city: string', '- interests: string[]'], ['+ adopt(quantity): Adoption', '+ askToVolunteer(area, days, boat, phone)', '+ switchToCompany(details)', '+ askForSurvey(plot, note): Survey']),
    C('Company', 'Company', ['- companyName: string', '- designation: string', '- industry: string', '- companySize: string'], ['+ adopt(quantity): Adoption', '+ askForSurvey(plot, note): Survey']),
    C('Volunteer', 'Volunteer', [], ['+ addStakePhoto(survey, stake, photo, note)', '+ submitSurvey(survey, notes)', '+ hours(): VolunteerRecord']),
    C('Coordinator', 'FieldCoordinator', [], [
      '+ markPaid(adoption)', '+ rejectProof(adoption, reason)', '+ assignPlot(adoption, plot, note)', '+ reviewVolunteer(request, decision)',
      '+ managePlots()', '+ manageContent()', '+ uploadPhoto(data): url',
      '+ assignSurvey(plot, volunteer, dueOn)', '+ verifySurvey(survey)', '+ returnSurvey(survey, reason)',
      '+ acceptRequest(survey, volunteer, dueOn)', '+ declineRequest(survey, reason)',
      '+ manageTrips()', '+ markBookingPaid(booking)', '+ markAttended(booking)',
    ]),
    C('Admin', 'Admin', [], ['+ changeRole(user, role)']),
    C('OtpCode', 'OtpCode', ['- id: int', '- purpose: verify | login | reset', '- codeHash: string (HMAC)', '- attempts: int', '- expiresAt: datetime', '- used: boolean'], ['+ issue(user, purpose)', '+ consume(code): error | null']),
    C('Session', 'Session', ['- sub: userId', '- expiresIn: 7 days', '- cookie: timar_session (httpOnly)'], ['+ start(user)', '+ readUserId(request)', '+ clear()'], { stereo: 'JWT' }),
    C('VolunteerApplication', 'VolunteerApplication', ['- id: int', '- status: pending | approved | declined', '- area: string', '- days: string[]', '- boat: string', '- emergencyPhone: string'], ['+ approve()', '+ decline()']),
    C('Adoption', 'Adoption', [
      '- id: int', '- reference: string (TMR-xxxx)', '- quantity: int (5 to 10,000, in fives)', '- amountPkr: int (300 each)', '- status: pending | paid | refunded', '- paidBy: transfer | card',
      '- plotCode: string', '- plotNote: string', '- transactionId: string', '- receipt: Image name', '- proofSentAt: datetime', '- rejectedNote: string', '- stripeSession: string',
    ], ['+ place(quantity)', '+ cancel()', '+ sendProof(transactionId, receipt)', '+ startCheckout(): url', '+ confirmCheckout(session)', '+ markPaid()', '+ rejectProof(reason)', '+ assignPlot(plot, note)']),
    C('Plot', 'Plot', ['- id: int', '- code: string (like KD-014)', '- site: string', '- location: string', '- species: string', '- plantedOn: date', '- seedlings: int', '- lat, lng: double', '- boundary: [lat, lng][]'],
      ['+ nextCode(site): string', '+ create()', '+ update()', '+ delete()', '+ status(): new | review | checked | returned']),
    C('Survey', 'Survey', ['- id: int', '- title: string', '- dueOn: date', '- instructions: string', '- status: requested | declined | assigned |', '    submitted | returned | verified', '- photos: StakePhoto[] (stakes 1 to 4)', '- notes: string', '- reviewNote: string', '- requestNote, responseNote: string', '- submittedAt, checkedAt: datetime'],
      ['+ request(plot, note)', '+ accept(volunteer, dueOn)', '+ decline(reason)', '+ addStakePhoto(stake, photo, note)', '+ submit(notes)', '+ verify()', '+ return(reason)', '+ overdue(): boolean']),
    C('StakePhoto', 'StakePhoto', ['- src: string', '- stake: int (1 to 4)', '- note: string'], [], { stereo: 'value' }),
    C('Trip', 'Trip', ['- id: int', '- title: string', '- kind: drive | safari | visit', '- tripDate: date', '- leavesAt: string (HH:MM)', '- departsFrom: string', '- seats: int', '- pricePkr: int', '- hours: number (0.5 to 24)', '- summary: string', '- status: open | closed | cancelled'], ['+ seatsLeft(): int', '+ create()', '+ update()', '+ cancel()', '+ delete()']),
    C('TripBooking', 'TripBooking', ['- id: int', '- reference: string (TRB-xxxx)', '- seats: int (1 to 60)', '- amountPkr: int', '- status: pending | paid | cancelled', '- paidBy: transfer | card | free', '- transactionId: string', '- receipt: Image name', '- proofSentAt: datetime', '- stripeSession: string', '- attended: boolean'],
      ['+ book(trip, seats)', '+ cancel()', '+ sendProof(transactionId, receipt)', '+ startCheckout(): url', '+ confirmCheckout(session)', '+ markPaid()', '+ markAttended(attended)']),
    C('Notification', 'Notification', ['- id: int', '- title: string', '- body: string', '- link: string (dashboard tab)', '- readAt: datetime', '- createdAt: datetime'], ['+ notify(users, note)', '+ notifyStaff(note)', '+ markRead()']),
    C('Image', 'Image', ['- name: string (uuid.png | .jpg | .webp)', '- data: bytes', '- private: boolean'], ['+ save(data): name', '+ send(name)']),
    C('VolunteerRecord', 'VolunteerRecord', ['- hours, tripHours, surveyHours: number', '- trips, surveys, plots: int', '- byMonth: int[12]', '- entries: Entry[]'], ['+ of(volunteer): VolunteerRecord'], { stereo: 'computed' }),
    C('Drive', 'Drive', ['- id: int', '- title: string', '- driveDate: date', '- startTime, endTime: string', '- site: string', '- departedFrom: string', '- people: int', '- saplings: int', '- summary: string', '- photos: Photo[]', '- published: boolean'], ['+ create()', '+ update()', '+ delete()']),
    C('Article', 'Article', ['- id: int', '- slug: string {unique}', '- kind: article | awareness', '- title: string', '- summary: string', '- body: string', '- cover: string', '- published: boolean', '- publishedAt: datetime'], ['+ create()', '+ update()', '+ delete()', '+ uniqueSlug(title): string', '+ minutesToRead(): int']),
    C('Photo', 'Photo', ['- src: string', '- caption: string', '- time: string'], [], { stereo: 'value' }),
    C('Mailer', 'Mailer', [], ['+ sendCodeEmail(to, code, purpose)', '+ sendNoticeEmail(to, subject, lines)'], { stereo: 'service' }),
    C('Stripe', 'StripeCheckout', [], ['+ createCheckout(name, amountPkr, metadata): session', '+ getCheckout(id): session'], { stereo: 'service' }),
  ],
  edges: [
    E('Role', 'User', 'depend', null, null, null),
    E('Visitor', 'User', 'inherit'),
    E('Company', 'User', 'inherit'),
    E('Volunteer', 'User', 'inherit'),
    E('Coordinator', 'User', 'inherit'),
    E('Admin', 'Coordinator', 'inherit'),
    E('User', 'OtpCode', 'compose', 'receives', '1', '0..*'),
    E('Session', 'User', 'nav', 'signs in', '0..*', '1'),
    E('User', 'VolunteerApplication', 'compose', 'files', '1', '0..*'),
    E('User', 'Adoption', 'compose', 'places', '1', '0..*'),
    E('Plot', 'Adoption', 'aggregate', 'planted in', '0..1', '0..*'),
    E('Plot', 'Survey', 'compose', 'has', '1', '0..*'),
    E('Volunteer', 'Survey', 'assoc', 'assigned', '0..1', '0..*'),
    E('User', 'Survey', 'assoc', 'requests', '0..1', '0..*'),
    E('Survey', 'StakePhoto', 'compose', 'holds', '1', '0..4'),
    E('User', 'TripBooking', 'assoc', 'books', '1', '0..*'),
    E('Trip', 'TripBooking', 'compose', 'has', '1', '0..*'),
    E('User', 'Notification', 'compose', 'receives', '1', '0..*'),
    E('Adoption', 'Image', 'assoc', 'receipt', '0..*', '0..1'),
    E('TripBooking', 'Image', 'assoc', 'receipt', '0..*', '0..1'),
    E('Volunteer', 'VolunteerRecord', 'depend', 'has'),
    E('TripBooking', 'Stripe', 'depend', 'uses'),
    E('Survey', 'Notification', 'depend', 'creates'),
    E('Drive', 'Photo', 'compose', 'shows', '1', '0..24'),
    E('Coordinator', 'Drive', 'depend', 'manages'),
    E('Coordinator', 'Article', 'depend', 'manages'),
    E('Coordinator', 'Plot', 'depend', 'manages'),
    E('OtpCode', 'Mailer', 'depend', 'uses'),
    E('Adoption', 'Mailer', 'depend', 'uses'),
    E('Adoption', 'Stripe', 'depend', 'uses'),
  ],
  legend: [
    ['shape=line;html=1;', 40, 2, 'Hollow triangle: generalisation (is a kind of)'],
    ['shape=line;html=1;', 40, 2, 'Filled diamond: composition; hollow diamond: aggregation; numbers: multiplicity'],
    ['shape=line;html=1;dashed=1;', 40, 2, 'Dashed arrow: dependency (uses or manages)'],
  ],
}

;(async () => {
  fs.writeFileSync(path.join(OUT, 'CLS-01-class-diagram.drawio'), await build(spec))
  console.log('wrote class diagram')
})()
