# 0005. API core: schema, ledger, task states, check and the Fiber adapter seam

Date: 2026-12-08 · Status: accepted

## Decision

- **Schema** (`apps/api/src/migrations.ts`): numbered migrations tracked in SQLite `user_version`, applied when the
  database opens; a database newer than the build refuses to start. Tables use English names; the product spec's
  data list maps one to one: workers, invite_codes, seeds, channels, requesters, batches, items, tasks (+ task_items),
  answers, ledger (ledger_tx + ledger_entries) and events. Amounts are whole shannons, times Unix milliseconds.
  Shipped migrations are never edited, and later ones must not rebuild a table that has children.
- **Ledger** (`apps/api/src/ledger.ts`): double entry; every transaction sums to zero or is refused. Accounts:
  `funding:<source>`, `requester:<id>`, `lock:task:<id>`, `worker:<id>`, `fee:platform`.
- **Money follows the chain, not the task state.** pay + fee moves from the requester to `lock:task:<id>` only after
  the platform node accepts the hold-invoice payment. It leaves the lock only when the platform node reports the
  payment `Success` (worker + fee) or `Failed` (back to the requester), through `reconcile`. A task that passed but
  whose invoice was never settled is therefore refunded, and a settlement without a pass is logged as an invariant
  breach while the ledger still records where the money went.
- **Task states** (`apps/api/src/task-state.ts`): requested → locked → submitted → passed | failed; requested or
  locked → abandoned | expired. One active task per worker, enforced in code and by a partial unique index.
- **Check** (`apps/api/src/check.ts`, K-8): complete → minimum time → gold answer, first failing rule is the reason.
  Answers compare in a canonical form (sets unordered, case and outer spaces ignored).
- **Preimage**: 32 random bytes per task from the server; only its sha256 goes to the browser. The task view adds
  the preimage only when the status is `passed`. A test walks every registered route in every other state.
- **Fiber adapter** (`apps/api/src/fiber.ts`): the API needs `parseInvoice`, `sendPayment`, `getPayment` from the
  platform node. The stand-in lives in `apps/api/test/support/` only; `buildApp` throws when `NODE_ENV=production`
  and the adapter kind is not `fnn`. With no adapter, task endpoints answer 503 (the live deploy until the fnn
  adapter lands).
- **Worker identity** (K-17): pseudonym + node public key; the session token is returned once and stored as sha256.

## Why

Smallest design that keeps the platform from paying for unchecked work and keeps every shannon accounted for, with
the decision logic testable without a network.

## Undo

Revert the commits that add these files. Earlier builds do not read these tables, so a database that was already
migrated keeps working with them; no data step is needed.
