CREATE TABLE IF NOT EXISTS users(
 id serial PRIMARY KEY, name text NOT NULL,email text UNIQUE NOT NULL,
 password text NOT NULL,role text NOT NULL DEFAULT 'student' CHECK(role IN ('student','faculty','admin'))
);
CREATE TABLE IF NOT EXISTS sessions(
 token text PRIMARY KEY, uid int NOT NULL REFERENCES users, expires timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE TABLE IF NOT EXISTS resources(
 id serial PRIMARY KEY,name text UNIQUE NOT NULL,category text NOT NULL,location text NOT NULL,
 capacity int NOT NULL CHECK(capacity>0),active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS bookings(
 id serial PRIMARY KEY,uid int NOT NULL REFERENCES users,rid int NOT NULL REFERENCES resources,
 starts timestamptz NOT NULL,ends timestamptz NOT NULL,
 status text NOT NULL CHECK(status IN ('confirmed','waiting','cancelled','expired')),
 checked timestamptz, ticket text UNIQUE, deadline timestamptz,
 CHECK(ends>starts),
 CONSTRAINT prevent_overlap EXCLUDE USING gist (
 int4range(rid,rid,'[]') WITH &&, tstzrange(starts,ends,'[)') WITH &&
 ) WHERE(status='confirmed')
);
CREATE INDEX IF NOT EXISTS queue ON bookings(rid,id) WHERE status='waiting';
CREATE INDEX IF NOT EXISTS history ON bookings(uid,starts);
CREATE UNIQUE INDEX IF NOT EXISTS single_request ON bookings(uid,rid,starts,ends) WHERE status IN ('confirmed','waiting');
CREATE TABLE IF NOT EXISTS booking_outbox(
 id bigserial PRIMARY KEY, recipient text NOT NULL, body text NOT NULL,
 attempts int NOT NULL DEFAULT 0, due timestamptz NOT NULL DEFAULT now(), sent timestamptz
);
CREATE INDEX IF NOT EXISTS pending_delivery ON booking_outbox(due,id)
 WHERE sent IS NULL AND attempts<6;
CREATE TABLE IF NOT EXISTS audit(
 id bigserial PRIMARY KEY, actor int REFERENCES users,action text NOT NULL,detail jsonb NOT NULL,created timestamptz DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS requested boolean NOT NULL DEFAULT false;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS restricted boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS supervisor int REFERENCES users;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'standard',
 ADD COLUMN IF NOT EXISTS series uuid;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='bookings'::regclass AND conname='booking_states') THEN
 ALTER TABLE bookings DROP CONSTRAINT bookings_status_check;
 ALTER TABLE bookings ADD CONSTRAINT booking_states CHECK(status IN ('confirmed','waiting','cancelled','expired','pending','rejected'));
 END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON bookings(uid,rid,starts,ends) WHERE status='pending';
ALTER TABLE users ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS access_links(
 uid int REFERENCES users ON DELETE CASCADE,
 kind text CHECK(kind IN ('verify','reset')),
 digest text UNIQUE NOT NULL,
 expires timestamptz NOT NULL DEFAULT now()+interval '20 minutes',
 PRIMARY KEY(uid,kind)
);
