# 0036. Platform node status in /api/health, and a node kill test

Date: 2026-12-17. Status: accepted.

## Why

`GET /api/health` said only whether the app and its database were up (`ok`, `mod`, `rangkaian`). Whether Sesen's own
Fiber node answered was visible on the admin screen only, so a judge or a monitor could not tell a healthy app with a
dead node from a healthy pair. And nothing had shown what happens to a locked task payment when that node is killed
outright, as a crash or an out-of-memory kill would do.

## Decision

- `GET /api/health` (no new route) adds `node`: `reachable`, `version`, `channels`, `peers`, `checkedAt`, read from the
  node's own `node_info`. Nothing else: no balance, address, node id or key. The app asks the node at most once per
  `pantau.nod_status_cache_s` seconds (config) and shares one request between callers. A node that does not answer
  gives `reachable: false` with the other readings `null`; `ok` stays about the app and its database, so a container
  health check never restarts the app because of the node. Block height is not included: fnn 0.10.1 `node_info`
  does not report it, and asking the CKB RPC from a health check would add an outside dependency.
- The evidence index gets a "Platform node now" box that reads `/api/health` in the reader's browser
  (`scripts/evidence-node.js`, copied to `evidence/node-status.js` at build time). The page text stays when the request
  fails, so the static page never breaks.
- `scripts/node-kill-test.sh` drives one scripted worker (`smoke-...`, a new invite code) through
  `pantau.uji_bunuh_larian` paid tasks on the live site. It sends SIGKILL to the node while a payment is locked (every
  run but the last) or right after the answers are sent (the last run), starts it again and requires PAID — or, in the
  last run only, the lock given back — plus `scripts/payment-reconcile.sh` without a mismatch. It holds the node watch
  lock, refuses to kill while any task of a real person is in progress, keeps `pantau.uji_bunuh_jarak_s` between kills
  and stops at the first failure or when the node is not back within `pantau.uji_bunuh_kembali_s`. It is run by hand,
  never from the test gate or cron.

## How to undo

Revert the `node` field in `apps/api/src/app.ts` (and `apps/api/src/node-status.ts`); `/api/health` answers as before.
Remove the box from `scripts/build-evidence.mjs` and run it again. The kill test is a script only: delete it.
