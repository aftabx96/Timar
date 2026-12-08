# What changed in the documentation (8 December 2026)

The first version was drawn from an older copy of the code. Everything was redone against the pulled repository.

What the new code adds or changes, and where it shows up:

- Trips and bookings are built (book seats, pay by transfer proof or card, cancel before the trip day, volunteers join free as crew, staff edit, cancel and tick attendance). Now SC-13, new SC-14, TC-21 to TC-24, and Trip/TripBooking in the class diagram.
- Photo surveys are built (assign, one photo per stake, submit, return, verify), plus survey requests from adopters (requested, declined). Now SC-12, SC-11 edges, TC-25 and TC-26.
- Notifications bell (new notifications table). New SC-15, TC-27, Notification class and API.
- Volunteer hours counted from attended trips and verified surveys, and a staff Volunteers list. TC-28, VolunteerRecord, Hours counter.
- Profile setup is visitor only; volunteering is asked for from the Volunteer tab and a company account is switched to from the For companies tab. SC-02 to SC-04, SC-06, SC-10, TC-06 and TC-14.
- Mangroves are adopted in fives (at least 5). SC-09, TC-08, TC-10, TC-12 and TC-13.
- Photos and receipts are stored in the database (images table) instead of folders. Component diagrams, Image class, TC-17.
- The public plot map names only company adopters. TC-29.
- Deployment on Vercel and new map tiles (Esri World Imagery) in CMP-01.

Still shown as planned (grey): refunds of adoptions, and the dashboard panels that read sample data (satellite alerts, plant health, community feed, cutting reports, impact report, audit log), plus the AI service.
