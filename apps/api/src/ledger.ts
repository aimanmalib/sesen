import type { Db } from "./db.js";

/**
 * Double-entry ledger. Every transaction is a set of entries whose amounts sum to zero; an account's balance is the
 * sum of its entries. Amounts are integer shannons.
 *
 * Accounts:
 *   funding:<source>   money entering from outside (demo credit, a paid Fiber invoice); goes negative by design
 *   requester:<id>     a requester's spendable balance (held by the platform node, K-9)
 *   lock:task:<id>     pay + fee locked for one task while its hold invoice is in flight
 *   lock:withdraw:<id> a requester withdrawal while the platform node pays the requester's invoice
 *   worker:<id>        paid to the worker's own channel
 *   fee:platform       platform fee earned
 */
export const account = {
  funding: (source: string) => `funding:${source}`,
  requester: (id: number) => `requester:${id}`,
  lock: (taskId: number) => `lock:task:${taskId}`,
  withdrawLock: (withdrawalId: number) => `lock:withdraw:${withdrawalId}`,
  worker: (id: number) => `worker:${id}`,
  fee: "fee:platform",
} as const;

export interface Entry {
  account: string;
  amount: number;
}

export class LedgerError extends Error {
  override name = "LedgerError";
}

/** Records one balanced transaction and returns its id. Call inside the caller's DB transaction when it is part of one. */
export function post(db: Db, kind: string, ref: string, entries: readonly Entry[], at: number): number {
  const nonZero = entries.filter((e) => e.amount !== 0);
  if (nonZero.length < 2) throw new LedgerError(`${kind}: a transaction needs at least two non-zero entries`);
  for (const e of nonZero) {
    if (!Number.isSafeInteger(e.amount)) throw new LedgerError(`${kind}: amounts must be whole shannons`);
  }
  const sum = nonZero.reduce((s, e) => s + e.amount, 0);
  if (sum !== 0) throw new LedgerError(`${kind}: entries sum to ${sum}, not 0`);
  const txId = Number(db.prepare("insert into ledger_tx (kind, ref, created_at) values (?, ?, ?)").run(kind, ref, at).lastInsertRowid);
  const ins = db.prepare("insert into ledger_entries (tx_id, account, amount) values (?, ?, ?)");
  for (const e of nonZero) ins.run(txId, e.account, e.amount);
  return txId;
}

/** Moves `amount` from one account to another as a two-entry transaction. */
export function transfer(db: Db, kind: string, ref: string, from: string, to: string, amount: number, at: number): number {
  return post(db, kind, ref, [{ account: from, amount: -amount }, { account: to, amount }], at);
}

export function balance(db: Db, acct: string): number {
  const row = db.prepare("select coalesce(sum(amount), 0) as b from ledger_entries where account = ?").get(acct) as { b: number };
  return row.b;
}

/** Ids of transactions whose entries do not sum to zero. Empty in a healthy ledger. */
export function unbalancedTransactions(db: Db): number[] {
  const rows = db
    .prepare("select tx_id from ledger_entries group by tx_id having sum(amount) <> 0")
    .all() as { tx_id: number }[];
  return rows.map((r) => r.tx_id);
}

/** Sum over every account. Zero in a healthy ledger. */
export function ledgerTotal(db: Db): number {
  return (db.prepare("select coalesce(sum(amount), 0) as t from ledger_entries").get() as { t: number }).t;
}
