#!/bin/sh
# Always create a new scratch database. Refuse to reuse an existing one.
set -eu
test -s "$1"
target="campusgrid_check_$(date -u +%Y%m%d%H%M%S)_$$"
run_pg() { docker compose exec -T postgres "$@"; }
run_pg createdb -U campus "$target"
trap 'run_pg dropdb -U campus "$target"' EXIT
run_pg pg_restore -U campus --exit-on-error --no-owner --no-privileges -d "$target" < "$1"
run_pg psql -U campus -d "$target" -v ON_ERROR_STOP=1 <<'SQL'
SELECT count(*) AS resources FROM resources;
SELECT count(*) AS bookings FROM bookings;
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM sessions) OR EXISTS(SELECT 1 FROM access_links) THEN
  RAISE EXCEPTION 'Unexpected live credentials in backup';
 END IF;
 IF EXISTS(SELECT 1 FROM bookings a JOIN bookings b ON a.rid=b.rid AND a.id<b.id
 AND a.status='confirmed' AND b.status='confirmed' AND a.starts<b.ends AND b.starts<a.ends)
 THEN RAISE EXCEPTION 'Overlapping bookings'; END IF;
END $$;
SQL
