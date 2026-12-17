# Runbook

How to run Sesen from a clean clone: first the app alone on a laptop, then the full stack (app + platform Fiber
node) on a server, on **CKB testnet**. Keys stay on the machine that made them; no step prints a private key.

## 1. App only, on a laptop (no payments)

Requires Node 22 (`.nvmrc`).

```bash
git clone <this repository> sesen && cd sesen
npm ci
npm run build
npm start            # http://localhost:8787
```

The pages, both languages, the quiz and the requester screens work. Without a platform node
(`SESEN_FNN_RPC` unset) and a seed wallet (`SESEN_SEEDER_KEY_FILE` unset), the endpoints that need them answer
`503`; nothing else is affected (`apps/api/src/server.ts`). The database is created at `state/sesen.db`.

Tests, with Fiber replaced by a stand-in node (no network):

```bash
bash scripts/gerbang-ujian.sh    # lint, type checks, Vitest, Playwright (Chromium 1440 + WebKit iPhone 13)
```

## 2. Full stack on a server

### What you need

- Linux with Docker (Compose v2), Node 22, `git`, `curl`, `dig`.
- Traefik with a file provider reading `/traefik/dynamic` and a Let's Encrypt resolver named `letsencrypt`
  (HTTP-01), on a Docker network the two containers can join.
- Two DNS names pointing at the server, **not proxied** by a CDN (the node name carries a WebSocket for Fiber P2P,
  and HTTP-01 needs a direct answer).

### Steps

1. **Names.** Put your two names in `deploy/site.env` (`SITE_HOST`, `SITE_NODE_HOST`) and in the router rules of
   `deploy/sesen.traefik.yaml`.
2. **Host values.** Create `dalaman/hos.env` (git-ignored) with:
   ```bash
   SESEN_PROXY_NET=<docker network shared with Traefik>
   SESEN_PROXY_CONTAINER=<Traefik container name>
   # optional: SESEN_BUILD="docker build"   SESEN_PRE_UP_CHECK="<command that must pass first>"
   ```
3. **Treasury key** (funds the platform node's side of every channel):
   ```bash
   node scripts/treasury.mjs init    # writes state/treasury.key (0600), prints the address only
   ```
   Fund that address with testnet CKB from the Nervos testnet faucet, then check it:
   `node scripts/treasury.mjs show`.
4. **Seed wallet** (funds each worker's start; [ADR 0007](decisions/0007-worker-onboarding.md)):
   ```bash
   node scripts/seed-wallet.mjs init
   node scripts/seed-wallet.mjs fund <cells> <ckb>   # many equal cells, sent from the treasury
   ```
   Each worker costs `dana_pekerja_ckb` with direct funding on, `benih_ckb` with the separate seed
   (`config/sesen.json`). A cell must hold at least that much.
5. **Deploy.**
   ```bash
   bash deploy/deploy.sh             # builds from git archive HEAD, probes, swaps, checks the public names
   bash deploy/deploy.sh --status
   ```
   The first run creates `.env` (0600) with a random fnn key password and an admin login. Nothing secret enters an
   image or a log.
6. **Point the app at your node.** The node's RPC is reachable only from inside the app container. Ask it for
   `node_info`:
   ```bash
   docker exec sesen-app node -e "fetch('http://sesen-fnn-rpc:8227',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'node_info',params:[]})}).then(r=>r.json()).then(j=>console.log(JSON.stringify(j.result,null,1)))"
   ```
   Put its public key, its announced WebSocket address (`/dns4/<SITE_NODE_HOST>/tcp/443/wss/p2p/<peer id>`) and the
   treasury address from step 3 in `config/sesen.json` → `nod.pubkey`, `nod.alamat_wss`, `nod.alamat_ckb`; commit and
   deploy again.
7. **Work to do.** Load a team batch from a template and give it money in the ledger:
   ```bash
   docker exec sesen-app node apps/api/dist/batch-cli.js load t2-rojak
   docker exec sesen-app node apps/api/dist/batch-cli.js fund <requester-id> <ckb>
   ```
   Or open `/request` and create a workspace with demo credit.
   `load` is idempotent per template, so it never adds items. To add more items of a kind, create a workspace
   through `/request` (or `POST /api/requesters`), upload the sentences as lines (for example
   `data/t2-rojak-batch-2.txt`), fund it with `batch-cli.js fund <requester-id> <ckb>` and launch the batch.
   A batch kept for people from chosen lines (ADR 0035):
   `docker exec -i sesen-app node apps/api/dist/batch-cli.js people-lines <requester-id> t2-rojak <answers-each> <name> < lines.txt`.
8. **Invite codes** (while `gerbang_jemputan` is `true`):
   `docker exec sesen-app node apps/api/dist/invite-cli.js create <uses> [label]`.

### Check it works

```bash
curl -fsS https://<SITE_HOST>/api/health           # {"ok":true,...,"rangkaian":"testnet"}
SESEN_INVITE=<code> node scripts/asap-hidup.mjs --url https://<SITE_HOST> --browser chromium
bash scripts/payment-reconcile.sh                   # every decided task vs ledger vs node
```

`asap-hidup.mjs` takes a fresh browser through setup, one paid task and one failed check, and prints the payment
hashes. It uses one seed from the per-network daily limit.

## 3. Operate

| Need | Do |
|---|---|
| Stop new workers and tasks | Admin screen → pause, or `config/sesen.json` `jeda: true` and deploy |
| Change an amount, a limit or a switch | `config/sesen.json`, then deploy; the loader refuses impossible values |
| Change task text | `config/tugasan/*.json` (sources in [DATA-SOURCES.md](DATA-SOURCES.md)) |
| Change interface text | `apps/web/src/locales/ms.json` and `en.json` (same keys; a test enforces it) |
| Roll back | `bash deploy/deploy.sh --rollback` (steps the schema down when needed) |
| Pause one batch | `batch-cli.js pause <id>` in the app container. Keep one running T2 batch that is not kept for people and has open sentences: the daily check and anyone who finished the people batch draw from it |
| Pilot numbers | `bash scripts/pilot-metrics.sh` |
| Treasury and seed balances | `node scripts/treasury.mjs show`, `node scripts/seed-wallet.mjs show` |
| Daily check while people depend on the site | `SESEN_INVITE_FILE=<file> node scripts/daily-check.mjs` (below) |
| Sesen's node full or stuck | `bash scripts/node-watch.sh` every 10 minutes from cron: restarts the node after no answer, or after no peers in two checks in a row; at `pantau.nod_mula_semula_peratus` memory it restarts only when no task is in progress (otherwise it alerts and tries again next time); alerts at `pantau.nod_amaran_peratus` |
| Keep the node's memory low | `bash scripts/node-watch.sh --quiet-restart` once a day at a quiet hour, under the same lock as the watch: restarts only when no task is in progress, checking `pantau.nod_senyap_cuba` times `pantau.nod_senyap_jarak_s` apart, then skips until the next day; waits up to `pantau.nod_rakan_had_s` for a peer |
| A task shown as still locked | Wait: `bash scripts/payment-reconcile.sh` names it, and the server returns the money once the node reports the payment failed ([ADR 0022](decisions/0022-locks-left-behind.md)) |

`scripts/daily-check.mjs` reads both balances and the seeds sent in the last 24 hours, then runs one full live smoke. It
prints `OK` and exits 0, or prints one `ALERT:` line per problem and exits 1; the limits are `pantau` in
`config/sesen.json`. Keep a separate invite code for it in a file with mode 0600 (`invite-cli.js create <uses>
<label>`). From cron, give the full path of Node 22, a lock so two runs never overlap, and your own alert command:

```cron
20 22 * * * cd /srv/sesen && flock -w 600 state/node-watch.lock bash scripts/node-watch.sh --quiet-restart >> state/node-watch.log 2>&1 || <your alert command>
37 22 * * * cd /srv/sesen && SESEN_INVITE_FILE=state/smoke.code flock -n state/daily-check.lock /opt/node22/bin/node scripts/daily-check.mjs >> state/daily-check.log 2>&1 || <your alert command>
```

## 4. Back up and restore

The state that matters is in two Docker volumes and `state/`:

- `sesen_data`: the SQLite database (workers, tasks, ledger).
- `sesen_fnn`: the platform node's store and its encrypted key. Losing it with open channels loses the platform's
  side of those channels.
- `state/treasury.key`, `state/seeder.key`, `.env`: keep them 0600, never in git or an image.

Copy the database with SQLite's online backup (`sqlite3 <db> ".backup <file>"`) rather than copying the file while
the app writes.
