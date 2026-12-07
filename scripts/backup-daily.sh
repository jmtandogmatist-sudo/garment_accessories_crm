#!/usr/bin/env bash
# Daily local backup (PostgreSQL custom dump + uploads tarball + SHA256SUMS + retention + optional OSS sync).
set -euo pipefail
umask 077

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd -P)
: "${PGDATABASE:?Set PGDATABASE}"
: "${UPLOAD_DIR:?Set UPLOAD_DIR}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/garment-crm/local}"
LOCAL_RETENTION_DAYS="${LOCAL_RETENTION_DAYS:-7}"

mkdir -p "$BACKUP_ROOT"
LOCK_FILE="$BACKUP_ROOT/.backup.lock"
exec 9>"$LOCK_FILE"
flock -n 9

DEST=$("$SCRIPT_DIR/backup-release.sh" "$BACKUP_ROOT")
(
  cd "$DEST"
  sha256sum database.dump database.contents uploads.tar.gz uploads.contents > SHA256SUMS
)
ln -sfn "$(basename "$DEST")" "$BACKUP_ROOT/latest"

# Optional Alibaba Cloud OSS upload hook (set OSS_BACKUP_URI=oss://bucket/prefix/ when ready)
if [[ -n "${OSS_BACKUP_URI:-}" ]]; then
  if command -v ossutil >/dev/null 2>&1; then
    ossutil cp -r -u "$DEST" "${OSS_BACKUP_URI%/}/$(basename "$DEST")/"
  else
    printf '[backup-daily] WARN: OSS_BACKUP_URI set but ossutil not installed\n' >&2
  fi
fi

# Prune expired backups while keeping at least the 3 newest snapshots
mapfile -t OLD_BACKUPS < <(
  find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name 'garment-*' -mtime "+${LOCAL_RETENTION_DAYS}" | sort
)
TOTAL_BACKUPS=$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name 'garment-*' | wc -l)
for dir in "${OLD_BACKUPS[@]}"; do
  if (( TOTAL_BACKUPS <= 3 )); then
    break
  fi
  rm -rf -- "$dir"
  TOTAL_BACKUPS=$((TOTAL_BACKUPS - 1))
done

printf '[%s] backup-daily OK: %s\n' "$(date '+%F %T')" "$DEST"
