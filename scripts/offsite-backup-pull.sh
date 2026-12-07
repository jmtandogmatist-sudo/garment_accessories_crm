#!/usr/bin/env bash
# Pull-based encrypted offsite backup sync over SSH (ransomware-resilient: primary cannot delete vault copies).
set -euo pipefail
umask 077

: "${OFFSITE_SSH_TARGET:?Set OFFSITE_SSH_TARGET (e.g. admin@47.82.91.148)}"
: "${OFFSITE_REMOTE_DIR:?Set OFFSITE_REMOTE_DIR (e.g. /var/backups/garment-crm/local)}"
OFFSITE_LOCAL_DIR="${OFFSITE_LOCAL_DIR:-/var/backups/garment-crm/from-primary}"
OFFSITE_RETENTION_DAYS="${OFFSITE_RETENTION_DAYS:-30}"
OFFSITE_SSH_KEY="${OFFSITE_SSH_KEY:-$HOME/.ssh/garment_backup_pull}"
OFFSITE_KNOWN_HOSTS="${OFFSITE_KNOWN_HOSTS:-$HOME/.ssh/known_hosts}"

mkdir -p "$OFFSITE_LOCAL_DIR"
exec 9>"$OFFSITE_LOCAL_DIR/.pull.lock"
flock -n 9

SSH_CMD="ssh -i $OFFSITE_SSH_KEY -o BatchMode=yes -o IdentitiesOnly=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$OFFSITE_KNOWN_HOSTS"

rsync -az --partial \
  --exclude='.backup.lock' \
  --exclude='.garment-backup.*' \
  -e "$SSH_CMD" \
  "${OFFSITE_SSH_TARGET}:${OFFSITE_REMOTE_DIR%/}/" \
  "${OFFSITE_LOCAL_DIR%/}/"

LATEST_DIR=$(find "$OFFSITE_LOCAL_DIR" -mindepth 1 -maxdepth 1 -type d -name 'garment-*' | sort | tail -n 1)
if [[ -z "$LATEST_DIR" ]]; then
  printf '[offsite-pull] ERROR: no backup directories found after sync\n' >&2
  exit 1
fi
if [[ -f "$LATEST_DIR/SHA256SUMS" ]]; then
  (cd "$LATEST_DIR" && sha256sum -c SHA256SUMS >/dev/null)
fi
ln -sfn "$(basename "$LATEST_DIR")" "$OFFSITE_LOCAL_DIR/latest"

# Optional OSS offsite mirror hook
if [[ -n "${OSS_BACKUP_URI:-}" ]] && command -v ossutil >/dev/null 2>&1; then
  ossutil cp -r -u "$LATEST_DIR" "${OSS_BACKUP_URI%/}/$(basename "$LATEST_DIR")/"
fi

# Retention pruning (keep at least 7 snapshots)
mapfile -t OLD_BACKUPS < <(
  find "$OFFSITE_LOCAL_DIR" -mindepth 1 -maxdepth 1 -type d -name 'garment-*' -mtime "+${OFFSITE_RETENTION_DAYS}" | sort
)
TOTAL_BACKUPS=$(find "$OFFSITE_LOCAL_DIR" -mindepth 1 -maxdepth 1 -type d -name 'garment-*' | wc -l)
for dir in "${OLD_BACKUPS[@]}"; do
  if (( TOTAL_BACKUPS <= 7 )); then
    break
  fi
  rm -rf -- "$dir"
  TOTAL_BACKUPS=$((TOTAL_BACKUPS - 1))
done

printf '[%s] offsite-pull OK: %s\n' "$(date '+%F %T')" "$LATEST_DIR"
