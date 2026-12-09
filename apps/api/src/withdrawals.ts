import { ckbToShannons } from "./amount.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import type { FiberAdapter, ParsedInvoice, PaymentStatus } from "./fiber.js";
import { account, balance, transfer } from "./ledger.js";
import { RequesterError } from "./requesters.js";

/**
 * Withdrawing unused money from a workspace (PRD 3.4 S3): the requester makes an invoice on their own Fiber node and
 * pastes it; the platform node pays it with send_payment. Only money that came in through a paid Fiber invoice can go
 * back out (demo credit never leaves the ledger), so the node never pays out more than this workspace paid in.
 *
 * Ledger: requester -> lock:withdraw:<id> when the payment starts; lock -> funding:fiber when the node reports
 * Success; lock -> requester when it reports Failed, or when the node has never heard of the payment after
 * `peminta.keluar_sabar_s` (the process stopped between saving the row and sending the payment).
 */
export interface Withdrawal {
  id: number;
  paymentHash: string;
  amount: number;
  status: "pending" | "paid" | "failed";
  createdAt: number;
  settledAt: number | null;
}

interface Row {
  id: number;
  payment_hash: string;
  amount: number;
  status: Withdrawal["status"];
  created_at: number;
  settled_at: number | null;
}

const view = (r: Row): Withdrawal => ({
  id: r.id,
  paymentHash: r.payment_hash,
  amount: r.amount,
  status: r.status,
  createdAt: r.created_at,
  settledAt: r.settled_at,
});

export const WITHDRAW_KIND = "withdraw.fiber";
export const WITHDRAW_REFUND_KIND = "withdraw.refund";
/** Fiber currency code of CKB testnet invoices; anything else is refused. */
const TESTNET_CURRENCY = "Fibt";
const LIST_MAX = 10;

/** Shannons this workspace can withdraw now: its balance, capped at Fiber money in minus withdrawals paid or pending. */
export function withdrawable(db: Db, requesterId: number): number {
  const fiberIn = (db.prepare("select coalesce(sum(amount), 0) as n from funding_invoices where requester_id = ? and status = 'paid'").get(requesterId) as { n: number }).n;
  const out = (db.prepare("select coalesce(sum(amount), 0) as n from withdrawals where requester_id = ? and status in ('pending', 'paid')").get(requesterId) as { n: number }).n;
  return Math.max(0, Math.min(balance(db, account.requester(requesterId)), fiberIn - out));
}

function checkInvoice(db: Db, config: SesenConfig, inv: ParsedInvoice): void {
  if (inv.currency !== TESTNET_CURRENCY) throw new RequesterError("bad_invoice", "only CKB testnet Fiber invoices can be paid");
  if (!Number.isSafeInteger(inv.amount) || inv.amount <= 0) throw new RequesterError("bad_invoice", "the invoice must name an amount");
  const own = config.nod.pubkey.toLowerCase().replace(/^0x/, "");
  if (inv.payeePubkey === own) throw new RequesterError("bad_invoice", "that invoice is the platform node's own");
  const used =
    db.prepare("select 1 from withdrawals where payment_hash = ?").get(inv.paymentHash) ??
    db.prepare("select 1 from funding_invoices where payment_hash = ?").get(inv.paymentHash) ??
    db.prepare("select 1 from tasks where payment_hash = ?").get(inv.paymentHash);
  if (used) throw new RequesterError("bad_invoice", "that invoice was already used");
  if (inv.amount < ckbToShannons(config.peminta.keluar_min_ckb)) {
    throw new RequesterError("bad_amount", `a withdrawal must be at least ${config.peminta.keluar_min_ckb} CKB`);
  }
}

/** Starts a withdrawal: checks the pasted invoice, locks the amount, and asks the platform node to pay it. */
export async function startWithdrawal(db: Db, config: SesenConfig, fiber: FiberAdapter, requesterId: number, invoice: unknown, at: number): Promise<Withdrawal> {
  const text = typeof invoice === "string" ? invoice.trim() : "";
  if (!text) throw new RequesterError("bad_invoice", "paste an invoice from your Fiber node");
  let inv: ParsedInvoice;
  try {
    inv = await fiber.parseInvoice(text);
  } catch {
    throw new RequesterError("bad_invoice", "that is not a Fiber invoice");
  }
  // The check and the lock run in one synchronous transaction, so two withdrawals cannot both spend the same money.
  const id = db.transaction(() => {
    checkInvoice(db, config, inv);
    if (inv.amount > withdrawable(db, requesterId)) throw new RequesterError("insufficient_funds", "the invoice is larger than the money you can withdraw");
    const rowId = Number(
      db
        .prepare("insert into withdrawals (requester_id, payment_hash, invoice, amount, status, created_at) values (?, ?, ?, ?, 'pending', ?)")
        .run(requesterId, inv.paymentHash, text, inv.amount, at).lastInsertRowid,
    );
    transfer(db, WITHDRAW_KIND, inv.paymentHash, account.requester(requesterId), account.withdrawLock(rowId), inv.amount, at);
    logEvent(db, "requester.withdraw", `requester:${requesterId}`, at, { paymentHash: inv.paymentHash, amount: inv.amount });
    return rowId;
  })();

  let status: PaymentStatus | null;
  try {
    status = (await fiber.sendPayment(text)).status;
  } catch {
    // The call may have failed after the node accepted the payment; ask before giving the money back.
    status = await afterSendError(fiber, inv.paymentHash);
  }
  settle(db, requesterId, id, status, at);
  return view(db.prepare("select * from withdrawals where id = ?").get(id) as Row);
}

/**
 * After a send_payment call that threw: the node's own status when it knows the payment, Failed when it has no record
 * of it, and null (still pending, settled by a later refresh) when the node cannot be asked either.
 */
async function afterSendError(fiber: FiberAdapter, paymentHash: string): Promise<PaymentStatus | null> {
  try {
    return (await fiber.getPayment(paymentHash))?.status ?? "Failed";
  } catch {
    return null;
  }
}

/** Applies a node payment status to a pending withdrawal; Created, Inflight or null leave it pending. */
function settle(db: Db, requesterId: number, id: number, status: PaymentStatus | null, at: number): void {
  if (status !== "Success" && status !== "Failed") return;
  db.transaction(() => {
    const r = db.prepare("update withdrawals set status = ?, settled_at = ? where id = ? and status = 'pending' returning amount, payment_hash").get(
      status === "Success" ? "paid" : "failed",
      at,
      id,
    ) as { amount: number; payment_hash: string } | undefined;
    if (!r) return;
    const to = status === "Success" ? account.funding("fiber") : account.requester(requesterId);
    transfer(db, status === "Success" ? WITHDRAW_KIND : WITHDRAW_REFUND_KIND, r.payment_hash, account.withdrawLock(id), to, r.amount, at);
    logEvent(db, status === "Success" ? "requester.withdraw_paid" : "requester.withdraw_failed", `requester:${requesterId}`, at, { paymentHash: r.payment_hash, amount: r.amount });
  })();
}

/** Asks the node about every pending withdrawal of the workspace and returns the latest withdrawals. */
export async function refreshWithdrawals(db: Db, config: SesenConfig, fiber: FiberAdapter | undefined, requesterId: number, at: number): Promise<Withdrawal[]> {
  const pending = db.prepare("select id, payment_hash, created_at from withdrawals where requester_id = ? and status = 'pending'").all(requesterId) as Row[];
  for (const p of fiber ? pending : []) {
    const found = await (fiber as FiberAdapter).getPayment(p.payment_hash).catch(() => undefined);
    if (found === undefined) continue;
    if (found) settle(db, requesterId, p.id, found.status, at);
    else if (at - p.created_at > config.peminta.keluar_sabar_s * 1000) settle(db, requesterId, p.id, "Failed", at);
  }
  const rows = db.prepare("select * from withdrawals where requester_id = ? order by id desc limit ?").all(requesterId, LIST_MAX) as Row[];
  return rows.map(view);
}
