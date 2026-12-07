#!/usr/bin/env bash
# Quiesce application writes for a database-and-attachments recovery point.
set -euo pipefail
umask 077
: "${PGDATABASE:?Set the PostgreSQL database name}"
: "${UPLOAD_DIR:?Set the directory containing uploaded files}"
root=${1:?Usage: backup-release.sh BACKUP_ROOT}
mkdir -p "$root"
work=$(mktemp -d "$root/.garment-backup.XXXXXX")
pg_dump --format=custom --no-owner --no-acl --file="$work/database.dump"
pg_restore --list "$work/database.dump" > "$work/database.contents"
if [[ -d $UPLOAD_DIR ]]; then
  tar -C "$UPLOAD_DIR" -czf "$work/uploads.tar.gz" .
else
  tar -czf "$work/uploads.tar.gz" --files-from /dev/null
fi
tar -tzf "$work/uploads.tar.gz" > "$work/uploads.contents"
suffix=${work##*.}
destination="$root/garment-$(date +%Y%m%d-%H%M%S)-$suffix"
mv "$work" "$destination"
printf '%s\n' "$destination"
