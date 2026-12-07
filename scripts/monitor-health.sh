#!/usr/bin/env bash
# External health, TLS expiry, disk usage, and backup freshness monitor (with optional WeCom webhook alerting).
set -euo pipefail

MONITOR_BASE_URL="${MONITOR_BASE_URL:?Set MONITOR_BASE_URL (e.g. https://preview.yifanda.cc)}"
MONITOR_TLS_HOST="${MONITOR_TLS_HOST:-}"
MONITOR_BACKUP_DIR="${MONITOR_BACKUP_DIR:-}"
MONITOR_MAX_BACKUP_AGE_HOURS="${MONITOR_MAX_BACKUP_AGE_HOURS:-28}"
MONITOR_MIN_TLS_DAYS="${MONITOR_MIN_TLS_DAYS:-14}"
MONITOR_MAX_DISK_PCT="${MONITOR_MAX_DISK_PCT:-80}"
MONITOR_WEBHOOK_URL="${MONITOR_WEBHOOK_URL:-}"

FAILURES=()

# 1. /api/health
HEALTH_BODY=$(curl -fsS --max-time 10 "${MONITOR_BASE_URL%/}/api/health" 2>/dev/null || true)
if [[ "$HEALTH_BODY" != *'"status":"ok"'* || "$HEALTH_BODY" != *'"db":"connected"'* ]]; then
  FAILURES+=("health endpoint failed: ${HEALTH_BODY:-unreachable}")
fi

# 2. /website contains login entry
WEB_HTML=$(curl -fsSL --max-time 10 "${MONITOR_BASE_URL%/}/website" 2>/dev/null || true)
if [[ "$WEB_HTML" != *'/login'* ]]; then
  FAILURES+=("website missing /login backend entry")
fi

# 3. /login returns 200
LOGIN_CODE=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "${MONITOR_BASE_URL%/}/login" || echo "000")
if [[ "$LOGIN_CODE" != "200" ]]; then
  FAILURES+=("/login returned HTTP ${LOGIN_CODE}")
fi

# 4. TLS certificate remaining days
TLS_DAYS="n/a"
if [[ -n "$MONITOR_TLS_HOST" ]]; then
  END_DATE=$(echo | openssl s_client -servername "$MONITOR_TLS_HOST" -connect "${MONITOR_TLS_HOST}:443" 2>/dev/null \
    | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)
  if [[ -z "$END_DATE" ]]; then
    FAILURES+=("unable to read TLS cert for ${MONITOR_TLS_HOST}")
  else
    END_EPOCH=$(date -d "$END_DATE" +%s 2>/dev/null || echo 0)
    NOW_EPOCH=$(date +%s)
    TLS_DAYS=$(( (END_EPOCH - NOW_EPOCH) / 86400 ))
    if (( TLS_DAYS < MONITOR_MIN_TLS_DAYS )); then
      FAILURES+=("TLS cert for ${MONITOR_TLS_HOST} expires in ${TLS_DAYS} days")
    fi
  fi
fi

# 5. Offsite backup freshness
BACKUP_AGE_H="n/a"
if [[ -n "$MONITOR_BACKUP_DIR" && -d "$MONITOR_BACKUP_DIR" ]]; then
  LATEST=$(find "$MONITOR_BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name 'garment-*' | sort | tail -n 1)
  if [[ -z "$LATEST" ]]; then
    FAILURES+=("no offsite backup found in ${MONITOR_BACKUP_DIR}")
  else
    MTIME=$(stat -c %Y "$LATEST" 2>/dev/null || echo 0)
    BACKUP_AGE_H=$(( ($(date +%s) - MTIME) / 3600 ))
    if (( BACKUP_AGE_H > MONITOR_MAX_BACKUP_AGE_HOURS )); then
      FAILURES+=("latest backup $(basename "$LATEST") is ${BACKUP_AGE_H}h old (> ${MONITOR_MAX_BACKUP_AGE_HOURS}h)")
    fi
  fi
fi

# 6. Local disk usage
DISK_PCT=$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
if (( DISK_PCT > MONITOR_MAX_DISK_PCT )); then
  FAILURES+=("monitor host root disk usage ${DISK_PCT}% > ${MONITOR_MAX_DISK_PCT}%")
fi

if (( ${#FAILURES[@]} == 0 )); then
  printf '[%s] monitor OK url=%s tls_days=%s backup_age_h=%s disk_pct=%s%%\n' \
    "$(date '+%F %T')" "$MONITOR_BASE_URL" "$TLS_DAYS" "$BACKUP_AGE_H" "$DISK_PCT"
  exit 0
fi

MSG=$(printf '%s; ' "${FAILURES[@]}")
printf '[%s] monitor ALERT url=%s issues=%s\n' "$(date '+%F %T')" "$MONITOR_BASE_URL" "$MSG" >&2

if [[ -n "$MONITOR_WEBHOOK_URL" ]]; then
  PAYLOAD=$(python3 - "$MONITOR_BASE_URL" "$MSG" <<'PY'
import json, sys
print(json.dumps({
    "msgtype": "text",
    "text": {"content": f"[衣凡达系统告警]\n目标: {sys.argv[1]}\n异常: {sys.argv[2]}"}
}, ensure_ascii=False))
PY
)
  curl -fsS --max-time 8 -H 'Content-Type: application/json' -d "$PAYLOAD" "$MONITOR_WEBHOOK_URL" >/dev/null || true
fi

exit 1
