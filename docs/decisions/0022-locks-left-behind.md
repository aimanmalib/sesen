# 0022. Locks left behind by a closed tab

Date: 2026-12-15 · Status: accepted · Adds to the known limits in `docs/ARCHITECTURE.md`

## Context

`scripts/pilot-metrics.sh` showed one automated task as still locked. `scripts/payment-reconcile.sh` named it: task
169, expired on 2026-12-14, whose payment the platform node still reports as `Inflight`. A test machine was shut down
while the task was locked, so no browser was left to cancel the invoice (`docs/TEST-RESULTS.md`, «Lock left behind»).

The wait on the node is expected: a hold invoice ends when the payee settles or cancels it, or when the payment's
own time limit ends. Looking at it found three faults of ours:

1. **The ledger would never follow.** The server asked the node about a payment only when the worker's page asked the
   server. With the page gone, the requester's 2.2 CKB would have stayed in the task's lock account even after the node
   had the money back.
2. **The proof wall counted it as «Locks cancelled»** because the task had expired, although the lock was still held.
3. **The documented time limit was wrong.** It said at least 16 hours. Our invoices ask for 2 h 40 min and the paying
   node adds a multiple of 4 hours; the measured range is 10.7 to 314.7 hours.

## Decision

- The server looks again at every decided task that still holds locked funds: at start and every
  `tugasan.sapu_kunci_s` seconds (`apps/api/src/lock-sweep.ts`). It moves money only when the node reports `Success`
  or `Failed`, by the same `reconcile` the worker's page uses.
- The proof wall shows a task as cancelled only after its refund; until then it is «Locked now».
- The texts give the measured range.

Not chosen: closing the worker's channel to force the lock out. It would end the channel of a worker who may return,
and one task's pay is the most a worker can leave locked.

## Undo

Remove the `startLockSweep` line in `apps/api/src/server.ts`. The proof wall rule is the `refunded_at` condition in
`apps/api/src/live.ts`.
