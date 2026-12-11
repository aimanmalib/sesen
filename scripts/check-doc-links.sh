#!/bin/bash
# Check that every https:// link in the sourced documents still answers 2xx/3xx (HEAD, redirects followed).
#   bash scripts/check-doc-links.sh [file ...]      default: docs/MARKET.md docs/REGULATION.md
# A browser User-Agent is sent because some official sites (bi.go.id) drop requests from curl's default agent.
# Not part of the test gate: it needs the network and outside sites change. Exit 1 when any link fails.
set -u
cd "$(dirname "$0")/.."
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"
files=("$@")
[ ${#files[@]} -gt 0 ] || files=(docs/MARKET.md docs/REGULATION.md)
bad=0
n=0
while read -r url; do
  n=$((n + 1))
  code=$(curl -sIL -A "$UA" -o /dev/null -w '%{http_code}' -m 30 "$url" || true)
  case "$code" in
    2?? | 3??) echo "ok   $code $url" ;;
    *) echo "FAIL $code $url"; bad=$((bad + 1)) ;;
  esac
done < <(grep -ohE 'https://[^) >»"]+' "${files[@]}" | sort -u)
echo "$n links, $bad failed"
[ "$bad" -eq 0 ] && [ "$n" -gt 0 ]
