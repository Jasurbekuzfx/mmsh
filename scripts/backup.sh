#!/usr/bin/env bash
set -euo pipefail

# MMSH BOARD — PostgreSQL Automated Backup Script
BACKUP_DIR="${BACKUP_DIR:-./backups}"
CONTAINER_NAME="${CONTAINER_NAME:-mmsh_postgres}"
DB_USER="${POSTGRES_USER:-mmsh_user}"
DB_NAME="${POSTGRES_DB:-mmsh_board}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="$BACKUP_DIR/mmsh_board_${TIMESTAMP}.sql.gz"

echo "[MMSH BACKUP] Starting backup of $DB_NAME..."
docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" "$DB_NAME" | gzip > "$FILENAME"
echo "[MMSH BACKUP] Saved to $FILENAME"

# Clean old backups
find "$BACKUP_DIR" -name "mmsh_board_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete
echo "[MMSH BACKUP] Retention cleanup complete (${RETENTION_DAYS} days)."
