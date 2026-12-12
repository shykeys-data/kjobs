#!/bin/bash
# Korrect Jobs deploy, run by cron every minute on the DirectAdmin account.
# Deploys the `production` branch to korrectjobs.com, or `staging` to staging.korrectjobs.com.
# Pushing to main deploys nothing.
#   First run: makes a read-only GitHub deploy key and stops (add deploy/deploy_key.pub to the repo).
#   Then: clones, installs, builds, migrates, seeds and restarts when production moves.
# Usage: deploy.sh [production|staging]   (default: production)
set -uo pipefail
TARGET="${1:-production}"
HOME_DIR=/home/kjobs
case "$TARGET" in
  production) APP="$HOME_DIR/kjobs";         STATE="$HOME_DIR/deploy";         BRANCH=production; APP_ROOT=kjobs;         URL_PUBLIC=https://korrectjobs.com;         CONNS=3 ;;
  staging)    APP="$HOME_DIR/kjobs-staging"; STATE="$HOME_DIR/deploy-staging"; BRANCH=staging;    APP_ROOT=kjobs-staging; URL_PUBLIC=https://staging.korrectjobs.com; CONNS=2 ;;
  *) echo "unknown target $TARGET"; exit 2 ;;
esac
KEY="$HOME_DIR/.ssh/kjobs_deploy"
mkdir -p "$STATE" "$HOME_DIR/.ssh"
exec 9>"$STATE/.lock"
flock -n 9 || exit 0
log() { echo "$(date -u +%FT%TZ) $*" >> "$STATE/deploy.log"; }

if [ ! -f "$KEY" ]; then
  ssh-keygen -q -t ed25519 -N '' -C 'kjobs-deploy (read-only)' -f "$KEY"
  cp "$KEY.pub" "$HOME_DIR/deploy/deploy_key.pub"
  log "deploy key created; add deploy/deploy_key.pub to GitHub as a read-only deploy key"
  exit 0
fi
# GitHub over port 443 in case the host blocks outbound port 22.
export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o Hostname=ssh.github.com -o Port=443"
REPO=git@github.com:shykeys-data/kjobs.git

if [ ! -d "$APP/.git" ]; then
  git clone -q -b "$BRANCH" "$REPO" "$APP" >> "$STATE/deploy.log" 2>&1 || { log "clone failed (is the deploy key added?)"; exit 1; }
  log "cloned"
fi
cd "$APP" || exit 1
git fetch -q origin "$BRANCH" >> "$STATE/deploy.log" 2>&1 || { log "fetch failed"; exit 1; }
WANT=$(git rev-parse "origin/$BRANCH")
DONE=$(cat "$STATE/deployed" 2>/dev/null || true)
# The owner drops the database line in deploy/database_url once; that also triggers a deploy.
[ "$WANT" = "$DONE" ] && [ ! -f "$STATE/database_url" ] && exit 0

log "deploying $WANT"
git merge -q --ff-only "origin/$BRANCH" >> "$STATE/deploy.log" 2>&1 || { log "merge failed"; exit 1; }

ACTIVATE=$(ls -d "$HOME_DIR"/nodevenv/"$APP_ROOT"/*/bin/activate 2>/dev/null | sort -V | tail -1)
[ -n "$ACTIVATE" ] || { log "no Node.js app yet: create it in Setup Node.js App with root '$APP_ROOT'"; exit 1; }
# CloudLinux's activate script reads unset variables, so relax -u while sourcing it.
set +u
# shellcheck disable=SC1090
source "$ACTIVATE"
set -u
log "node $(node -v), npm $(npm -v)"
cd "$APP"
PNPM="npx --yes pnpm@10.28.0"

# First deploy: write .env with a fresh secret. The database line is filled in by the owner.
if [ ! -f .env ]; then
  umask 077
  cat > .env <<ENV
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

if [ -f "$STATE/database_url" ]; then
  URL=$(head -1 "$STATE/database_url" | tr -d '\r\n ')
  URL=${URL#DATABASE_URL=}
  if [[ "$URL" == mysql://* ]]; then
    umask 077
    { grep -v '^DATABASE_URL=' .env; echo "DATABASE_URL=$URL"; } > .env.new && mv .env.new .env
    log "database line added to .env"
  else
    log "deploy/database_url must start with mysql://"
  fi
  rm -f "$STATE/database_url"
fi

$PNPM install --frozen-lockfile >> "$STATE/deploy.log" 2>&1 || { log "install failed"; exit 1; }
$PNPM -r run build >> "$STATE/deploy.log" 2>&1 || { log "build failed"; exit 1; }

if grep -qE '^DATABASE_URL=mysql://' .env; then
  node packages/db/dist/cli.js migrate >> "$STATE/deploy.log" 2>&1 || { log "migrate failed"; exit 1; }
  node packages/db/dist/cli.js seed >> "$STATE/deploy.log" 2>&1 || { log "seed failed"; exit 1; }
else
  log "DATABASE_URL missing in .env; skipped migrations"
fi

mkdir -p tmp && touch tmp/restart.txt
echo "$WANT" > "$STATE/deployed"
log "deployed $WANT"
