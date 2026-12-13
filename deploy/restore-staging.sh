#!/bin/bash
# Restore test: loads the newest production backup into the staging database.
# Proves the backups actually restore, and gives staging real data to test against.
# Run on demand: bootstrap.sh restore-staging staging
set -uo pipefail
H="${KJ_HOME:-/home/kjobs}"
ENVF=$H/kjobs-staging/shared/.env
SRC=$(ls -1t $H/backups/production/*.sql.gz 2>/dev/null | head -1)
LOG=$H/backups/restore.log
log() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }
[ -n "$SRC" ] || { log "no production backup yet"; exit 1; }
URL=$(grep -E '^DATABASE_URL=' "$ENVF" | head -1 | cut -d= -f2-)
re='^mysql://([^:]+):([^@]+)@([^:/]+)(:([0-9]+))?/([^?]+)'
[[ "$URL" =~ $re ]] || { log "staging has no DATABASE_URL"; exit 1; }
DBNAME=${BASH_REMATCH[6]}
[[ "$DBNAME" == *staging* ]] || { log "refusing: $DBNAME is not a staging database"; exit 1; }
umask 077
CNF=$(mktemp); trap 'rm -f "$CNF"' EXIT
printf '[client]\nuser=%s\npassword=%s\nhost=%s\nport=%s\n' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}" "${BASH_REMATCH[5]:-3306}" > "$CNF"
if gunzip -c "$SRC" | mysql --defaults-extra-file="$CNF" "$DBNAME"; then
  JOBS=$(mysql --defaults-extra-file="$CNF" -N -e "SELECT COUNT(*) FROM jobs" "$DBNAME")
  log "restored $(basename "$SRC") into $DBNAME: $JOBS jobs"
else
  log "restore of $(basename "$SRC") FAILED"
  exit 1
fi
