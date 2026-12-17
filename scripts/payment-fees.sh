#!/usr/bin/env bash
# Fiber fee per paid task inside the running app container; see scripts/payment-fees.mjs. Read only.
# Usage: bash scripts/payment-fees.sh
set -euo pipefail
container="${SESEN_APP_CONTAINER:-sesen-app}"
exec docker exec -i -w /app "$container" node --input-type=module - < "$(dirname "$0")/payment-fees.mjs"
