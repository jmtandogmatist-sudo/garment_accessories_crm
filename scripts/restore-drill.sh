#!/usr/bin/env bash
# Automated restore verification drill: restores the latest backup into a temporary UTF8 database and upload dir.
set -euo pipefail
umask 077

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd -P)
DRILL_BACKUP_DIR="${DRILL_BACKUP_DIR:-/var/backups/garment-crm/from-primary}"
PGHOST="${PGHOST:-/var/run/postgresql}"
PGUSER="${PGUSER:-admin}"
export PGHOST PGUSER

LATEST_DIR=$(find "$DRILL_BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name 'garment-*' | sort | tail -n 1)
if [[ -z "$LATEST_DIR" ]]; then
  printf '[restore-drill] ERROR: no backup directory found under %s\n' "$DRILL_BACKUP_DIR" >&2
  exit 1
fi

if [[ -f "$LATEST_DIR/SHA256SUMS" ]]; then
  (cd "$LATEST_DIR" && sha256sum -c SHA256SUMS >/dev/null)
fi

STAMP=$(date +%Y%m%d_%H%M%S)
DRILL_DB="crm_drill_${STAMP}_$$"
TMP_PARENT=$(mktemp -d "/tmp/crm-drill.XXXXXX")
DRILL_UPLOADS="$TMP_PARENT/uploads"

cleanup() {
  rm -rf -- "$TMP_PARENT" || true
  psql -X -d postgres -v ON_ERROR_STOP=0 -c "DROP DATABASE IF EXISTS \"$DRILL_DB\" WITH (FORCE);" >/dev/null 2>&1 || \
    dropdb --if-exists "$DRILL_DB" >/dev/null 2>&1 || true
}
trap cleanup EXIT

createdb --template=template0 --encoding=UTF8 --locale=C "$DRILL_DB"
PGDATABASE="$DRILL_DB" UPLOAD_DIR="$DRILL_UPLOADS" "$SCRIPT_DIR/restore-release.sh" "$LATEST_DIR"

SUMMARY=$(psql -X -d "$DRILL_DB" -Atc '
  SELECT format(
    '\''encoding=%s users=%s suppliers=%s series=%s published=%s orders=%s attachments=%s'\'',
    current_setting('\''server_encoding'\''),
    (SELECT count(*) FROM "User"),
    (SELECT count(*) FROM "Supplier"),
    (SELECT count(*) FROM "ProductSeries"),
    (SELECT count(*) FROM "PublishedContent"),
    (SELECT count(*) FROM "Order"),
    (SELECT count(*) FROM "Attachment")
  );
')

# Verify every Attachment record exists in the restored uploads directory
MISSING_FILES=0
while IFS= read -r store_key; do
  [[ -z "$store_key" ]] && continue
  if [[ ! -f "$DRILL_UPLOADS/$store_key" ]]; then
    printf '[restore-drill] MISSING attachment file: %s\n' "$store_key" >&2
    MISSING_FILES=$((MISSING_FILES + 1))
  fi
done < <(psql -X -d "$DRILL_DB" -Atc 'SELECT "storeKey" FROM "Attachment";')

if (( MISSING_FILES > 0 )); then
  printf '[restore-drill] FAIL: %d attachment files missing\n' "$MISSING_FILES" >&2
  exit 1
fi

USER_COUNT=$(psql -X -d "$DRILL_DB" -Atc 'SELECT count(*) FROM "User" WHERE active = true;')
if (( USER_COUNT < 1 )); then
  printf '[restore-drill] FAIL: restored database has no active users\n' >&2
  exit 1
fi

printf '[%s] restore-drill PASS backup=%s %s missing_files=0\n' "$(date '+%F %T')" "$(basename "$LATEST_DIR")" "$SUMMARY"
