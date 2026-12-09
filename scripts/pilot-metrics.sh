#!/usr/bin/env bash
# H2-H4 numbers (PRD 2, 8.1) from the live database, inside the running app container. Read only.
# Usage: bash scripts/pilot-metrics.sh [--json | --open]
set -euo pipefail
container="${SESEN_APP_CONTAINER:-sesen-app}"
exec docker exec "$container" node apps/api/dist/metrics-cli.js "$@"
