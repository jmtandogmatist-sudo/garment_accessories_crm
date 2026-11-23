#!/usr/bin/env bash
set -euo pipefail

# 每日 PostgreSQL 自动备份脚本（建议通过 crontab 每天 03:00 执行，保留 30 天）
# 示例 crontab: 0 3 * * * /path/to/system/scripts/backup-pg.sh >> /var/log/crm-backup.log 2>&1

BACKUP_DIR="${BACKUP_DIR:-/var/backups/garment-crm}"
CONTAINER_NAME="${PG_CONTAINER:-system-db-1}"
PG_USER="${POSTGRES_USER:-crm}"
PG_DB="${POSTGRES_DB:-garment_crm}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/${PG_DB}_${STAMP}.sql.gz"

echo "[$(date '+%F %T')] 开始备份数据库 ${PG_DB} -> ${OUT_FILE}"
docker exec "$CONTAINER_NAME" pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --clean --if-exists | gzip > "$OUT_FILE"

if [ ! -s "$OUT_FILE" ]; then
  echo "[$(date '+%F %T')] 错误：备份文件为空，已中止" >&2
  rm -f "$OUT_FILE"
  exit 1
fi

find "$BACKUP_DIR" -type f -name "${PG_DB}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
echo "[$(date '+%F %T')] 备份完成，大小 $(du -h "$OUT_FILE" | cut -f1)，已清理超过 ${RETENTION_DAYS} 天的旧备份"
