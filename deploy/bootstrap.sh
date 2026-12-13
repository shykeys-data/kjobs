#!/bin/bash
# The only deploy file that lives outside the repo: /home/kjobs/deploy/deploy.sh on the server.
# It keeps a mirror of the GitHub repo and runs the real scripts from it, so the server
# always runs the tested, committed version. Cron calls:
#   deploy.sh production | staging          deploy that branch (every minute)
#   deploy.sh worker  production | staging  importer and alerts
#   deploy.sh backup  production | staging  nightly database backup
set -uo pipefail
ACTION=deploy
case "${1:-}" in deploy|worker|backup|restore-staging) ACTION=$1; shift ;; esac
TARGET="${1:-production}"
case "$TARGET" in
  production) BRANCH=production; ROOT=kjobs ;;
  staging)    BRANCH=staging;    ROOT=kjobs-staging ;;
  *) exit 2 ;;
esac
H=/home/kjobs

if [ "$ACTION" != deploy ]; then
  S="$H/$ROOT/current/deploy/$ACTION.sh"
  if [ ! -f "$S" ]; then
    # Site still on the old layout: use the tested script from the staging branch.
    S="$H/deploy/.$ACTION.sh"
    git --git-dir="$H/.kjobs.git" show "staging:deploy/$ACTION.sh" > "$S" 2>/dev/null || exit 0
  fi
  exec /bin/bash "$S" "$TARGET"
fi

MIRROR="$H/.kjobs.git"
KEY="$H/.ssh/kjobs_deploy"
export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o Hostname=ssh.github.com -o Port=443"
mkdir -p "$H/deploy"
exec 8>"$H/deploy/.mirror.lock"
flock -w 50 8 || exit 0
if [ ! -d "$MIRROR" ]; then
  git clone -q --bare git@github.com:shykeys-data/kjobs.git "$MIRROR" >> "$H/deploy/bootstrap.log" 2>&1 || exit 1
fi
git --git-dir="$MIRROR" fetch -q --prune origin '+refs/heads/*:refs/heads/*' >> "$H/deploy/bootstrap.log" 2>&1 || exit 1
RUN="$H/deploy/.release-$TARGET.sh"
# The deploy logic itself always comes from staging: the newest version that passed CI.
git --git-dir="$MIRROR" show "staging:deploy/release.sh" > "$RUN" 2>> "$H/deploy/bootstrap.log" || exit 1
flock -u 8
exec /bin/bash "$RUN" "$TARGET" "$MIRROR"
