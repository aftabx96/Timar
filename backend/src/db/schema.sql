-- Timar database: twelve tables.
-- Runs every time the server starts. IF NOT EXISTS means existing tables and data are left alone.

-- Everyone who signs up. Profile answers from the setup screen live here too.
CREATE TABLE IF NOT EXISTS users (
  id              serial PRIMARY KEY,
  full_name       text NOT NULL,
  email           text NOT NULL UNIQUE,  -- always saved in lowercase
  phone           text NOT NULL,
  password_hash   text NOT NULL,
  role            text NOT NULL DEFAULT 'visitor', -- visitor, volunteer, company, coordinator or admin
  email_verified  boolean NOT NULL DEFAULT false,
  profile_complete boolean NOT NULL DEFAULT false,
  bio             text NOT NULL DEFAULT '',
  photo           text,
  city            text,      -- visitors
  interests       text[] NOT NULL DEFAULT '{}',
  company_name    text,      -- company accounts
  designation     text,
  industry        text,
  company_size    text,
  notify_surveys  boolean NOT NULL DEFAULT true,
  notify_trips    boolean NOT NULL DEFAULT true,
  notify_news     boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- The 6 digit codes sent by email for sign up, sign in and password reset.
-- Only a hash of the code is stored.
CREATE TABLE IF NOT EXISTS otp_codes (
  id          serial PRIMARY KEY,
  user_id     int NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose     text NOT NULL,  -- verify, login or reset
  code_hash   text NOT NULL,
  attempts    int  NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL,
  used        boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- People who asked to volunteer. Saltwater Marina approves or declines them.
CREATE TABLE IF NOT EXISTS volunteer_applications (
  id              serial PRIMARY KEY,
  user_id         int NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status          text NOT NULL DEFAULT 'pending', -- pending, approved or declined
  area            text,
  days            text[] NOT NULL DEFAULT '{}',
  boat            text,
  emergency_phone text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Past plantation drives shown in the Journal.
CREATE TABLE IF NOT EXISTS drives (
  id            serial PRIMARY KEY,
  title         text NOT NULL,
  drive_date    date NOT NULL,
  start_time    text,
  end_time      text,
  site          text NOT NULL,
  departed_from text NOT NULL DEFAULT 'Rehri Goth',
  people        int,
  saplings      int,
  summary       text NOT NULL DEFAULT '',
  photos        jsonb NOT NULL DEFAULT '[]', -- list of { src, caption, time }; the first one is the cover
  published     boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Articles and awareness posts shown in the Journal.
CREATE TABLE IF NOT EXISTS articles (
  id           serial PRIMARY KEY,
  slug         text NOT NULL UNIQUE, -- the part of the address after /journal/
  kind         text NOT NULL DEFAULT 'article', -- article or awareness
  title        text NOT NULL,
  summary      text NOT NULL DEFAULT '',
  body         text NOT NULL DEFAULT '',
  cover        text,
  published    boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Mangroves a user has paid for. A visitor with at least one paid row is an adopter.
CREATE TABLE IF NOT EXISTS adoptions (
  id          serial PRIMARY KEY,
  user_id     int NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  quantity    int NOT NULL,
  amount_pkr  int NOT NULL,
  plot_code   text, -- filled in once the saplings are planted in a plot
  status      text NOT NULL DEFAULT 'pending', -- pending, paid or refunded
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Plantation plots. Each plot has marked stakes that are photographed at every survey visit.
CREATE TABLE IF NOT EXISTS plots (
  id          serial PRIMARY KEY,
  code        text NOT NULL UNIQUE, -- like KD-014: site letters and a number
  site        text NOT NULL,        -- Kaderu Island, Buddo Island ...
  location    text NOT NULL DEFAULT '', -- where on the site, like north shore
  species     text NOT NULL DEFAULT 'Avicennia marina',
  planted_on  date NOT NULL,
  seedlings   int  NOT NULL DEFAULT 0,
  lat         double precision,
  lng         double precision,
  boundary    jsonb,                -- the plot's outline as a list of [lat, lng] points, drawn on the map
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- added after the table was first created, so older databases get the column too
ALTER TABLE plots ADD COLUMN IF NOT EXISTS boundary jsonb;

-- Trips people can book: plantation drives, Mangrove Safaris and school visits.
CREATE TABLE IF NOT EXISTS trips (
  id            serial PRIMARY KEY,
  title         text NOT NULL,
  kind          text NOT NULL DEFAULT 'drive', -- drive, safari or visit
  trip_date     date NOT NULL,
  leaves_at     text NOT NULL DEFAULT '07:00',
  departs_from  text NOT NULL DEFAULT 'Rehri Goth jetty',
  seats         int  NOT NULL,                 -- how many people fit
  price_pkr     int  NOT NULL DEFAULT 0,       -- per person
  summary       text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'open',  -- open, closed or cancelled
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Seats a user booked on a trip. Payment is confirmed by Saltwater Marina, like adoptions.
CREATE TABLE IF NOT EXISTS trip_bookings (
  id          serial PRIMARY KEY,
  trip_id     int NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  user_id     int NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  seats       int NOT NULL,
  amount_pkr  int NOT NULL,
  status      text NOT NULL DEFAULT 'pending', -- pending, paid or cancelled
  attended    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Photo surveys of a plot. Saltwater Marina assigns one to a volunteer, the volunteer uploads
-- the stake photos, and a coordinator verifies or returns them.
CREATE TABLE IF NOT EXISTS surveys (
  id            serial PRIMARY KEY,
  plot_id       int  NOT NULL REFERENCES plots (id) ON DELETE CASCADE,
  volunteer_id  int  REFERENCES users (id) ON DELETE SET NULL,
  title         text NOT NULL,                  -- like Month 6 photo survey
  due_on        date NOT NULL,
  instructions  text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'assigned', -- assigned, submitted, verified or returned
  photos        jsonb NOT NULL DEFAULT '[]',     -- list of { src, stake, note }
  notes         text NOT NULL DEFAULT '',        -- what the volunteer saw
  review_note   text NOT NULL DEFAULT '',        -- why it was returned
  submitted_at  timestamptz,
  checked_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- A plot belongs to one adopter. Their later adoptions can be planted in the same plot, so the
-- earlier "one adoption per plot" index is dropped; the API checks the plot's owner instead.
DROP INDEX IF EXISTS adoptions_one_per_plot;
ALTER TABLE adoptions ADD COLUMN IF NOT EXISTS plot_note text;
-- how a paid adoption was paid: 'transfer' (checked by staff) or 'card' (Stripe test mode)
ALTER TABLE adoptions ADD COLUMN IF NOT EXISTS paid_by text;
ALTER TABLE adoptions ADD COLUMN IF NOT EXISTS stripe_session text;
-- trip bookings are paid the same ways: 'transfer' marked by staff or 'card' through Stripe
ALTER TABLE trip_bookings ADD COLUMN IF NOT EXISTS paid_by text;
ALTER TABLE trip_bookings ADD COLUMN IF NOT EXISTS stripe_session text;
ALTER TABLE trip_bookings ADD COLUMN IF NOT EXISTS transaction_id text;
ALTER TABLE trip_bookings ADD COLUMN IF NOT EXISTS receipt text;          -- proof of a transfer: the name of a private row in images
ALTER TABLE trip_bookings ADD COLUMN IF NOT EXISTS proof_sent_at timestamptz;      -- what staff told the adopter about where it was planted

-- proof of payment an adopter sends after their bank or JazzCash transfer; staff check it
ALTER TABLE adoptions ADD COLUMN IF NOT EXISTS transaction_id text;
ALTER TABLE adoptions ADD COLUMN IF NOT EXISTS receipt text;         -- the name of a private row in images
ALTER TABLE adoptions ADD COLUMN IF NOT EXISTS proof_sent_at timestamptz;
ALTER TABLE adoptions ADD COLUMN IF NOT EXISTS rejected_note text;   -- why staff did not accept the last proof

-- Adopters can ask for a photo survey of their plot. A request is a survey row with status
-- 'requested' (no volunteer yet); staff assign a volunteer (it becomes 'assigned') or decline it.
ALTER TABLE surveys ADD COLUMN IF NOT EXISTS requested_by int REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE surveys ADD COLUMN IF NOT EXISTS request_note text NOT NULL DEFAULT '';   -- what the adopter wants to see
ALTER TABLE surveys ADD COLUMN IF NOT EXISTS response_note text NOT NULL DEFAULT '';  -- staff's reply to the adopter

-- The bell in every dashboard: one row per person per event.
CREATE TABLE IF NOT EXISTS notifications (
  id          serial PRIMARY KEY,
  user_id     int  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title       text NOT NULL,
  body        text NOT NULL DEFAULT '',
  link        text NOT NULL DEFAULT '',   -- the dashboard section it opens, like payments or surveys
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_by_user ON notifications (user_id, created_at DESC);

-- how long a trip takes, counted as volunteer hours for crew marked as there
ALTER TABLE trips ADD COLUMN IF NOT EXISTS hours numeric(4,1) NOT NULL DEFAULT 4;

-- Every uploaded picture: drive, article and survey photos (served at /uploads/<name>) and payment
-- receipts (private: only sent to their owner and to staff). Kept here rather than on the server's
-- disk, because a free host wipes its disk on every restart.
CREATE TABLE IF NOT EXISTS images (
  name        text PRIMARY KEY,               -- random id plus .jpg, .png or .webp
  data        bytea NOT NULL,
  private     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
