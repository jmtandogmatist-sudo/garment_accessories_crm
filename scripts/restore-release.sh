#!/usr/bin/env bash
# Restore into a new, empty PostgreSQL database and a new attachment directory.
set -euo pipefail
umask 077
: "${PGDATABASE:?Set the empty target database name}"
: "${UPLOAD_DIR:?Set the new attachment directory}"
backup=${1:?Usage: restore-release.sh BACKUP_DIRECTORY}
if [[ -e $UPLOAD_DIR ]]; then
  printf '%s\n' "Target attachment directory already exists" >&2
  exit 1
fi
if [[ $(psql -X -Atqc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'") != 0 ]]; then
  printf '%s\n' "Target database already has public tables" >&2
  exit 1
fi
test -s "$backup/database.dump"
tar -tzf "$backup/uploads.tar.gz" >/dev/null
pg_restore --exit-on-error --single-transaction --no-owner --no-acl --dbname="$PGDATABASE" "$backup/database.dump"
mkdir -m 700 "$UPLOAD_DIR"
tar -xzf "$backup/uploads.tar.gz" -C "$UPLOAD_DIR"
