#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
set -eu
if [ "${1:-}" = optional ] && ! docker info >/dev/null 2>&1; then
 echo "Docker unavailable; skipping container check"
 exit 0
fi
docker build -t tmw:local .
# A missing app file must be gone, and never be kept for a year; one that exists may be.
name="tmw-check-$$"
docker run -d --rm --name "$name" tmw:local >/dev/null
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT
ask() { docker exec "$name" wget -qS -O /dev/null "http://127.0.0.1:8080$1" 2>&1 || true; }
tries=0
until ask /healthz | grep -q ' 200 '; do
 tries=$((tries + 1))
 [ "$tries" -lt 20 ] || { echo 'The container does not answer' >&2; exit 1; }
 sleep 0.5
done
missing=$(ask /_app/immutable/gone.js)
echo "$missing" | grep -q ' 404 ' || { echo 'A missing app file must answer 404' >&2; exit 1; }
if echo "$missing" | grep -qi immutable; then echo 'A missing app file must not be kept' >&2; exit 1; fi
file=$(docker exec "$name" sh -c 'cd /site && find _app/immutable -name "*.js" | head -1')
ask "/$file" | grep -qi immutable || { echo 'App files must be kept for a year' >&2; exit 1; }
if command -v trivy >/dev/null; then
 trivy image --scanners vuln,misconfig --image-config-scanners misconfig --severity HIGH,CRITICAL --exit-code 1 tmw:local
else
 echo 'Trivy not installed; image scan skipped' >&2
 if [ "${CI:-}" = true ]; then exit 1; fi
fi
