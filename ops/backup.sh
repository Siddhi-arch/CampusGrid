#!/bin/sh
# Run from the repository root on the Compose host. Keep the volume private.
set -eu
umask 077
dir="${BACKUP_DIR:-.local/backups}"
mkdir -p "$dir"
name="$dir/campusgrid-$(date -u +%Y%m%dT%H%M%SZ).dump"
test ! -e "$name"
docker compose exec -T postgres pg_dump -U campus -d campus -Fc --no-owner --exclude-table-data=sessions --exclude-table-data=access_links > "$name.part"
docker compose exec -T postgres pg_restore -l < "$name.part" >/dev/null
mv "$name.part" "$name"
echo "$name"
