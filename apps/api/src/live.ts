import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";

/**
 * The public proof wall /live (PRD 3.1 step 5): every task whose pay was locked to a worker over Fiber, what happened
 * to it, and the CKB testnet transactions that funded the workers' channels. Only public facts leave here: amounts,
 * payment hashes, times, funding transaction hashes. No preimage, no pseudonym, no node key. Runs by the scripted
 * live check (workers named `smoke-…`, ADR 0008) are real payments too, and are marked `automated`.
 */
export type LiveResult = "paid" | "settling" | "not_paid" | "locked";

export interface LivePayment {
  paymentHash: string;
  kind: string;
  /** Shannons paid to the worker (the platform fee is not part of the payment). */
  amount: number;
  result: LiveResult;
  lockedAt: number;
  decidedAt: number | null;
  paidAt: number | null;
  /** Settle time: from the platform's decision to the node confirming the payment (ms). */
  settleMs: number | null;
  automated: boolean;
}

export interface LiveChannel {
  fundingTxHash: string;
  openedAt: number;
  automated: boolean;
}

export interface LiveView {
  totals: { paid: number; paidAmount: number; notPaid: number; channels: number; automatedPaid: number };
  payments: LivePayment[];
  channels: LiveChannel[];
  refreshMs: number;
}

interface TaskRow {
  payment_hash: string;
  kind: string;
  amount: number;
  status: string;
  locked_at: number;
  decided_at: number | null;
  paid_at: number | null;
  pseudonym: string;
}

const AUTOMATED = /^smoke-/;
const NOT_PAID = new Set(["failed", "abandoned", "expired"]);

function resultOf(r: TaskRow): LiveResult {
  if (r.paid_at !== null) return "paid";
  if (r.status === "passed") return "settling";
  if (NOT_PAID.has(r.status)) return "not_paid";
  return "locked";
}

export function liveView(db: Db, config: Pick<SesenConfig, "dinding">): LiveView {
  const rows = db
    .prepare(
      `select t.payment_hash, b.kind, t.amount, t.status, t.locked_at, t.decided_at, t.paid_at, w.pseudonym
       from tasks t join batches b on b.id = t.batch_id join workers w on w.id = t.worker_id
       where t.locked_at is not null order by t.locked_at desc, t.id desc limit ?`,
    )
    .all(config.dinding.bayaran_maks) as TaskRow[];
  const payments = rows.map((r) => ({
    paymentHash: r.payment_hash,
    kind: r.kind,
    amount: r.amount,
    result: resultOf(r),
    lockedAt: r.locked_at,
    decidedAt: r.decided_at,
    paidAt: r.paid_at,
    settleMs: r.paid_at !== null && r.decided_at !== null ? r.paid_at - r.decided_at : null,
    automated: AUTOMATED.test(r.pseudonym),
  }));

  const sums = db
    .prepare(
      `select
         coalesce(sum(case when t.paid_at is not null then 1 else 0 end), 0) as paid,
         coalesce(sum(case when t.paid_at is not null then t.amount else 0 end), 0) as paidAmount,
         coalesce(sum(case when t.status in ('failed', 'abandoned', 'expired') then 1 else 0 end), 0) as notPaid,
         coalesce(sum(case when t.paid_at is not null and w.pseudonym like 'smoke-%' then 1 else 0 end), 0) as automatedPaid
       from tasks t join workers w on w.id = t.worker_id where t.locked_at is not null`,
    )
    .get() as { paid: number; paidAmount: number; notPaid: number; automatedPaid: number };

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
  };
}
