#!/bin/bash
# Builds a release in its own folder and switches to it only when everything succeeded.
# Run by bootstrap.sh with: release.sh production|staging <mirror-git-dir>
#
#   /home/kjobs/<root>/app.cjs        startup file LiteSpeed runs (never changes)
#   /home/kjobs/<root>/current        -> releases/<time>-<commit>
#   /home/kjobs/<root>/releases/      the last 3 builds, for rollback
#   /home/kjobs/<root>/shared/.env    settings and secrets, linked into each release
#
# After switching it checks /api/health. If the site doesn't answer, it switches back.
set -uo pipefail
TARGET="$1"; MIRROR="$2"; H="${KJ_HOME:-/home/kjobs}"
case "$TARGET" in
  production) ROOT=kjobs;         STATE="$H/deploy";         BRANCH=production; URL_PUBLIC=https://korrectjobs.com;         CONNS=3 ;;
  staging)    ROOT=kjobs-staging; STATE="$H/deploy-staging"; BRANCH=staging;    URL_PUBLIC=https://staging.korrectjobs.com; CONNS=2 ;;
  *) exit 2 ;;
esac
BASE="$H/$ROOT"
mkdir -p "$STATE"
exec 9>"$STATE/.lock"
flock -n 9 || exit 0
log() { echo "$(date -u +%FT%TZ) $*" >> "$STATE/deploy.log"; }

WANT=$(git --git-dir="$MIRROR" rev-parse "$BRANCH") || exit 1
if [ "$TARGET" = production ]; then
  # Production follows what staging approved (deploy-staging/approved). A manual
  # "Release to production" run moves the production branch, and that wins until
  # the next approved commit.
  SEEN=$(cat "$STATE/production_branch_seen" 2>/dev/null || true)
  APPROVED=$(cat "$H/deploy-staging/approved" 2>/dev/null || true)
  if [ "$WANT" != "$SEEN" ]; then
    echo "$WANT" > "$STATE/production_branch_seen"
    echo "$WANT" > "$STATE/manual_pin"
  elif [ -n "$APPROVED" ] && [ "$APPROVED" != "$(cat "$STATE/manual_pin" 2>/dev/null)" ] && [ "$APPROVED" != "$(cat "$STATE/approved_seen" 2>/dev/null)" ]; then
    echo "$APPROVED" > "$STATE/approved_seen"
    rm -f "$STATE/manual_pin"
    WANT="$APPROVED"
  else
    WANT=$(cat "$STATE/deployed" 2>/dev/null || echo "$WANT")
  fi
fi
DONE=$(cat "$STATE/deployed" 2>/dev/null || true)
SETTINGS_WAITING=0
for KEYNAME in database_url smtp_url staff_invite; do [ -f "$STATE/$KEYNAME" ] && SETTINGS_WAITING=1; done
[ "$WANT" = "$DONE" ] && [ "$SETTINGS_WAITING" = 0 ] && [ -L "$BASE/current" ] && exit 0

ACTIVATE=$(ls -d "$H"/nodevenv/"$ROOT"/*/bin/activate 2>/dev/null | sort -V | tail -1)
[ -n "$ACTIVATE" ] || { log "no Node.js app with root '$ROOT' yet"; exit 1; }
set +u   # CloudLinux's activate script reads unset variables
# shellcheck disable=SC1090
source "$ACTIVATE"
set -u
mkdir -p "$BASE/shared" "$BASE/shared/logos" "$BASE/releases" "$BASE/tmp"

# Old layout (a git checkout straight in the app folder): keep its settings now,
# move its files aside only once the new release has built.
OLD_LAYOUT=0
if [ -d "$BASE/.git" ]; then
  OLD_LAYOUT=1
  [ -f "$BASE/.env" ] && [ ! -f "$BASE/shared/.env" ] && cp -p "$BASE/.env" "$BASE/shared/.env"
fi

ENVF="$BASE/shared/.env"
if [ ! -f "$ENVF" ]; then
  umask 077
  cat > "$ENVF" <<ENV
NODE_ENV=production
APP_ENV=$TARGET
PUBLIC_URL=$URL_PUBLIC
DATABASE_URL=
DB_CONNECTIONS=$CONNS
APP_SECRET=$(openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48)
ADMIN_PATH=desk-$(openssl rand -hex 4)
MAIL_FROM="Korrect Jobs <alerts@korrectjobs.com>"
SMTP_URL=
SOCIAL_X_ENABLED=false
SOCIAL_DAILY_LIMIT=10
ENV
  log ".env created; add DATABASE_URL"
fi
# The owner drops one-line settings files in the state folder; they move into .env and are deleted.
for KEYNAME in database_url smtp_url; do
  F="$STATE/$KEYNAME"
  [ -f "$F" ] || continue
  VAR=$(echo "$KEYNAME" | tr a-z A-Z)
  VAL=$(head -1 "$F" | tr -d '\r\n ')
  VAL=${VAL#"$VAR"=}
  [ "$KEYNAME" = database_url ] && touch "$STATE/.db_changed"
  umask 077
  { grep -v "^$VAR=" "$ENVF"; echo "$VAR=$VAL"; } > "$ENVF.new" && mv "$ENVF.new" "$ENVF"
  rm -f "$F"
  log "$VAR updated in .env"
done

# The owner drops a staff_invite file holding an email address: that address gets an admin setup link.
if [ -f "$STATE/staff_invite" ] && [ -L "$BASE/current" ]; then
  INVITE=$(head -1 "$STATE/staff_invite" | tr -d '\r\n ')
  rm -f "$STATE/staff_invite"
  if (cd "$BASE/current" && node apps/server/dist/cli.js invite-staff "$INVITE" --link-file "$STATE/staff_invite_link.txt") >> "$STATE/deploy.log" 2>&1; then
    log "staff invite done"
  else
    log "staff invite failed (see above)"
  fi
fi

# Only settings changed and the live release is current: restart, no rebuild.
# (A new database also needs its tables, so it still goes through a full deploy.)
if [ "$WANT" = "$DONE" ] && [ -L "$BASE/current" ] && [ ! -f "$STATE/.db_changed" ]; then
  touch "$BASE/tmp/restart.txt"
  log "restarted with new settings"
  exit 0
fi
rm -f "$STATE/.db_changed"

NAME="$(date -u +%Y%m%d%H%M%S)-${WANT:0:10}"
REL="$BASE/releases/$NAME"
log "building $NAME"
mkdir -p "$REL"
git --git-dir="$MIRROR" archive "$WANT" | tar -x -C "$REL" || { log "unpack failed"; rm -rf "$REL"; exit 1; }
ln -s ../../shared/.env "$REL/.env"
ln -s ../../shared/logos "$REL/logos"
echo "$WANT" > "$REL/REVISION"   # /api/health reports it, so the pipeline can tell which commit is live
cd "$REL"
PNPM="npx --yes pnpm@10.28.0"
fail() {
  log "$1; live site unchanged"
  cd "$BASE"; rm -rf "$REL"
  # Production would otherwise never retry: it has already marked this approval as seen.
  # Forget it so the next run tries again, up to 3 times per commit.
  if [ "$TARGET" = production ]; then
    TRIES=$(( $(cat "$STATE/fail_tries_${WANT:0:12}" 2>/dev/null || echo 0) + 1 ))
    echo "$TRIES" > "$STATE/fail_tries_${WANT:0:12}"
    if [ "$TRIES" -lt 3 ]; then rm -f "$STATE/approved_seen"; log "will try production again (attempt $TRIES of 3)"; fi
  fi
  exit 1
}
# The shared host caps how many processes and threads one account may run. pnpm starts one
# worker thread per CPU it sees (dozens here), and with both sites running that hits the cap
# (ERR_WORKER_INIT_FAILED / EAGAIN). Keep it to two, and try again if the cap still bites.
export PNPM_MAX_WORKERS=2
# esbuild (used by the web build) is a Go program that starts one thread per CPU it sees; on this
# host that hits the account's thread cap ("fatal error: newosproc"). Two is plenty.
export GOMAXPROCS=2
INSTALLED=0
for TRY in 1 2 3; do
  if $PNPM install --frozen-lockfile --child-concurrency=1 >> "$STATE/deploy.log" 2>&1; then INSTALLED=1; break; fi
  [ "$TRY" = 3 ] || { log "install try $TRY failed; trying again in 30 seconds"; sleep 30; }
done
[ "$INSTALLED" = 1 ] || fail "install failed"
BUILT=0
for TRY in 1 2 3; do
  if $PNPM -r --workspace-concurrency=1 run build >> "$STATE/deploy.log" 2>&1; then BUILT=1; break; fi
  [ "$TRY" = 3 ] || { log "build try $TRY failed; trying again in 30 seconds"; sleep 30; }
done
[ "$BUILT" = 1 ] || fail "build failed"
if grep -qE '^DATABASE_URL=mysql://' "$ENVF"; then
  node packages/db/dist/cli.js migrate >> "$STATE/deploy.log" 2>&1 || fail "migrate failed"
  node packages/db/dist/cli.js seed >> "$STATE/deploy.log" 2>&1 || fail "seed failed"
fi

if [ "$OLD_LAYOUT" = 1 ]; then
  LEGACY="$BASE/legacy-$(date -u +%Y%m%d%H%M%S)"
  mkdir "$LEGACY"
  shopt -s dotglob
  for f in "$BASE"/*; do
    case "$(basename "$f")" in shared|releases|tmp|current|current.new|legacy-*|.htaccess|stderr.log|node_modules|app.cjs) continue ;; esac
    mv "$f" "$LEGACY"/
  done
  shopt -u dotglob
  log "moved the old layout to $(basename "$LEGACY")"
fi

PREV=$(readlink "$BASE/current" 2>/dev/null || true)
switch_to() {
  ln -sfn "$1" "$BASE/current.new" && mv -Tf "$BASE/current.new" "$BASE/current"
  cat > "$BASE/app.cjs" <<'JS'
// Startup file for LiteSpeed's Node.js runner. Loads whichever release `current` points to.
import('./current/apps/server/dist/main.js').catch((err) => {
  console.error(err);
  process.exit(1);
});
JS
  touch "$BASE/tmp/restart.txt"
}
switch_to "releases/$NAME"
log "switched to $NAME"

healthy() {
  for _ in $(seq 1 "${KJ_HEALTH_TRIES:-12}"); do
    sleep 5
    curl -fsS --max-time 10 "${KJ_HEALTH_URL:-$URL_PUBLIC}/api/health" 2>/dev/null | grep -q '"status":"ok"' && return 0
  done
  return 1
}
if healthy && bash "$REL/deploy/smoke.sh" "${KJ_HEALTH_URL:-$URL_PUBLIC}" "$TARGET" "$WANT" >> "$STATE/deploy.log" 2>&1; then
  echo "$WANT" > "$STATE/deployed"
  log "deployed $WANT; visitor checks passed"
  if [ "$TARGET" = staging ]; then
    if [ -f "$REL/deploy/HOLD_PRODUCTION" ]; then
      # A review is in progress: staging updates, production waits until the file is removed.
      log "production on hold (deploy/HOLD_PRODUCTION): $(head -1 "$REL/deploy/HOLD_PRODUCTION")"
    else
      echo "$WANT" > "$STATE/approved"
      log "approved for production"
    fi
  fi
elif [ -n "$PREV" ]; then
  switch_to "$PREV"
  log "health or visitor checks failed; rolled back to $(basename "$PREV")"
  echo "$WANT" > "$STATE/failed"
  echo "$WANT" > "$STATE/deployed"   # don't retry the same broken commit every minute
else
  log "health check failed and there is no earlier release to go back to"
  echo "$WANT" > "$STATE/deployed"   # wait for the next commit or a settings change
fi

# Keep the newest 3 releases plus whatever is live.
LIVE=$(basename "$(readlink "$BASE/current")")
ls -1d "$BASE"/releases/*/ 2>/dev/null | sort | head -n -3 | while read -r d; do
  [ "$(basename "$d")" = "$LIVE" ] || rm -rf "$d"
done
