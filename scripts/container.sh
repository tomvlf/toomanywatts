#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
set -eu
if [ "${1:-}" = optional ] && ! docker info >/dev/null 2>&1; then
 echo "Docker unavailable; skipping container check"
 exit 0
fi
docker build -t tmw:local .
if command -v trivy >/dev/null; then
 trivy image --scanners vuln,misconfig --image-config-scanners misconfig --severity HIGH,CRITICAL --exit-code 1 tmw:local
else
 echo 'Trivy not installed; image scan skipped' >&2
 if [ "${CI:-}" = true ]; then exit 1; fi
fi
