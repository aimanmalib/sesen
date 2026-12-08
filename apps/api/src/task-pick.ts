import type { Db } from "./db.js";
import { account, balance } from "./ledger.js";
import { feeFor } from "./amount.js";

export interface PickedBatch {
  batchId: number;
  requesterId: number;
  pay: number;
  fee: number;
  /** Item ids in the order the worker sees them; exactly one is a gold item. */
  itemIds: number[];
}

/**
 * Chooses the items for one task: one hidden gold item plus (size - 1) ordinary items from the first running batch
 * whose requester can cover pay + fee on top of what its other unreserved tasks already promise. Ordinary items the worker has seen are skipped, and an item is not handed out
 * again once `redundancy` tasks that are active or passed include it. `randomInt(n)` places the gold item.
 */
export function pickTask(
  db: Db,
  workerId: number,
  size: number,
  feePercent: number,
  randomInt: (n: number) => number,
): PickedBatch | null {
  const batches = db
    .prepare("select id, requester_id, pay, redundancy from batches where status = 'running' order by id")
    .all() as { id: number; requester_id: number; pay: number; redundancy: number }[];

  const ordinary = db.prepare(`
    select i.id from items i
    where i.batch_id = ? and i.gold_answer is null
      and not exists (select 1 from task_items ti join tasks t on t.id = ti.task_id where ti.item_id = i.id and t.worker_id = ?)
      and (select count(*) from task_items ti join tasks t on t.id = ti.task_id
           where ti.item_id = i.id and t.status in ('requested', 'locked', 'submitted', 'passed')) < ?
    order by (select count(*) from task_items ti where ti.item_id = i.id), i.id
    limit ?`);
  const gold = db.prepare(`
    select i.id from items i
    where i.batch_id = ? and i.gold_answer is not null
    order by exists (select 1 from task_items ti join tasks t on t.id = ti.task_id where ti.item_id = i.id and t.worker_id = ?),
             (select count(*) from task_items ti where ti.item_id = i.id), i.id
    limit 1`);

  // Tasks handed out but not yet reserved still promise pay + fee; count them against the balance.
  const promised = db.prepare(`
    select coalesce(sum(t.amount + t.fee), 0) as p from tasks t join batches b on b.id = t.batch_id
    where b.requester_id = ? and t.status = 'requested' and t.invoice is null`);

  for (const b of batches) {
    const fee = feeFor(b.pay, feePercent);
    const open = (promised.get(b.requester_id) as { p: number }).p;
    if (balance(db, account.requester(b.requester_id)) - open < b.pay + fee) continue;
    const rows = ordinary.all(b.id, workerId, b.redundancy, size - 1) as { id: number }[];
    const g = gold.get(b.id, workerId) as { id: number } | undefined;
    if (rows.length < size - 1 || !g) continue;
    const itemIds = rows.map((r) => r.id);
    itemIds.splice(randomInt(size), 0, g.id);
    return { batchId: b.id, requesterId: b.requester_id, pay: b.pay, fee, itemIds };
  }
  return null;
}
