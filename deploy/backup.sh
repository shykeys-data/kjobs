#!/bin/bash
# Nightly database backup: gzip dump kept 14 days in /home/kjobs/backups/<target>
# (outside the website folders). JetBackup copies /home/kjobs off the server.
set -uo pipefail
TARGET="${1:-production}"
case "$TARGET" in production) ROOT=kjobs ;; staging) ROOT=kjobs-staging ;; *) exit 2 ;; esac
H="${KJ_HOME:-/home/kjobs}"
ENVF=$H/$ROOT/shared/.env
[ -f "$ENVF" ] || ENVF=$H/$ROOT/.env   # old in-place layout
OUT=$H/backups/$TARGET
mkdir -p "$OUT" && chmod 700 "$H/backups" "$OUT"
log() { echo "$(date -u +%FT%TZ) $*" >> "$OUT/backup.log"; }
URL=$(grep -E '^DATABASE_URL=' "$ENVF" 2>/dev/null | head -1 | cut -d= -f2-)
re='^mysql://([^:]+):([^@]+)@([^:/]+)(:([0-9]+))?/([^?]+)'
[[ "$URL" =~ $re ]] || { log "no usable DATABASE_URL"; exit 1; }
DBUSER=${BASH_REMATCH[1]}; DBPASS=${BASH_REMATCH[2]}; DBHOST=${BASH_REMATCH[3]}; DBPORT=${BASH_REMATCH[5]:-3306}; DBNAME=${BASH_REMATCH[6]}
umask 077
CNF=$(mktemp)
trap 'rm -f "$CNF"' EXIT
printf '[client]\nuser=%s\npassword=%s\nhost=%s\nport=%s\n' "$DBUSER" "$DBPASS" "$DBHOST" "$DBPORT" > "$CNF"
FILE="$OUT/$DBNAME-$(date -u +%Y%m%d-%H%M).sql.gz"
if mysqldump --defaults-extra-file="$CNF" --single-transaction --quick --no-tablespaces --routines "$DBNAME" | gzip -6 > "$FILE.part" \
   && gzip -t "$FILE.part" && [ "$(stat -c %s "$FILE.part")" -gt 1000 ]; then
  mv "$FILE.part" "$FILE"
  log "ok $(basename "$FILE") $(stat -c %s "$FILE") bytes"
else
  rm -f "$FILE.part"
  log "FAILED"
  exit 1
fi
find "$OUT" -name '*.sql.gz' -mtime +14 -delete
