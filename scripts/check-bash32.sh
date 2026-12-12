#!/usr/bin/env bash
# Runs scripts/gerbang-ujian.sh with stand-in node/npm/npx under whatever bash runs this file, so the gate's shell logic
# (set -u, PIPESTATUS, the zero-tests guard) is checked under bash 3.2, the bash that ships with macOS.
# CI: docker run --rm -v "$PWD":/w -w /w bash:3.2 bash scripts/check-bash32.sh
set -eu
cd "$(dirname "$0")/.."

echo "bash ${BASH_VERSION}"
for f in scripts/*.sh deploy/*.sh; do
  bash -n "$f" || { echo "check-bash32: syntax error in $f"; exit 1; }
done

stubs=$(mktemp -d)
trap 'rm -rf "$stubs"' EXIT

# $1 = vitest summary line, $2 = playwright summary line
make_stubs() {
  printf '#!/bin/sh\necho "keys: 1"\n' >"$stubs/node"
  printf '#!/bin/sh\nexit 0\n' >"$stubs/npm"
  cat >"$stubs/npx" <<EOF
#!/bin/sh
case "\$1 \$2" in
  "vitest run") echo "$1" ;;
  "playwright test") echo "$2" ;;
esac
exit 0
EOF
  chmod +x "$stubs/node" "$stubs/npm" "$stubs/npx"
}

# $1 = case name, $2 = expected exit code, $3 = vitest line, $4 = playwright line
expect() {
  make_stubs "$3" "$4"
  set +e
  out=$(PATH="$stubs:$PATH" UJIAN_KETAT= CI= bash scripts/gerbang-ujian.sh 2>&1)
  rc=$?
  set -e
  if [ "$rc" -ne "$2" ]; then
    echo "check-bash32: $1: expected exit $2, got $rc"
    echo "$out" | tail -20
    exit 1
  fi
  echo "check-bash32: $1: exit $rc as expected"
}

expect "all suites report tests" 0 "      Tests  12 passed (12)" "  7 passed (3.1s)"
expect "vitest prints no summary" 3 "no tests found" "  7 passed (3.1s)"
expect "playwright ran zero tests" 3 "      Tests  12 passed (12)" "  0 passed (0.1s)"
expect "playwright skipped tests" 3 "      Tests  12 passed (12)" "  7 passed, 2 skipped (3.1s)"
echo "check-bash32: ok"
