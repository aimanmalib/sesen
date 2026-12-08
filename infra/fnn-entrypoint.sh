#!/bin/sh
# Start fnn on CKB testnet. Run-time values come from the environment (set by deploy/deploy.sh from config/sesen.json):
#   FIBER_SECRET_KEY_PASSWORD  encrypts the CKB key inside the volume (from the host .env, never in the image)
#   SESEN_WSS_HOST             public name the browser nodes dial: /dns4/<host>/tcp/443/wss
#   SESEN_AUTO_ACCEPT_MIN_SHANNON, SESEN_AUTO_ACCEPT_FUND_SHANNON   channel auto-accept amounts (PRD 5.1)
#   SESEN_CKB_RPC_URL          CKB testnet RPC
# The treasury key is mounted read-only at /run/sesen/treasury.key and copied once into the volume, where fnn encrypts it.
# RPC listens only on this container's address in the internal network (alias SESEN_RPC_ALIAS, network without an
# outside route), never on the shared proxy network and never published to the host.
set -eu
RPC_PORT=8227
rpc_ip() { getent hosts "${SESEN_RPC_ALIAS:-sesen-fnn-rpc}" | awk '{print $1; exit}'; }
if [ "${1:-}" = health ]; then
  ip=$(rpc_ip)
  exec curl -fsS -m 4 -H 'content-type: application/json' \
    -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}' "http://$ip:$RPC_PORT" -o /dev/null
fi
: "${FIBER_SECRET_KEY_PASSWORD:?missing}" "${SESEN_WSS_HOST:?missing}"
mkdir -p /data/ckb
if [ ! -s /data/ckb/key ]; then
  [ -s /run/sesen/treasury.key ] || { echo "no treasury key mounted at /run/sesen/treasury.key" >&2; exit 1; }
  umask 077
  cp /run/sesen/treasury.key /data/ckb/key
fi
[ -s /data/config.yml ] || cp /opt/fnn/testnet.yml /data/config.yml
ip=$(rpc_ip)
[ -n "$ip" ] || { echo "cannot resolve the internal RPC alias" >&2; exit 1; }
export FIBER_LISTENING_ADDR=/ip4/0.0.0.0/tcp/8228
export FIBER_ANNOUNCE_LISTENING_ADDR=false
export FIBER_ANNOUNCED_ADDRS="/dns4/$SESEN_WSS_HOST/tcp/443/wss"
export FIBER_REUSE_PORT_FOR_WEBSOCKET=true
export RPC_LISTENING_ADDR="$ip:$RPC_PORT"
[ -z "${SESEN_AUTO_ACCEPT_MIN_SHANNON:-}" ] || export FIBER_OPEN_CHANNEL_AUTO_ACCEPT_MIN_CKB_FUNDING_AMOUNT="$SESEN_AUTO_ACCEPT_MIN_SHANNON"
[ -z "${SESEN_AUTO_ACCEPT_FUND_SHANNON:-}" ] || export FIBER_AUTO_ACCEPT_CHANNEL_CKB_FUNDING_AMOUNT="$SESEN_AUTO_ACCEPT_FUND_SHANNON"
[ -z "${SESEN_CKB_RPC_URL:-}" ] || export CKB_NODE_RPC_URL="$SESEN_CKB_RPC_URL"
export RUST_LOG="${RUST_LOG:-info,fnn::fiber::gossip=error}"
exec fnn -c /data/config.yml -d /data
