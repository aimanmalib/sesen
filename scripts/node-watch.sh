#!/usr/bin/env bash
# Node watch (docs/RUNBOOK.md section 3): Sesen's own Fiber node, every 10 minutes from cron. Reads the node's memory
# against its container limit and asks it for its peers. Thresholds: config/sesen.json `pantau.nod_*`.
#   bash scripts/node-watch.sh            check; restart the node when it is too full or does not answer
#   NODE_WATCH_DRY=1 bash scripts/node-watch.sh   say what it would do, change nothing
# Output: one line "OK ..." / "ALERT ..." / "RESTARTED ...". Exit 0 = OK, 1 = alert or restart (cron sends the alert).
# Readings can be given for tests: NODE_WATCH_MEM_PCT=<n> NODE_WATCH_RPC='ok peers=<n>'|fail, NODE_WATCH_STATE=<folder>.
set -u
cd "$(dirname "$0")/.."
CONTAINER="${NODE_WATCH_CONTAINER:-sesen-fnn}"
read -r WARN RESTART RPC_S < <(python3 -c '
import json; p = json.load(open("config/sesen.json"))["pantau"]
print(p["nod_amaran_peratus"], p["nod_mula_semula_peratus"], p["nod_rpc_had_s"])')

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
  timeout "$RPC_S" docker exec sesen-app node -e "fetch('http://sesen-fnn-rpc:8227',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'list_peers',params:[{}]})}).then(r=>r.json()).then(j=>{if(!Array.isArray(j.result?.peers))process.exit(1);console.log('ok peers='+j.result.peers.length)}).catch(()=>process.exit(1))" 2>/dev/null || echo fail
}

M=$(mem_pct); R=$(rpc)
STATE="memory ${M}% of limit, rpc ${R}"
why=""
if [ "$M" -lt 0 ]; then echo "ALERT $STATE: the memory reading failed"; exit 1; fi
[ "$M" -ge "$RESTART" ] && why="memory at ${M}% (restart at ${RESTART}%)"
[ "${R%% *}" = fail ] && why="${why:+$why; }no answer in ${RPC_S}s"
# No peers at all: Sesen's node keeps links to testnet nodes, so none means its network side is stuck (16 Dec 2026).
# Two checks in a row, so a short gap in the network does not restart it.
ZERO="${NODE_WATCH_STATE:-state}/node-watch.no-peers"
if [ "$R" = "ok peers=0" ]; then
  if [ -e "$ZERO" ]; then why="${why:+$why; }no peers in two checks in a row"; else [ -n "${NODE_WATCH_DRY:-}" ] || touch "$ZERO"; fi
else
  rm -f "$ZERO" 2>/dev/null
fi
if [ -n "$why" ]; then
  if [ -n "${NODE_WATCH_DRY:-}" ]; then echo "RESTARTED (dry) $STATE: $why"; exit 1; fi
  docker restart -t 60 "$CONTAINER" >/dev/null 2>&1 && sleep 15
  rm -f "$ZERO"
  echo "RESTARTED $STATE: $why; after: $(rpc)"; exit 1
fi
[ "$M" -ge "$WARN" ] && { echo "ALERT $STATE: memory at ${M}%, restart at ${RESTART}%"; exit 1; }
echo "OK $STATE"
