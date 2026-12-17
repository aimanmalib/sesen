#!/usr/bin/env bash
# Node kill test on the live site (see scripts/node-kill-test.mjs). Holds the node watch lock for the whole test, so
# the 10-minute watch and the daily quiet restart wait instead of restarting the node in the middle of a run.
#   SESEN_INVITE=<new smoke code> bash scripts/node-kill-test.sh [--url <site>] [--browser webkit|chromium]
set -euo pipefail
cd "$(dirname "$0")/.."
exec /usr/bin/flock -w 600 state/node-watch.lock "${NODE:-node}" scripts/node-kill-test.mjs "$@"
