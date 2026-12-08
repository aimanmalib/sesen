# 0006. Reserve the requester's funds and claim the task before paying the hold invoice

Date: 2026-12-08 · Status: accepted

Supersedes: the "pay + fee moves ... only after the platform node accepts the hold-invoice payment" bullet of 0005.

## Context

0005 checked the task state and the requester's balance, awaited `sendPayment`, then moved pay + fee into the lock
without checking again. A real node takes time to route a payment, so two requests could pass the same check while
the first one waited. Measured with a stand-in node that waits 50 ms: two invoices for one task locked twice
(2 × pay + fee in the lock, the surplus never released by `reconcile`), and two workers on a requester funded for one
task both locked, leaving the requester's balance negative, meaning the platform paid for unfunded work.

## Decision

- `attachInvoice` reserves first, in one DB transaction and before any call to the node: set the task's `invoice`
  column only `where status = 'requested' and invoice is null` (exactly one row must change), refuse when the task's
  lock account is not zero, refuse when the requester's balance cannot cover pay + fee, then move pay + fee from the
  requester to `lock:task:<id>`. The losing request gets `wrong_state` or `insufficient_funds` (HTTP 409).
- Only then is `sendPayment` called. When the node answers with a status other than `Inflight` or `Success`, a
  compensating transaction (`task.unreserve`) returns the lock to the requester and clears the claim, so the task can
  take a new invoice. When `sendPayment` throws, the reservation is returned only if the node reports no payment or a
  failed one for that hash; otherwise it stays held and `reconcile` follows the node as before.
- No new task state: the claim is the `invoice` column on a `requested` task. This avoids a migration that rebuilds
  the `tasks` table (its `status` check constraint) and its children.
- `pickTask` counts pay + fee of the requester's tasks that are handed out but not yet reserved against its balance,
  so a requester funded for one task is not offered to a second worker.

## Why

The check and the money move must be one step; SQLite transactions are serialised, so the claim update and the
ledger transfer cannot interleave with another request's.

## Undo

Revert the commit that adds this file. No schema change and no data step: rows with `invoice` set keep working
under the 0005 code.
