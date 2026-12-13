#!/bin/bash
# Waits until a site runs the given commit, then checks it the way a visitor would.
# Usage: smoke.sh https://staging.korrectjobs.com staging <commit-sha>
set -uo pipefail
URL="$1"; ENV="$2"; SHA="$3"
fail() { echo "FAIL: $*"; exit 1; }

echo "Waiting for $URL to run ${SHA:0:7}..."
for i in $(seq 1 60); do   # up to 10 minutes: cron picks it up within a minute, the build takes 1-2
  LIVE=$(curl -fsS --max-time 10 "$URL/api/health" 2>/dev/null | sed -n 's/.*"revision":"\([0-9a-f]*\)".*/\1/p')
  [ "$LIVE" = "$SHA" ] && break
  sleep 10
done
[ "$LIVE" = "$SHA" ] || fail "$URL still runs ${LIVE:-nothing} after 10 minutes (the server may have rolled back: check deploy.log)"
echo "Running ${SHA:0:7}"

check() { # name, path, expected status, text that must appear
  local body code
  code=$(curl -sS --max-time 20 -o /tmp/smoke.body -w '%{http_code}' "$URL$2") || fail "$1: no answer"
  [ "$code" = "$3" ] || fail "$1: HTTP $code, expected $3"
  [ -z "$4" ] || grep -q -- "$4" /tmp/smoke.body || fail "$1: missing \"$4\""
  echo "ok  $1"
}
check "homepage"            "/"                                          200 "Korrect Jobs"
check "logo"                "/korrect-jobs-logo-white.png"               200 ""
check "health"              "/api/health"                                200 "\"env\":\"$ENV\""
check "job search"          "/api/jobs?country=NG&limit=1"               200 "${SMOKE_JOBS_PATTERN:-\"items\":\[{}"
check "alert confirm page"  "/alerts/confirm?token=00000000000000000000000000000000" 404 "This link has expired"
check "unsubscribe page"    "/alerts/unsubscribe?token=00000000000000000000000000000000" 200 "Unsubscribe"
check "unknown API path"    "/api/nothing-here"                          404 "problems/not-found"
if [ "$ENV" = production ]; then
  check "robots.txt"        "/robots.txt"                                200 "Allow: /"
else
  check "robots.txt"        "/robots.txt"                                200 "Disallow: /"
fi
echo "All checks passed on $URL"
