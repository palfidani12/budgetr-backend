#!/bin/bash
# Takes a database backup into backups/ (run from anywhere; the db container must be running).
#   scripts/backup.sh          one backup per day: auto-YYYY-MM-DD.dump, keeping the newest 14
#   scripts/backup.sh --now    an extra backup right now: manual-YYYY-MM-DD-HHMM.dump, never pruned
# Restore with: docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < backups/<file>
cd "$(dirname "$0")/.." || exit 1
mkdir -p backups
KEEP=14

if [ "$1" = "--now" ]; then
  file="backups/manual-$(date +%Y-%m-%d-%H%M).dump"
else
  file="backups/auto-$(date +%Y-%m-%d).dump"
  [ -s "$file" ] && exit 0 # already backed up today
fi

# Write to a temp file first, so a failed dump never replaces a good one
if docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$file.tmp" && [ -s "$file.tmp" ]; then
  mv "$file.tmp" "$file"
  echo "Backed up the database to $file"
else
  rm -f "$file.tmp"
  echo "Backup failed; the app still starts." >&2
  exit 1
fi

# Daily backups beyond the newest $KEEP are removed; manual ones are kept
ls -1t backups/auto-*.dump 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r old; do rm -f "$old"; done
