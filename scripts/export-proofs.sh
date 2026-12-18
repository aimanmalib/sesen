#!/usr/bin/env bash
# Writes apps/web/public/evidence/proofs.json from the live database: every paid task's payment hash and preimage (ADR 0037).
# Read only, inside the running app container. Then run `node scripts/build-evidence.mjs` and commit both.
set -euo pipefail
container="${SESEN_APP_CONTAINER:-sesen-app}"
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/apps/web/public/evidence/proofs.json"
mkdir -p "$(dirname "$out")"
tmp="$(mktemp "$out.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
docker exec "$container" node apps/api/dist/proofs-cli.js > "$tmp"
node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); if(!Array.isArray(d.proofs)||d.count!==d.proofs.length) process.exit(1); console.log(`${d.count} paid tasks`)' "$tmp"
mv "$tmp" "$out"
trap - EXIT
