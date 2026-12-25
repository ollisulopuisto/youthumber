#!/bin/bash
# Starts a built app: its self-test, then its server and page. The packaged app, not the
# source tree, so it finds modules PyInstaller missed and libraries macOS will not load.
#
#   scripts/smoke_test.sh <YouThumber.app>
set -euo pipefail

app="${1:?usage: smoke_test.sh <YouThumber.app>}/Contents/MacOS/YouThumber"
"$app" --self-test

log=$(mktemp)
"$app" --no-gui --no-browser --port 8799 > "$log" 2>&1 &
pid=$!
for _ in $(seq 60); do
  curl -sf http://127.0.0.1:8799/health > /dev/null && break
  sleep 2
done
status=0
curl -sf http://127.0.0.1:8799/health || status=1
curl -sf -o /dev/null http://127.0.0.1:8799/ || status=1
curl -sf http://127.0.0.1:8799/matting-model || status=1
kill "$pid" || true
if [ "$status" != 0 ]; then
  cat "$log"
  exit 1
fi
