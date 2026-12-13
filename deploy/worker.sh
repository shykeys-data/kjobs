#!/bin/bash
# Importer, alerts, social posts and daily cleanup. Run from the live release by bootstrap.sh.
TARGET="${1:-production}"
case "$TARGET" in
  production) ROOT=kjobs;         LOG=/home/kjobs/deploy/worker.log ;;
  staging)    ROOT=kjobs-staging; LOG=/home/kjobs/deploy-staging/worker.log ;;
  *) exit 2 ;;
esac
BASE=/home/kjobs/$ROOT
# Release layout (current + shared/.env) or the old in-place checkout.
if [ -L "$BASE/current" ]; then DIR="$BASE/current"; ENVF="$BASE/shared/.env"; else DIR="$BASE"; ENVF="$BASE/.env"; fi
ACTIVATE=$(ls -d /home/kjobs/nodevenv/$ROOT/*/bin/activate 2>/dev/null | sort -V | tail -1)
[ -n "$ACTIVATE" ] || exit 0
grep -qE '^DATABASE_URL=mysql://' "$ENVF" 2>/dev/null || exit 0
# shellcheck disable=SC1090
source "$ACTIVATE"
cd "$DIR" && exec node apps/server/dist/worker.js >> "$LOG" 2>&1
