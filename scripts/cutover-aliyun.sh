#!/usr/bin/env bash
# One-time SQLite to PostgreSQL release for the existing Alibaba Cloud installation.
set -euo pipefail
umask 077

release=$(cd "$(dirname "$0")/.." && pwd -P)
old=/opt/garment-crm
uploads=/opt/garment-crm-data/uploads
nginx=/etc/nginx/conf.d/garment-crm.conf
overrides=/etc/systemd/system/garment-crm.service.d
override=$overrides/70-postgresql-release.conf
host=47.95.113.239
: "${CRM_CUTOVER_DATABASE:?Set the approved empty UTF8 target database}"
[[ $CRM_CUTOVER_DATABASE =~ ^[a-z_][a-z0-9_]*$ ]]
export PGDATABASE=$CRM_CUTOVER_DATABASE PGHOST=/var/run/postgresql PGUSER=admin
export DATABASE_URL="postgresql://admin@localhost/$PGDATABASE?host=$PGHOST"
export UPLOAD_DIR=$uploads
export PATH=/usr/bin:/bin

cd "$release"
test -s .next/BUILD_ID
test -s .env
python3 -c 'import psycopg'
sudo -n true
test ! -e "$override"
test "$(systemctl show garment-crm -p WorkingDirectory --value)" = "$old"
exec 9>"$HOME/garment-crm-releases/.cutover.lock"
flock -n 9
if [[ $(psql -X -Atqc 'SHOW server_encoding') != UTF8 ]]; then
  printf '%s\n' 'The cutover target must use UTF8 encoding.' >&2
  exit 1
fi
npm run db:migrate
if [[ $(psql -X -Atqc 'SELECT count(*) FROM "User";') != 0 ]]; then
  printf '%s\n' 'Target already contains data. Use a fresh validated target before retrying.' >&2
  exit 1
fi
backup=$(mktemp -d "$release/backups/cutover.XXXXXX")
sudo cat "$nginx" > "$backup/nginx.conf"
sudo systemctl cat garment-crm > "$backup/systemd.conf"

rollback_on_error() {
  status=$?
  trap - EXIT
  if ((status != 0)); then
    printf 'Cutover failed. Restoring the previous service and ingress. Recovery files: %s\n' "$backup" >&2
    sudo systemctl stop garment-crm || true
    if sudo test -e "$override"; then
      sudo mv "$override" "$backup/failed-systemd.conf" || true
    fi
    sudo systemctl daemon-reload || true
    sudo systemctl start garment-crm || true
    sudo install -m 644 "$backup/nginx.conf" "$nginx" || true
    sudo nginx -t && sudo systemctl reload nginx || true
  fi
  exit "$status"
}
trap rollback_on_error EXIT

python3 - "$backup" <<'PY'
from pathlib import Path
import re
import sys
directory = Path(sys.argv[1])
original = (directory / "nginx.conf").read_text()
matches = list(re.finditer(r"server_name\s+47\.95\.113\.239\s*;", original))
if len(matches) != 1:
    raise SystemExit("Unable to identify the existing public CRM server block")
position = matches[0].end()
freeze = '\n    if ($request_method !~ "^(GET|HEAD)$") { return 503; }'
(directory / "nginx-paused.conf").write_text(original[:position] + freeze + original[position:])
PY
sudo install -m 644 "$backup/nginx-paused.conf" "$nginx"
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl stop garment-crm

python3 - "$old/prisma/dev.db" "$backup/original.sqlite.db" <<'PY'
import sqlite3
import sys
from pathlib import Path
source = Path(sys.argv[1]).as_uri() + "?mode=ro"
with sqlite3.connect(source, uri=True) as live, sqlite3.connect(sys.argv[2]) as snapshot:
    live.backup(snapshot)
    assert snapshot.execute("PRAGMA quick_check").fetchone() == ("ok",)
PY
mkdir -p "$uploads"
tar -C "$uploads" -czf "$backup/original-uploads.tar.gz" .
tar -tzf "$backup/original-uploads.tar.gz" > "$backup/original-uploads.contents"
python3 scripts/import-sqlite-postgres.py "$backup/original.sqlite.db" | tee "$backup/imported-counts.json"
python3 scripts/import-sqlite-postgres.py --verify-only "$backup/original.sqlite.db" > "$backup/verified-counts.json"
node_modules/.bin/tsx scripts/import-public-catalog.ts
bash scripts/backup-release.sh "$backup" > "$backup/postgresql-backup-path"

sudo install -d -m 755 "$overrides"
sudo tee "$override" >/dev/null <<SYSTEMD
[Service]
WorkingDirectory=$release
Environment="DATABASE_URL=$DATABASE_URL"
Environment="UPLOAD_DIR=$uploads"
SYSTEMD
sudo systemctl daemon-reload
sudo systemctl start garment-crm

for attempt in {1..20}; do
  if curl -fsS --max-time 3 -o /dev/null http://127.0.0.1:3000/api/health; then
    break
  fi
  sleep 1
done
for path in /api/health /website /website/products /website/products/mesh-seam-tape /website/products/matte-decoration-film /website/products/placket-hot-melt /login; do
  curl -fsS --max-time 8 -o /dev/null "http://127.0.0.1:3000$path"
  curl -fsS --max-time 8 -o /dev/null -H "Host: $host" "http://127.0.0.1$path"
  printf '%s verified on the app and proxy\n' "$path"
done

sudo install -m 644 "$backup/nginx.conf" "$nginx"
sudo nginx -t
sudo systemctl reload nginx
trap - EXIT
printf 'Public writes enabled. Recovery files: %s\n' "$backup"
