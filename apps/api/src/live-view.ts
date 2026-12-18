/**
 * Shape of the proof wall answer (/api/live). Types only and no imports, so the web app can import it too
 * (apps/web/src/lib/live.ts) and the two sides cannot drift apart.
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
  /**
   * Only when result is "paid": the 32-byte secret whose sha256 is paymentHash. Once the payment has settled it no longer
   * protects anything, and anyone can check it against the hash (docs/decisions/0037).
   */
  preimage?: string;
}

export interface LiveChannel {
  fundingTxHash: string;
  openedAt: number;
  automated: boolean;
}

export interface LiveView {
  /** locks = every task ever locked; payments holds only the newest dinding.bayaran_maks of them. */
  totals: { locks: number; paid: number; paidAmount: number; notPaid: number; channels: number; automatedPaid: number };
  payments: LivePayment[];
  channels: LiveChannel[];
  refreshMs: number;
  /** Rows each list on /live shows first, and adds per tap of its button (config dinding.papar_baris). */
  rowsStep: number;
}
