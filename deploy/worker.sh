#!/bin/bash
# Run by cron every 5 minutes: imports, alerts, social posts, daily cleanup.
ACTIVATE=$(ls -d /home/kjobs/nodevenv/kjobs/*/bin/activate 2>/dev/null | sort -V | tail -1)
[ -n "$ACTIVATE" ] || exit 0
grep -qE '^DATABASE_URL=mysql://' /home/kjobs/kjobs/.env 2>/dev/null || exit 0
# shellcheck disable=SC1090
source "$ACTIVATE"
cd /home/kjobs/kjobs && exec node apps/server/dist/worker.js >> /home/kjobs/deploy/worker.log 2>&1
