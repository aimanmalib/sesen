#!/bin/bash
# deploy.sh: build and run Sesen (sesen-app + sesen-fnn) on this host behind Traefik (PRD 6.5, K-12, K-13).
#   bash deploy/deploy.sh             build the app at HEAD (git archive: only committed files ship), probe, swap, verify
#   bash deploy/deploy.sh --status    live tags, health, public status
#   bash deploy/deploy.sh --rollback  run the app image named in deploy/PREVIOUS_TAG again
# A host-only file deploy/KUNCI blocks deploy and rollback (after the contest closes nothing may change).
# Secrets live in .env (0600, created here with random values when missing) and state/treasury.key (0600,
# `node scripts/treasury.mjs init`); neither enters an image, a log or git.
set -euo pipefail
cd "$(dirname "$0")/.."

# shellcheck disable=SC1091
. deploy/site.env
# Host-specific values (git-ignored): SESEN_PROXY_NET (Docker network shared with Traefik), SESEN_PROXY_CONTAINER
# (Traefik container with a file provider at /traefik/dynamic), optional SESEN_BUILD (image build command, default
# `docker build`) and SESEN_PRE_UP_CHECK (command that must pass before containers start).
# shellcheck disable=SC1091
[ -f dalaman/hos.env ] && . dalaman/hos.env
: "${SESEN_PROXY_NET:?set in dalaman/hos.env}" "${SESEN_PROXY_CONTAINER:?set in dalaman/hos.env}"
export SESEN_PROXY_NET
read -r -a BUILD <<<"${SESEN_BUILD:-docker build}"
COMPOSE=(docker compose -f infra/compose.yml)
HOLDER=sesen-app-pegang-undur
ROUTE_DST="$SESEN_PROXY_CONTAINER:/traefik/dynamic/sesen.yaml"
MIN_FREE_GB="${MIN_FREE_GB:-20}"
PUBLIC_TRIES="${PUBLIC_TRIES:-6}"   # a fresh route needs >= 3 x 10 s before it counts as failed
HEALTH_WAIT_S="${HEALTH_WAIT_S:-150}"

fail() { echo "deploy FAILED: $*" >&2; exit 1; }
step() { echo "· $*"; }
label() { docker inspect -f "{{index .Config.Labels \"$2\"}}" "$1" 2>/dev/null || true; }
health() { docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$1" 2>/dev/null || echo absent; }
cfg() { node -e "const c=require('./config/sesen.json');const v=$1;process.stdout.write(String(v))"; }

[ ! -e deploy/KUNCI ] || fail "deploy/KUNCI exists: deploys are locked"

ensure_env() {
  if [ ! -f .env ]; then
    umask 077
    printf 'FIBER_SECRET_KEY_PASSWORD=%s\n' "$(od -An -tx1 -N24 /dev/urandom | tr -d ' \n')" > .env
    echo "  created .env (0600)"
  fi
  chmod 600 .env
  # Admin screen login (ADR 0011): added once to an existing .env, never printed.
  if ! grep -q '^SESEN_ADMIN_PASSWORD=' .env; then
    printf 'SESEN_ADMIN_USER=admin\nSESEN_ADMIN_PASSWORD=%s\n' "$(od -An -tx1 -N18 /dev/urandom | tr -d ' \n')" >> .env
    echo "  added the admin login to .env"
  fi
  [ -s state/treasury.key ] || fail "state/treasury.key missing: run node scripts/treasury.mjs init"
  [ -s state/seeder.key ] || fail "state/seeder.key missing: run node scripts/seed-wallet.mjs init, then fund it"
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
  [ "$(cfg c.rangkaian)" = testnet ] || fail "config rangkaian is not testnet"
  export SESEN_ENTRI="$SITE_ENTRI" SESEN_ENTRI_TAMAT="$SITE_ENTRI_TAMAT" SESEN_WSS_HOST="$SITE_NODE_HOST"
  export SESEN_TREASURY_KEY="$PWD/state/treasury.key" SESEN_SEEDER_KEY="$PWD/state/seeder.key"
  SESEN_AUTO_ACCEPT_MIN_SHANNON=$(cfg 'BigInt(c.auto_terima.open_channel_auto_accept_min_ckb_funding_amount)*100000000n')
  SESEN_AUTO_ACCEPT_FUND_SHANNON=$(cfg 'BigInt(c.auto_terima.auto_accept_channel_ckb_funding_amount)*100000000n')
  SESEN_CKB_RPC_URL=$(cfg c.ckb_rpc_url)
  export SESEN_AUTO_ACCEPT_MIN_SHANNON SESEN_AUTO_ACCEPT_FUND_SHANNON SESEN_CKB_RPC_URL
  SESEN_FNN_TAG="fnn-$(cat infra/Dockerfile.fnn infra/fnn-entrypoint.sh | sha256sum | cut -c1-12)"
  export SESEN_FNN_TAG
}

status() {
  echo "app      : $(label sesen-app sasateguh.tag) ($(health sesen-app))"
  echo "fnn      : $(label sesen-fnn sasateguh.tag) ($(health sesen-fnn))"
  echo "current  : $(cat deploy/CURRENT_TAG 2>/dev/null || echo -)"
  echo "previous : $(cat deploy/PREVIOUS_TAG 2>/dev/null || echo -) (holder: $(label "$HOLDER" sasateguh.tag))"
  echo "public   : https://$SITE_HOST/ → $(curl -s -m 15 -o /dev/null -w '%{http_code}' "https://$SITE_HOST/" || true)"
}

wait_healthy() {  # $1 = container
  local i s=absent
  for i in $(seq "$((HEALTH_WAIT_S / 5))"); do
    s=$(health "$1")
    [ "$s" = healthy ] && return 0
    case "$s" in absent | unhealthy | exited | dead) break ;; esac
    sleep 5
  done
  echo "  $1 not healthy ($s); last log lines:" >&2
  docker logs --tail 15 "$1" 2>&1 | cut -c1-240 >&2 || true
  return 1
}

probe_app() {  # $1 = tag; run without a network, check it answers before anything is replaced
  local p=sesen-app-probe ok=0
  docker rm -fv "$p" >/dev/null 2>&1 || true
  docker run -d --name "$p" --network none --read-only --tmpfs /data:size=16m,uid=1000,gid=1000 --tmpfs /tmp:size=8m \
    --cpus 0.75 --memory 384m "sesen-app:$1" >/dev/null
  HEALTH_WAIT_S=60 wait_healthy "$p" || ok=1
  docker rm -fv "$p" >/dev/null 2>&1 || true
  return $ok
}

hold() {  # keep the previous app image on disk: the host prunes images that no container uses
  local prev
  prev=$(cat deploy/PREVIOUS_TAG 2>/dev/null || cat deploy/CURRENT_TAG 2>/dev/null) || return 0
  docker image inspect "sesen-app:$prev" >/dev/null 2>&1 || { echo "WARNING: sesen-app:$prev not on disk" >&2; return 0; }
  docker rm -fv "$HOLDER" >/dev/null 2>&1 || true
  docker create --name "$HOLDER" --network none --restart no --label sasateguh.peranan=undur \
    --label "sasateguh.tag=$prev" --label "entri=$SITE_ENTRI" --label "entri.tamat=$SITE_ENTRI_TAMAT" \
    "sesen-app:$prev" >/dev/null
  echo "  holder $HOLDER → sesen-app:$prev"
}

route() {
  local n
  for n in "$SITE_HOST" "$SITE_NODE_HOST"; do
    [ -n "$(dig +short "$n" | head -1)" ] || fail "$n does not resolve; refusing to add a letsencrypt router"
  done
  docker cp deploy/sesen.traefik.yaml "$ROUTE_DST" >/dev/null
}

verify_public() {
  local i code ws
  for i in $(seq "$PUBLIC_TRIES"); do
    code=$(curl -s -m 20 -o /dev/null -w '%{http_code}' "https://$SITE_HOST/" || true)
    ws=$(curl -s -m 10 -o /dev/null -w '%{http_code}' --http1.1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
      -H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: $(head -c 16 /dev/urandom | base64)" "https://$SITE_NODE_HOST/" || true)
    echo "  [$i] https://$SITE_HOST/ → $code · wss://$SITE_NODE_HOST/ upgrade → $ws"
    [ "$code" = 200 ] && [ "$ws" = 101 ] && return 0
    sleep 10
  done
  return 1
}

up() {  # $1 = app tag
  export SESEN_APP_TAG="$1"
  if [ -n "${SESEN_PRE_UP_CHECK:-}" ]; then
    bash -c "$SESEN_PRE_UP_CHECK" >/dev/null || fail "pre-start check failed: $SESEN_PRE_UP_CHECK"
  fi
  "${COMPOSE[@]}" up -d --remove-orphans >/dev/null
  wait_healthy sesen-fnn && wait_healthy sesen-app
}

db_tool() {  # $1 = app tag, rest = db-cli.js arguments; runs on the data volume with no network
  local t=$1
  shift
  docker run --rm --network none -v sesen_data:/data --tmpfs /tmp:size=8m --entrypoint node "sesen-app:$t" apps/api/dist/db-cli.js "$@"
}

schema_down_for() {  # $1 = tag to roll back to. An older build refuses a newer schema (ADR 0014), so step it down first.
  local prev=$1 cur want have
  want=$(docker run --rm --network none --entrypoint node "sesen-app:$prev" -e \
    "import('/app/apps/api/dist/migrations.js').then((m) => console.log(m.MIGRATIONS.length))") || fail "cannot read the schema version of $prev"
  cur=$(label sesen-app sasateguh.tag)
  [ -n "$cur" ] || cur=$(cat deploy/CURRENT_TAG)
  have=$(db_tool "$cur" schema | cut -d' ' -f1) || fail "cannot read the database schema with sesen-app:$cur (no db-cli.js before ADR 0014)"
  [ "$have" -gt "$want" ] || return 0
  step "database schema $have is newer than $prev ($want): backup, then step down with sesen-app:$cur"
  docker stop sesen-app >/dev/null
  db_tool "$cur" backup "/data/before-rollback-$(date -u +%Y%m%dT%H%M%SZ)-schema-$have.db" || fail "backup before schema step-down failed"
  db_tool "$cur" down "$want" || fail "schema step-down to $want failed; the backup is in the sesen_data volume"
}

rollback() {
  local prev
  prev=$(cat deploy/PREVIOUS_TAG 2>/dev/null) || fail "no deploy/PREVIOUS_TAG"
  docker image inspect "sesen-app:$prev" >/dev/null 2>&1 || fail "sesen-app:$prev not on disk"
  schema_down_for "$prev"
  step "rolling back app to $prev"
  up "$prev" || fail "rollback image $prev did not come up"
  route
  verify_public || fail "rollback is up but the public check failed"
  cp deploy/CURRENT_TAG deploy/FAILED_TAG 2>/dev/null || true
  echo "$prev" > deploy/CURRENT_TAG
  echo "rolled back to $prev"
}

deploy() {
  local free tag live
  free=$(df -BG --output=avail / | tail -1 | tr -dc 0-9)
  [ "$free" -ge "$MIN_FREE_GB" ] || fail "only ${free} GB free on / (need $MIN_FREE_GB)"
  [ -z "$(git status --porcelain -- apps config infra package.json package-lock.json)" ] ||
    echo "WARNING: uncommitted changes are NOT shipped (build uses git archive HEAD)" >&2
  tag="$(git rev-parse --short=12 HEAD)"

  if ! docker image inspect "sesen-fnn:$SESEN_FNN_TAG" >/dev/null 2>&1; then
    step "building sesen-fnn:$SESEN_FNN_TAG"
    git archive --format=tar HEAD infra | "${BUILD[@]}" -f infra/Dockerfile.fnn -t "sesen-fnn:$SESEN_FNN_TAG" - ||
      fail "fnn image build"
  fi
  step "building sesen-app:$tag from git archive HEAD (free ${free} GB)"
  git archive --format=tar HEAD | "${BUILD[@]}" -f infra/Dockerfile -t "sesen-app:$tag" - || fail "app image build"

  step "probing sesen-app:$tag without a network"
  probe_app "$tag" || fail "new app image did not become healthy; live containers untouched"

  live=$(label sesen-app sasateguh.tag)
  if [ -n "$live" ] && [ "$live" != "$tag" ]; then echo "$live" > deploy/PREVIOUS_TAG; fi
  step "starting $tag (fnn $SESEN_FNN_TAG)"
  if ! { up "$tag" && route && verify_public; }; then
    echo "$tag" > deploy/FAILED_TAG
    if [ -n "$live" ] && [ "$live" != "$tag" ]; then rollback; fi
    fail "$tag did not pass; see output above"
  fi
  echo "$tag" > deploy/CURRENT_TAG
  hold
  echo "deployed sesen@$tag"
}

case "${1:-}" in
  --status) status ;;
  --rollback) ensure_env; rollback ;;
  "") ensure_env; deploy ;;
  *) echo "usage: bash deploy/deploy.sh [--status|--rollback]" >&2; exit 2 ;;
esac
