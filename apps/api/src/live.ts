import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import type { LivePayment, LiveResult, LiveView } from "./live-view.js";

export type { LivePayment, LiveResult, LiveView };

/**
 * The public proof wall /live (PRD 3.1 step 5): every task whose pay was locked to a worker over Fiber, what happened
 * to it, and the CKB testnet transactions that funded the workers' channels. Only public facts leave here: amounts,
 * payment hashes, times, funding transaction hashes, and the preimage of a task that is already paid (ADR 0037), so anyone
 * can check sha256(preimage) = payment hash. No preimage before the payment settled, no pseudonym, no node key. Runs by the scripted
 * live check (workers named `smoke-…`, ADR 0008) are real payments too, and are marked `automated`.
 */
interface TaskRow {
  payment_hash: string;
  preimage: string;
  kind: string;
  amount: number;
  status: string;
  locked_at: number;
  decided_at: number | null;
  paid_at: number | null;
  refunded_at: number | null;
  pseudonym: string;
}

const AUTOMATED = /^smoke-/;
const NOT_PAID = new Set(["failed", "abandoned", "expired"]);

function resultOf(r: TaskRow): LiveResult {
  if (r.paid_at !== null) return "paid";
  if (r.status === "passed") return "settling";
  // A worker who closed the tab leaves the lock on the node after the task ended: it is not cancelled until the refund.
  if (NOT_PAID.has(r.status) && r.refunded_at !== null) return "not_paid";
  return "locked";
}

export function liveView(db: Db, config: Pick<SesenConfig, "dinding">): LiveView {
  const rows = db
    .prepare(
      `select t.payment_hash, t.preimage, b.kind, t.amount, t.status, t.locked_at, t.decided_at, t.paid_at, t.refunded_at, w.pseudonym
       from tasks t join batches b on b.id = t.batch_id join workers w on w.id = t.worker_id
       where t.locked_at is not null order by t.locked_at desc, t.id desc limit ?`,
    )
    .all(config.dinding.bayaran_maks) as TaskRow[];
  const payments = rows.map((r): LivePayment => {
    const result = resultOf(r);
    return {
      paymentHash: r.payment_hash,
      kind: r.kind,
      amount: r.amount,
      result,
      lockedAt: r.locked_at,
      decidedAt: r.decided_at,
      paidAt: r.paid_at,
      settleMs: r.paid_at !== null && r.decided_at !== null ? r.paid_at - r.decided_at : null,
      automated: AUTOMATED.test(r.pseudonym),
      ...(result === "paid" ? { preimage: r.preimage } : {}),
    };
  });

  const sums = db
    .prepare(
      `select
         count(*) as locks,
         coalesce(sum(case when t.paid_at is not null then 1 else 0 end), 0) as paid,
         coalesce(sum(case when t.paid_at is not null then t.amount else 0 end), 0) as paidAmount,
         coalesce(sum(case when t.status in ('failed', 'abandoned', 'expired') and t.refunded_at is not null then 1 else 0 end), 0) as notPaid,
         coalesce(sum(case when t.paid_at is not null and w.pseudonym like 'smoke-%' then 1 else 0 end), 0) as automatedPaid
       from tasks t join workers w on w.id = t.worker_id where t.locked_at is not null`,
    )
    .get() as { locks: number; paid: number; paidAmount: number; notPaid: number; automatedPaid: number };

  const channelRows = db
    .prepare(
      `select c.funding_tx_hash, c.created_at, w.pseudonym from channels c join workers w on w.id = c.worker_id
       where c.funding_tx_hash is not null order by c.created_at desc, c.id desc limit ?`,
    )
    .all(config.dinding.saluran_maks) as { funding_tx_hash: string; created_at: number; pseudonym: string }[];
  const channelCount = (db.prepare("select count(*) as n from channels where funding_tx_hash is not null").get() as { n: number }).n;

  return {
    totals: { ...sums, channels: channelCount },
    payments,
    channels: channelRows.map((c) => ({ fundingTxHash: c.funding_tx_hash, openedAt: c.created_at, automated: AUTOMATED.test(c.pseudonym) })),
    refreshMs: config.dinding.semak_ms,
    rowsStep: config.dinding.papar_baris,
  };
}
