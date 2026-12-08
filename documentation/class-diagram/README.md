# Timar class diagram

`CLS-01-class-diagram.drawio` (editable) and `.png`. The attributes are the columns in `backend/src/db/schema.sql`; the operations are the route handlers and helpers in `backend/src/routes` and `backend/src/lib`. Updated on 8 December 2026 for the latest code.

- `User` holds every account. `Visitor`, `Company`, `Volunteer`, `FieldCoordinator` and `Admin` are its kinds (the `role` column); `Admin` can do everything a coordinator can, plus change roles.
- An adopter is not a separate class: it is a visitor or company whose paid adoptions add up to more than zero (`User.adopted()`).
- `Trip`, `TripBooking` and `Survey` are now built, with the payment and proof fields on bookings and the request fields on surveys. `StakePhoto` is one photo per marked stake.
- `Notification` (the bell) and `Image` (photos and receipts stored in the database) are new tables.
- `VolunteerRecord` is computed by `lib/hours.js` from attended trips and verified surveys; it is not a table.
- `Session` is a signed JWT in a cookie, not a table. `Mailer` and `StripeCheckout` are services.

Generated from `../diagram-generator/classes.cjs`.
