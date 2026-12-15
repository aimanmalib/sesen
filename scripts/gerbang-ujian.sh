#!/usr/bin/env bash
# Test gate: lint, type check, unit tests, browser tests (Chromium 1440 + WebKit iPhone 13), language keys.
# Runs the same on a developer machine and on CI. Fails when a test runner reports no summary line or zero tests,
# so a silently skipped suite cannot pass.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n== %s\n' "$*"; }

# Optional external strict wrapper (set UJIAN_KETAT to its path): counts tests and refuses skips.
# Without it the checks below do the same job: summary line present, more than zero passed, nothing skipped.
STRICT="${UJIAN_KETAT:-}"

run_tests() {  # $1 = label, $2 = regex of the summary line that proves tests ran, rest = command
  local label=$1 summary=$2; shift 2
  if [ -n "$STRICT" ] && [ -f "$STRICT" ]; then
    python3 -I "$STRICT" --label "$label" -- "$@"
    return
  fi
  local log
  log=$(mktemp)
  # shellcheck disable=SC2064
  trap "rm -f '$log'" RETURN
  set +e
  "$@" 2>&1 | tee "$log"
  local rc=${PIPESTATUS[0]}
  set -e
  [ "$rc" -eq 0 ] || { echo "gate: $label failed (rc $rc)"; return "$rc"; }
  local line
  line=$(grep -E "$summary" "$log" | tail -1 || true)
  [ -n "$line" ] || { echo "gate: $label printed no summary line; cannot prove tests ran"; return 3; }
  if grep -Eq '(^|[^0-9])0 passed' <<<"$line" || grep -Eiq '[0-9]+ skipped' "$log"; then
    echo "gate: $label ran zero tests or skipped some: $line"; return 3
  fi
  echo "gate: $label ok: $line"
}

step "language keys (ms.json = en.json)"
node -e '
const fs = require("fs");
const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => typeof v === "object" ? flat(v, p + k + ".") : [[p + k, v]]);
const ms = new Map(flat(JSON.parse(fs.readFileSync("apps/web/src/locales/ms.json", "utf8"))));
const en = new Map(flat(JSON.parse(fs.readFileSync("apps/web/src/locales/en.json", "utf8"))));
const diff = [...ms.keys()].filter((k) => !en.has(k)).concat([...en.keys()].filter((k) => !ms.has(k)));
const empty = [...ms, ...en].filter(([, v]) => typeof v !== "string" || !v.trim()).map(([k]) => k);
if (diff.length || empty.length) { console.error("keys differ:", diff, "empty:", empty); process.exit(1); }
console.log("keys:", ms.size);
'

step "lint"
npx eslint .

step "type check"
npm run -s typecheck

step "unit tests (vitest)"
run_tests vitest 'Tests +[0-9]+ passed' npx vitest run

step "browsers (playwright: chromium 1440 + webkit iPhone 13)"
if [ -n "${CI:-}" ]; then
  npx playwright install --with-deps chromium webkit
else
  npx playwright install chromium webkit
fi
# A failed browser test leaves a snapshot of its page. The remote machine is thrown away after the run, so print it.
show_failed_pages() {
  local f
  find test-results -name error-context.md 2>/dev/null | sort | head -5 | while read -r f; do
    printf '\n-- page at the failure: %s\n' "$f"
    head -c 6000 "$f"
  done
}
run_tests playwright '[0-9]+ passed' npx playwright test || { rc=$?; show_failed_pages; exit "$rc"; }

echo
echo "gate: all green"
