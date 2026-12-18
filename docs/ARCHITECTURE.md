# Architecture

How Sesen uses Fiber Network, what each part trusts, and where it stops. Everything here runs on **CKB testnet**.
Measured numbers live in [TEST-RESULTS.md](TEST-RESULTS.md); decisions and their undo steps in
[decisions/](decisions/).

## Parts

```mermaid
flowchart LR
  subgraph Phone["Worker's phone (browser)"]
    PWA["Sesen web app<br/>React + Vite"]
    WN["Worker Fiber node<br/>fiber-js 0.10.1 (WASM)<br/>keys in IndexedDB"]
    PWA --- WN
  end
  subgraph Host["Server (two containers)"]
    APP["sesen-app<br/>Fastify API + SQLite ledger<br/>seed wallet key"]
    FNN["sesen-fnn<br/>fnn 0.10.1<br/>treasury key"]
    APP -- "JSON-RPC, private network only" --> FNN
  end
  CKB[("CKB testnet")]
  PWA -- "HTTPS /api" --> APP
  WN -- "WSS P2P: channel + payments" --> FNN
  APP -- "seed / funding signature" --> CKB
  FNN -- "channel funding, close" --> CKB
  WN -- "reads chain" --> CKB
```

| Part | Code | Holds |
|---|---|---|
| Worker web app | `apps/web` | Screens in Malay and English (`apps/web/src/locales/`), task card, wallet, requester workspace, proof wall |
| Worker Fiber node | `apps/web/src/node/` (`fiber-node.ts`, `keystore.ts`) | The worker's node keys (made in the browser, stored in IndexedDB, never sent to the server) |
| API | `apps/api/src` | Workers (pseudonym + node public key), batches, tasks, answers, a double-entry ledger, the seed wallet key |
| Platform Fiber node | `infra/Dockerfile.fnn`, `infra/fnn-entrypoint.sh` | The treasury key; one channel per worker; pays every hold invoice |
| Config | `config/sesen.json`, `config/tugasan/*.json` | Every amount, limit and switch; the task templates |

The fnn JSON-RPC listens only inside a Docker network marked `internal`; browsers reach the node only through its
P2P WebSocket (`wss://sesen-node.sasateguh.com`). Hosting details: [ADR 0003](decisions/0003-hosting.md).

## Onboarding a worker (level L1)

1. The browser starts its own Fiber node with fresh keys ([ADR 0002](decisions/0002-fiber-level.md)).
2. The worker passes a four-question eligibility quiz (`config/kuiz-kelayakan.json`).
3. The browser asks for funding. With direct funding on (`dana_luar.aktif`, [ADR 0015](decisions/0015-direct-channel-funding.md)),
   the browser node builds a channel-funding transaction from the platform seed wallet's cells; the API signs only the
   seed wallet's inputs and refuses one that takes more than `dana_pekerja_ckb` plus a fee cap; the browser node
   broadcasts it. One CKB transaction both funds the worker and opens the channel. If that path is busy or fails, the
   API sends a separate on-chain seed (`benih_ckb`) and the browser node opens the channel with it
   ([ADR 0007](decisions/0007-worker-onboarding.md)).
4. The platform node auto-accepts the channel and adds its own capacity
   (`auto_terima.auto_accept_channel_ckb_funding_amount`). The worker counts as ready only when the platform node
   itself reports `ChannelReady` for that peer.

Seeds are limited per worker, per day and per network (`benih_had_sehari`, `benih_had_setiap_ip_sehari`); invite
codes gate setup while `gerbang_jemputan` is on.

## One task (hold invoice)

```mermaid
sequenceDiagram
  participant W as Worker node (browser)
  participant A as Sesen API
  participant P as Platform node (fnn)
  A->>A: pick task, make 32-byte preimage, keep it
  A-->>W: task + payment hash (sha256 of preimage)
  W->>W: new_invoice(hash, pay) — hold invoice
  W->>A: invoice
  A->>A: reserve pay + fee: requester → lock:task (one DB transaction)
  A->>P: send_payment(invoice)
  P-->>W: HTLC arrives; invoice status Received (locked)
  W->>A: answers
  A->>A: check: complete → minimum time → gold answers
  alt pass
    A-->>W: preimage
    W->>W: settle_invoice(hash, preimage) — Paid
    A->>P: get_payment → Success; lock → worker + fee
  else fail, abandon or expiry
    W->>W: cancel_invoice — nothing moves
    A->>P: get_payment → Failed; lock → requester
  end
```

- **The preimage never reaches the browser before a pass.** The API stores it per task; the task view adds it only
  when the status is `passed`. A test walks every registered route in every other state
  ([ADR 0005](decisions/0005-api-core.md)).
- **Money follows the node, not the task state.** Funds leave the task lock only when the platform node reports the
  payment `Success` (to worker and fee) or `Failed` (back to the requester), through `TaskService.reconcile`
  (`apps/api/src/tasks.ts`).
- **Reserve before paying.** The claim on the task and the move of pay + fee into the lock are one SQLite
  transaction made before `send_payment`, so two requests cannot lock the same task or overspend a requester
  ([ADR 0006](decisions/0006-reserve-before-pay.md)).
- **The check** (`apps/api/src/check.ts`) is automatic and published: every item answered, at least
  `masa_minimum_tugasan_s` seconds, hidden gold items right. The first failing rule is shown to the worker.
- **A closed tab** cancels its invoice on `pagehide`; a reloaded page resumes the open task.

Pay per task and platform fee come from config (`bayaran_tugasan_ckb`, `yuran_platform_peratus`).

## Wallet and withdrawal

- The balance shown is the worker channel's `local_balance` as the worker's own node reports it; the server ledger is
  not shown as the worker's money ([ADR 0009](decisions/0009-wallet-and-task-kinds.md)).
- **Withdraw** closes the channel cooperatively; the closing transaction pays the worker's balance on chain to the
  address the worker typed (checked in the browser, RFC 0021 full format).
- **Recovery file**: the node keys and session, made and read in the browser only. It does not hold channel state.

## Requesters

A requester workspace is funded by demo credit or by a Fiber invoice the platform node issues and another Fiber node
pays ([ADR 0010](decisions/0010-requester-workspace.md)). A batch locks pay + fee per task as workers take them.
Unused Fiber money can leave through an invoice from the requester's own node; demo credit never leaves
([ADR 0016](decisions/0016-requester-withdrawal.md)). Export gives the answers and per-item agreement; automated
smoke workers are excluded.

## Proof wall

`/api/live` returns and `/live` lists, `dinding.papar_baris` at a time, the newest `dinding.bayaran_maks` locked payments with their payment hashes and status (a line says
how many of all locks it shows), the newest `dinding.saluran_maks` on-chain funding transactions with explorer links,
totals over every lock, and the table of what is real ([ADR 0011](decisions/0011-proof-wall-guide-admin.md)). It reads the
platform's own records, refreshed every `dinding.semak_ms`.

## Trust model

- A worker cannot claim pay without the preimage; the platform cannot spend money that is locked to a worker's
  invoice.
- The platform holds the preimage, so **the platform decides pass or fail**. The rules are automatic, published, and
  the reason for a failure is shown. This is not trustless escrow. It is better than the usual arrangement because the
  money is proven to exist and is locked before the work starts.
- A requester's money is held by the platform while a batch runs. Pay a worker has received sits in the worker's own
  channel.
- Known limits: a lock left behind when a tab closes stays until the worker comes back or the payment's time limit
  ends (10.7 to 314.7 hours in 37 measured locks, [TEST-RESULTS.md](TEST-RESULTS.md)); after that the node can close the
  channel on its own. The server keeps asking the node and returns the requester's money when the payment has failed
  ([ADR 0022](decisions/0022-locks-left-behind.md)). Each worker has at most one task locked, which caps that exposure at one task's pay. Losing
  browser data without the recovery file means the channel balance cannot be claimed.

## Ledger

Double entry in SQLite (`apps/api/src/ledger.ts`); every transaction sums to zero or is refused. Accounts:
`funding:<source>`, `requester:<id>`, `lock:task:<id>`, `lock:withdraw:<id>`, `worker:<id>`, `fee:platform`.
Amounts are whole shannons. `scripts/payment-reconcile.sh` compares each decided task, its lock account and the
platform node's `get_payment` result (H3 in [TEST-RESULTS.md](TEST-RESULTS.md)).

## Repository layout

| Path | What it holds |
|---|---|
| `apps/web` | Vite + React + TypeScript installable web app and the browser Fiber node; text in `src/locales/en.json` and `src/locales/ms.json` |
| `apps/api` | Fastify server: tasks, ledger, Sesen node client, static files, cross-origin isolation headers |
| `config/sesen.json` | Every value that may change without a code change (pay, fee, limits, switches); task templates in `config/tugasan/` |
| `infra`, `deploy` | Container images, compose file, deploy with rollback |
| `spike` | The P0 test that chose the Fiber level, kept as evidence |
| `e2e`, `tests` | Playwright tests and repository-level tests |

## Limits

- Testnet only. Testnet CKB has no value; there is no conversion to ringgit or rupiah.
- Level L1 needs a browser that runs the fiber-js WASM node with cross-origin isolation (COOP/COEP headers).
- The treasury pays for each worker's start (`dana_pekerja_ckb`) and locks platform capacity in each channel
  (`auto_terima`); at scale this is a capital cost the operator carries ([GTM-ROADMAP.md](GTM-ROADMAP.md)).
- One platform node is a single point of failure for payments; the API answers 503 on task endpoints when it is down.
- Payments are in CKB. Paying in a stable asset over a UDT channel (RUSD) is not built.
