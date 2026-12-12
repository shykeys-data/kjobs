#!/bin/bash
# Run by cron: imports, alerts, social posts, daily cleanup.
# Usage: worker.sh [production|staging]
TARGET="${1:-production}"
case "$TARGET" in
  production) ROOT=kjobs;         LOG=/home/kjobs/deploy/worker.log ;;
  staging)    ROOT=kjobs-staging; LOG=/home/kjobs/deploy-staging/worker.log ;;
  *) exit 2 ;;
esac
ACTIVATE=$(ls -d /home/kjobs/nodevenv/$ROOT/*/bin/activate 2>/dev/null | sort -V | tail -1)
[ -n "$ACTIVATE" ] || exit 0
grep -qE '^DATABASE_URL=mysql://' /home/kjobs/$ROOT/.env 2>/dev/null || exit 0
# shellcheck disable=SC1090
source "$ACTIVATE"
cd /home/kjobs/$ROOT && exec node apps/server/dist/worker.js >> "$LOG" 2>&1
