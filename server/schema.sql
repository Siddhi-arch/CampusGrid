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
CREATE TABLE IF NOT EXISTS audit(
 id bigserial PRIMARY KEY, actor int REFERENCES users,action text NOT NULL,detail jsonb NOT NULL,created timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mail(
 id serial PRIMARY KEY,recipient text NOT NULL,body text NOT NULL,attempts int DEFAULT 0,
 due timestamptz DEFAULT now(),sent timestamptz
);
