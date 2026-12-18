import type { Db } from "./db.js";

/**
 * Payment proofs for the evidence page /evidence/proofs.html (ADR 0037): every task the platform node saw paid, with the
 * preimage whose sha256 is its payment hash. Read only. Tasks that are not paid (locked, settling, cancelled) never
 * appear, and neither does a pseudonym, a node key or an invoice (an invoice carries the payee node's key).
 */
export interface PaymentProof {
  paymentHash: string;
  preimage: string;
  amount: number;
  kind: string;
  paidAt: number;
  automated: boolean;
}

export interface ProofsExport {
  exportedAt: number;
  count: number;
  proofs: PaymentProof[];
}

export function paymentProofs(db: Db, now: number): ProofsExport {
  const rows = db
    .prepare(
      `select t.payment_hash, t.preimage, t.amount, b.kind, t.paid_at, w.pseudonym
       from tasks t join batches b on b.id = t.batch_id join workers w on w.id = t.worker_id
       where t.paid_at is not null order by t.paid_at desc, t.id desc`,
    )
    .all() as { payment_hash: string; preimage: string; amount: number; kind: string; paid_at: number; pseudonym: string }[];
  const proofs = rows.map((r) => ({
    paymentHash: r.payment_hash,
    preimage: r.preimage,
    amount: r.amount,
    kind: r.kind,
    paidAt: r.paid_at,
    automated: r.pseudonym.startsWith("smoke-"),
  }));
  return { exportedAt: now, count: proofs.length, proofs };
}
