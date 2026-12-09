# 0016. Requester withdrawal: the platform node pays an invoice from the requester's own Fiber node (stretch S3)

Date: 2026-12-09 · Status: accepted

## Context

PRD 3.4 S3: a requester takes unused money out of a workspace through a Fiber invoice. Money in a workspace is ledger
money held by the platform node (K-9, ADR 0010); it arrives as demo credit or through a paid Fiber invoice from the
platform node. The PRD does not say which money may leave, how a payment in flight is shown, or what happens when the
node's answer is lost.

## Decision

- **Flow.** The requester makes an invoice on their own CKB testnet Fiber node, with an amount, and pastes it on
  `/request`. `POST /api/requester/withdrawals` parses it with the platform node (`parse_invoice`), checks it, locks
  the amount and calls `send_payment`. `GET /api/requester/withdrawals` asks the node (`get_payment`) about pending
  ones; the page polls while one is pending.
- **Only Fiber money leaves.** Withdrawable = the balance, capped at the workspace's paid Fiber invoices minus its
  withdrawals paid or pending. Demo credit never leaves the ledger, so the node never pays out more than this
  workspace paid in. Spent money is gone from the balance first, so the cap is never above what is left.
- **Checks.** Currency `Fibt` (CKB testnet) only; the invoice must name an amount of at least `peminta.keluar_min_ckb`;
  not the platform node's own invoice (`nod.pubkey`); a payment hash never used before by a withdrawal, a funding
  invoice or a task. The check and the lock run in one synchronous database transaction, so two withdrawals cannot
  spend the same money.
- **Ledger.** `requester:<id>` → `lock:withdraw:<id>` when the payment starts; lock → `funding:fiber` on `Success`
  (the money goes back out the way it came in); lock → requester on `Failed`.
- **Lost answers.** When `send_payment` throws, the API asks `get_payment`: the node's status if it knows the
  payment, `Failed` (money back) if it has no record, still pending if the node cannot be asked. A pending row the node
  has never heard of fails only after `peminta.keluar_sabar_s`, so a refresh that runs while `send_payment` is still in
  progress cannot give the money back twice.
- **Records.** Migration 8 adds the `withdrawals` table, with a down step for a rollback.

## Not built

S1 (RUSD over a UDT channel) stays out of scope for the reason in ADR 0015: testnet RUSD needs an owner wallet step.

## Undo

Remove the two `/api/requester/withdrawals` routes in `apps/api/src/routes-requester.ts` and the `WithdrawPanel` in
`apps/web/src/pages/Request.tsx`. A rollback to the build before this one steps the schema down from 8 to 7
(`deploy/deploy.sh --rollback`); pending withdrawals keep their ledger lock rows, so check none is pending first
(`select count(*) from withdrawals where status = 'pending'`).
