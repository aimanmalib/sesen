#!/usr/bin/env bash
# H3 reconciliation (PRD 2) inside the running app container; see scripts/payment-reconcile.mjs. Read only.
# Usage: bash scripts/payment-reconcile.sh [--since <ISO time>]
set -euo pipefail
container="${SESEN_APP_CONTAINER:-sesen-app}"
since=""
if [ "${1:-}" = "--since" ]; then since="${2:?--since needs a time}"; fi
exec docker exec -i -w /app -e RECONCILE_SINCE="$since" "$container" node --input-type=module - < "$(dirname "$0")/payment-reconcile.mjs"
