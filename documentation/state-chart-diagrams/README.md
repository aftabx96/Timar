# Timar state chart diagrams

Every diagram has an editable `.drawio` file (open it at app.diagrams.net or in draw.io desktop) and a `.png` export. Solid states are built in the current code; grey dashed states are panels that still show sample data. Transitions read `event [guard] / action`.

Like the SDS reference, the first five show the states each kind of user moves through (screens). The rest show the life of the main records, taken from the status columns in `backend/src/db/schema.sql` and the checks in `backend/src/routes`.

Updated on 8 December 2026 for the latest code.

| Diagram | Shows | Based on |
| --- | --- | --- |
| SC-01 | Visitor (not signed in): public pages, sign up, sign in, reset | `frontend/src/App.jsx`, `routes/auth.js` |
| SC-02 | Public user and adopter: setup, adopt, pay, my mangroves, survey request, trips, notifications | `SponsorDashboard.jsx`, `Adopt.jsx`, `MyPlots.jsx`, `routes/profile.js` |
| SC-03 | Volunteer: request from the Volunteer tab, photo surveys, trips as crew, hours | `VolunteerDashboard.jsx`, `Surveys.jsx`, `Hours.jsx`, `routes/surveys.js` |
| SC-04 | Company: switch from the For companies tab, adopt, plots, staff drives | `CompanyDashboard.jsx`, `CompanyApply.jsx` |
| SC-05 | Admin and field coordinator: dashboard tabs incl. Trips and Surveys | `AdminDashboard.jsx`, `components/admin/*` |
| SC-06 | User account (verified, profile, role) | `users` table |
| SC-07 | Sign in session (password, code, throttle, JWT) | `routes/auth.js`, `middleware/auth.js`, `lib/session.js` |
| SC-08 | Email code (one time code) | `otp_codes` table, `lib/otp.js` |
| SC-09 | Adoption (waiting, proof sent, paid, planted) | `adoptions` table, `routes/profile.js`, `routes/admin.js` |
| SC-10 | Volunteer request (incl. withdrawn on company switch) | `volunteer_applications` table |
| SC-11 | Plantation plot | `plots` table, `routes/plots.js` |
| SC-12 | Photo survey (requested, declined, assigned, submitted, returned, verified) | `surveys` table, `routes/surveys.js` |
| SC-13 | Trip booking (pending, proof, paid, attended, cancelled) | `trip_bookings` table, `routes/trips.js` |
| SC-14 | Trip (open, full, closed, cancelled) | `trips` table, `routes/trips.js` |
| SC-15 | Notification (unread, read) | `notifications` table, `lib/notify.js` |

The diagrams are generated from `../diagram-generator/states.cjs`; see that folder to redraw them.
