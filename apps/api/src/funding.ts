import { ckbToShannons } from "./amount.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import type { FiberAdapter } from "./fiber.js";
import { account, transfer } from "./ledger.js";
import { RequesterError } from "./requesters.js";

/**
 * Adding money to a workspace with a Fiber invoice (PRD 3.2 a): the platform node issues an ordinary invoice that
 * any testnet Fiber node can pay. When the node reports it Paid, the amount is credited to the workspace once
 * (the row moves open -> paid inside the same database transaction as the ledger entry).
 */
export interface FundingInvoice {
  paymentHash: string;
  invoice: string;
  amount: number;
  status: "open" | "paid" | "closed";
  createdAt: number;
  expiresAt: number;
  paidAt: number | null;
}

interface Row {
  payment_hash: string;
  invoice: string;
  amount: number;
  status: FundingInvoice["status"];
  created_at: number;
  expires_at: number;
  paid_at: number | null;
}

const view = (r: Row): FundingInvoice => ({
  paymentHash: r.payment_hash,
  invoice: r.invoice,
  amount: r.amount,
  status: r.status,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
  paidAt: r.paid_at,
});

export const FUNDING_KIND = "fund.fiber";
/** Invoices listed per workspace, newest first. */
const LIST_MAX = 10;

export async function issueFundingInvoice(db: Db, config: SesenConfig, fiber: FiberAdapter, requesterId: number, ckb: unknown, at: number): Promise<FundingInvoice> {
  const p = config.peminta;
  const n = Number(ckb);
  if (!Number.isFinite(n) || n < p.invois_min_ckb || n > p.invois_maks_ckb) {
    throw new RequesterError("bad_amount", `amount must be between ${p.invois_min_ckb} and ${p.invois_maks_ckb} CKB`);
  }
  const amount = ckbToShannons(n);
  const { invoice, paymentHash } = await fiber.issueInvoice({ amount, description: `Sesen workspace ${requesterId}`, expirySeconds: p.invois_tamat_s });
  const expiresAt = at + p.invois_tamat_s * 1000;
  db.prepare("insert into funding_invoices (requester_id, payment_hash, invoice, amount, status, created_at, expires_at) values (?, ?, ?, ?, 'open', ?, ?)").run(
    requesterId,
    paymentHash,
    invoice,
    amount,
    at,
    expiresAt,
  );
  logEvent(db, "requester.invoice", `requester:${requesterId}`, at, { paymentHash, amount });
  return { paymentHash, invoice, amount, status: "open", createdAt: at, expiresAt, paidAt: null };
}

/** Asks the node about every open invoice of the workspace, credits the paid ones, and returns the latest invoices. */
export async function refreshFundingInvoices(db: Db, fiber: FiberAdapter | undefined, requesterId: number, at: number): Promise<FundingInvoice[]> {
  const open = db.prepare("select payment_hash from funding_invoices where requester_id = ? and status = 'open'").all(requesterId) as { payment_hash: string }[];
  for (const { payment_hash } of fiber ? open : []) {
    const status = await (fiber as FiberAdapter).invoiceStatus(payment_hash).catch(() => undefined);
    if (status === "Paid") creditPaid(db, requesterId, payment_hash, at);
    else if (status === "Cancelled" || status === "Expired" || status === null) {
      db.prepare("update funding_invoices set status = 'closed' where payment_hash = ? and status = 'open'").run(payment_hash);
    }
  }
  const rows = db.prepare("select * from funding_invoices where requester_id = ? order by id desc limit ?").all(requesterId, LIST_MAX) as Row[];
  return rows.map(view);
}

function creditPaid(db: Db, requesterId: number, paymentHash: string, at: number): void {
  db.transaction(() => {
    const r = db.prepare("update funding_invoices set status = 'paid', paid_at = ? where payment_hash = ? and status = 'open' returning amount").get(at, paymentHash) as
      | { amount: number }
      | undefined;
    if (!r) return;
    transfer(db, FUNDING_KIND, paymentHash, account.funding("fiber"), account.requester(requesterId), r.amount, at);
    logEvent(db, "requester.invoice_paid", `requester:${requesterId}`, at, { paymentHash, amount: r.amount });
  })();
}
