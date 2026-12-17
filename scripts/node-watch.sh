#!/usr/bin/env bash
# Node watch (docs/RUNBOOK.md section 3): Sesen's own Fiber node. Reads the node's memory against its container limit,
# asks it for its peers and counts the tasks still in progress. Thresholds: config/sesen.json `pantau.nod_*`.
#   bash scripts/node-watch.sh                  every 10 minutes: restart when too full, no answer or no peers
#   bash scripts/node-watch.sh --quiet-restart  once a day: restart only when no task is in progress (waits, then skips)
#   NODE_WATCH_DRY=1 bash scripts/node-watch.sh [--quiet-restart]   say what it would do, change nothing
# Output: one line "OK ..." / "ALERT ..." / "SKIPPED ..." / "RESTARTED ...". Watch: exit 0 = OK, 1 = alert or restart.
# Quiet restart: exit 0 = restarted with peers back, or skipped because tasks stayed in progress; 1 = alert.
# A task in progress (requested, locked or submitted) holds a payment through the node, so a memory restart waits for
# it; a node that does not answer or has no peers cannot finish that payment anyway and is restarted at once.
# Readings can be given for tests: NODE_WATCH_MEM_PCT=<n> NODE_WATCH_RPC='ok peers=<n>'|fail NODE_WATCH_ACTIVE=<n>|-1,
# NODE_WATCH_STATE=<folder>, NODE_WATCH_GAP_S=<seconds between tries>.
set -u
cd "$(dirname "$0")/.."
CONTAINER="${NODE_WATCH_CONTAINER:-sesen-fnn}"
APP="${NODE_WATCH_APP:-sesen-app}"
read -r WARN RESTART RPC_S TRIES GAP PEER_S < <(python3 -c '
import json; p = json.load(open("config/sesen.json"))["pantau"]
print(p["nod_amaran_peratus"], p["nod_mula_semula_peratus"], p["nod_rpc_had_s"],
      p["nod_senyap_cuba"], p["nod_senyap_jarak_s"], p["nod_rakan_had_s"])')
GAP="${NODE_WATCH_GAP_S:-$GAP}"

mem_pct() {
  [ -n "${NODE_WATCH_MEM_PCT:-}" ] && { echo "$NODE_WATCH_MEM_PCT"; return; }
  local id cg cur max
  id=$(docker inspect "$CONTAINER" --format '{{.Id}}' 2>/dev/null) || { echo -1; return; }
  cg="/sys/fs/cgroup/system.slice/docker-$id.scope"
  # Anonymous memory only: page cache is given back under pressure and would raise false alerts.
  cur=$(awk '/^anon /{print $2}' "$cg/memory.stat" 2>/dev/null); max=$(cat "$cg/memory.max" 2>/dev/null)
  [[ "$cur" =~ ^[0-9]+$ && "$max" =~ ^[0-9]+$ ]] || { echo -1; return; }
  echo $(( cur * 100 / max ))
}

rpc() {
  [ -n "${NODE_WATCH_RPC:-}" ] && { echo "$NODE_WATCH_RPC"; return; }
  timeout "$RPC_S" docker exec "$APP" node -e "fetch('http://sesen-fnn-rpc:8227',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'list_peers',params:[{}]})}).then(r=>r.json()).then(j=>{if(!Array.isArray(j.result?.peers))process.exit(1);console.log('ok peers='+j.result.peers.length)}).catch(()=>process.exit(1))" 2>/dev/null || echo fail
}

# Tasks in progress, read only from the app's database; -1 when it cannot be read.
active() {
  [ -n "${NODE_WATCH_ACTIVE:-}" ] && { echo "$NODE_WATCH_ACTIVE"; return; }
  local n
  n=$(timeout "$RPC_S" docker exec -w /app "$APP" node --input-type=module -e "import D from 'better-sqlite3'; const db = new D(process.env.SESEN_DB ?? '/data/sesen.db', { readonly: true, fileMustExist: true }); console.log(db.prepare(\"select count(*) as n from tasks where status in ('requested', 'locked', 'submitted')\").get().n)" 2>/dev/null)
  [[ "$n" =~ ^[0-9]+$ ]] && echo "$n" || echo -1
}

# Restart, then wait up to nod_rakan_had_s for at least one peer. Prints the reading after; exit 1 when none came back.
restart_node() {
  docker restart -t 60 "$CONTAINER" >/dev/null 2>&1 || { echo "the restart command failed"; return 1; }
  local waited=0 r
  while :; do
    sleep 5; waited=$((waited + 5)); r=$(rpc)
    case "$r" in "ok peers=0" | fail) ;; *) echo "after ${waited}s: $(mem_pct)% of limit, rpc $r"; return 0 ;; esac
    [ "$waited" -ge "$PEER_S" ] && { echo "after ${waited}s: rpc $r, no peers back"; return 1; }
  done
}

if [ "${1:-}" = "--quiet-restart" ]; then
  try=1
  while :; do
    A=$(active)
    [ "$A" -lt 0 ] && { echo "ALERT quiet restart: the tasks in progress could not be counted; node not restarted"; exit 1; }
    [ "$A" -eq 0 ] && break
    [ "$try" -ge "$TRIES" ] && { echo "SKIPPED quiet restart: $A task(s) still in progress after $TRIES checks ${GAP}s apart"; exit 0; }
    try=$((try + 1)); sleep "$GAP"
  done
  BEFORE="memory $(mem_pct)% of limit, rpc $(rpc), 0 tasks in progress (check $try)"
  [ -n "${NODE_WATCH_DRY:-}" ] && { echo "RESTARTED (quiet, dry) before: $BEFORE"; exit 0; }
  rm -f "${NODE_WATCH_STATE:-state}/node-watch.no-peers"
  if AFTER=$(restart_node); then echo "RESTARTED (quiet) before: $BEFORE; $AFTER"; exit 0; fi
  echo "ALERT quiet restart: before: $BEFORE; $AFTER"; exit 1
fi

M=$(mem_pct); R=$(rpc)
STATE="memory ${M}% of limit, rpc ${R}"
why=""; at_once=""
if [ "$M" -lt 0 ]; then echo "ALERT $STATE: the memory reading failed"; exit 1; fi
[ "$M" -ge "$RESTART" ] && why="memory at ${M}% (restart at ${RESTART}%)"
[ "${R%% *}" = fail ] && { why="${why:+$why; }no answer in ${RPC_S}s"; at_once=1; }
# No peers at all: Sesen's node keeps links to testnet nodes, so none means its network side is stuck (16 Dec 2026).
# Two checks in a row, so a short gap in the network does not restart it.
ZERO="${NODE_WATCH_STATE:-state}/node-watch.no-peers"
if [ "$R" = "ok peers=0" ]; then
  if [ -e "$ZERO" ]; then why="${why:+$why; }no peers in two checks in a row"; at_once=1; else [ -n "${NODE_WATCH_DRY:-}" ] || touch "$ZERO"; fi
else
  rm -f "$ZERO" 2>/dev/null
fi
if [ -n "$why" ] && [ -z "$at_once" ]; then
  A=$(active)
  if [ "$A" -ne 0 ]; then
    [ "$A" -lt 0 ] && A="an unknown number of"
    echo "ALERT $STATE: $why, waiting for $A task(s) in progress"; exit 1
  fi
fi
if [ -n "$why" ]; then
  if [ -n "${NODE_WATCH_DRY:-}" ]; then echo "RESTARTED (dry) $STATE: $why"; exit 1; fi
  AFTER=$(restart_node)
  rm -f "$ZERO"
  echo "RESTARTED $STATE: $why; $AFTER"; exit 1
fi
[ "$M" -ge "$WARN" ] && { echo "ALERT $STATE: memory at ${M}%, restart at ${RESTART}%"; exit 1; }
echo "OK $STATE"
