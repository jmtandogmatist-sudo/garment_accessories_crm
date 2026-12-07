#!/usr/bin/env bash
# Zero-dependency atomic CI/CD deploy script (works even without GitHub Actions hosted runners).
# Usage: bash scripts/release-deploy.sh <ssh-alias> [git-ref]
# Example: bash scripts/release-deploy.sh garment-crm-cloud main
# For 2GB RAM hosts (e.g. garment-crm-hk), ensure 2G swap is active or build on a 4GB host first.
set -euo pipefail

TARGET="${1:?Usage: release-deploy.sh <ssh-alias> [git-ref]}"
REF="${2:-HEAD}"
SYSTEM_DIR=$(cd "$(dirname "$0")/.." && pwd -P)
cd "$SYSTEM_DIR"

SHORT_SHA=$(git rev-parse --short "$REF")
echo "[release-deploy] Running local quality gates for ${REF} (${SHORT_SHA})..."
npm run lint
npx tsc --noEmit
npm run test:unit

TMP_SRC="/tmp/garment-crm-src-${SHORT_SHA}.tar.gz"
git archive --format=tar.gz -o "$TMP_SRC" "$REF"
trap 'rm -f "$TMP_SRC"' EXIT

echo "[release-deploy] Building & deploying to ${TARGET}..."
scp -o BatchMode=yes "$TMP_SRC" "${TARGET}:${TMP_SRC}"

ssh -o BatchMode=yes "$TARGET" "bash -s '$SHORT_SHA'" <<'REMOTE'
set -euo pipefail
SHA="$1"
STAMP=$(date +%Y%m%d-%H%M%S)
REL="/opt/garment-crm-releases/${STAMP}-${SHA}"
CUR="/opt/garment-crm-current"
PREV=$(readlink -f "$CUR" 2>/dev/null || true)

echo "[remote] Taking pre-deploy backup..."
sudo systemctl start garment-crm-backup.service || true

mkdir -p "$REL"
tar -xzf "/tmp/garment-crm-src-${SHA}.tar.gz" -C "$REL"
rm -f "/tmp/garment-crm-src-${SHA}.tar.gz"

cd "$REL"
npm ci --no-audit --no-fund
npx prisma generate
SESSION_SECRET=build-placeholder-0123456789abcdef0123456789abcdef npm run build

DATABASE_URL="$(node --env-file=/etc/garment-crm/prod.env -p 'process.env.DATABASE_URL')" npx prisma migrate deploy
if [[ -f scripts/normalize-products.ts ]]; then
  node --env-file=/etc/garment-crm/prod.env --import tsx scripts/normalize-products.ts
fi

rollback() {
  echo "[remote] Deploy failed! Rolling back to ${PREV:-none}..." >&2
  if [[ -n "$PREV" && -d "$PREV" ]]; then
    sudo ln -sfn "$PREV" "$CUR"
    sudo systemctl restart garment-crm
  fi
}
trap rollback ERR

sudo ln -sfn "$REL" "$CUR"
sudo systemctl restart garment-crm
for _ in {1..25}; do
  if curl -fsS --max-time 3 http://127.0.0.1:3000/api/health | grep -q '"status":"ok"'; then
    trap - ERR
    echo "[remote] Deploy OK: $REL"
    exit 0
  fi
  sleep 1
done
echo "[remote] Health check timeout" >&2
exit 1
REMOTE
