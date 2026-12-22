#!/bin/bash
# Waits until a site runs the given commit, then checks it the way a visitor would.
# Usage: smoke.sh https://staging.korrectjobs.com staging <commit-sha>
set -uo pipefail
URL="$1"; ENV="$2"; SHA="$3"
fail() { echo "FAIL: $*"; exit 1; }

HOST=${URL#https://}; HOST=${HOST%%/*}
echo "Waiting for $URL to run ${SHA:0:7}... ($HOST resolves to: $(getent hosts "$HOST" | awk '{print $1}' | tr '\n' ' '))"
# The host's firewall blocks addresses that send requests in quick succession,
# so poll gently: every 30 seconds for up to 12 minutes, and pause between checks.
for i in $(seq 1 "${SMOKE_TRIES:-24}"); do
  OUT=$(curl -sS --max-time 15 -w '\nHTTP %{http_code}' "$URL/api/health" 2>&1)
  LIVE=$(sed -n 's/.*"revision":"\([0-9a-f]*\)".*/\1/p' <<<"$OUT" | head -1)
  [ "$LIVE" = "$SHA" ] && break
  # Say what we got, so a stuck run shows why (blocked, wrong host, old version...).
  echo "  try $i: $(tr '\n' ' ' <<<"$OUT" | cut -c1-200)"
  sleep 30
done
[ "$LIVE" = "$SHA" ] || fail "$URL still runs ${LIVE:-nothing} after 12 minutes (the server may have rolled back: check deploy.log)"
echo "Running ${SHA:0:7}"

check() { # name, path, expected status, text that must appear
  local code
  sleep 3
  code=$(curl -sS --max-time 20 -o /tmp/smoke.body -w '%{http_code}' "$URL$2") || fail "$1: no answer"
  [ "$code" = "$3" ] || fail "$1: HTTP $code, expected $3"
  [ -z "$4" ] || grep -q -- "$4" /tmp/smoke.body || fail "$1: missing \"$4\""
  echo "ok  $1"
}
check "homepage"            "/"                                          200 "Korrect Jobs"
check "logo"                "/logo.png"                                  200 ""
check "Africa hub"          "/remote-jobs-africa"                        200 "Remote jobs open to applicants in Africa"
check "French Africa hub"   "/fr/remote-jobs-africa"                     200 "Emplois à distance ouverts aux candidats en Afrique"
check "sitemap"             "/sitemap.xml"                               200 "sitemaps/jobs.xml"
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
