import type { Db } from "./db.js";
import { account, balance } from "./ledger.js";
import { feeFor } from "./amount.js";
import { skillsOf } from "./practice.js";

export interface PickedBatch {
  batchId: number;
  requesterId: number;
  kind: string;
  pay: number;
  fee: number;
  /** Item ids in the order the worker sees them; exactly one is a gold item. */
  itemIds: number[];
}

/**
 * Pay for a task that carries `ordinary` of the `perTask` requester items a full task carries. A full task pays the
 * batch's pay; the last, shorter task of a batch pays the same share of it, rounded down to a shannon (ADR 0030), so
 * the tasks of a batch never cost more than costPreview promised before launch.
 */
export function shortTaskPay(pay: number, ordinary: number, perTask: number): number {
  return ordinary >= perTask ? pay : Math.floor((pay * ordinary) / perTask);
}

/** The minimum time for a task scales with its items: a short task of 2 of 5 items needs 2/5 of the configured time. */
export function minSecondsFor(minSeconds: number, items: number, size: number): number {
  return items >= size ? minSeconds : Math.ceil((minSeconds * items) / size);
}

/**
 * Chooses the items for one task: one hidden gold item plus up to (size - 1) ordinary items from the first running
 * batch whose requester can cover pay + fee on top of what its other unreserved tasks already promise. Ordinary items
 * the worker has seen are skipped, and an item is not handed out again once `redundancy` tasks that are active or
 * passed include it. When fewer than (size - 1) are left the task carries what is left at a share of the pay
 * (shortTaskPay), so a batch always finishes. Batches kept for people come first and are skipped for scripted workers. `randomInt(n)` places the gold item. `kinds` limits the batches to those
 * task kinds (PRD 7); null = any kind. `onlyBatch` limits the choice to that one batch.
 */
export function pickTask(
  db: Db,
  workerId: number,
  size: number,
  feePercent: number,
  randomInt: (n: number) => number,
  kinds: readonly string[] | null = null,
  onlyBatch: number | null = null,
): PickedBatch | null {
  // A batch kept for people (ADR 0032) is never served to a scripted worker (smoke-..., ADR 0008) and comes first
  // for everyone else.
  const scripted = isScripted(db, workerId) ? 1 : 0;
  const batches = db
    .prepare(
      `select id, requester_id, kind, pay, redundancy from batches where status = 'running'
       and (? is null or kind in (select value from json_each(?))) and (? is null or id = ?)
       and not (people_only = 1 and ? = 1) order by people_only desc, id`,
    )
    .all(kinds && 1, kinds && JSON.stringify(kinds), onlyBatch, onlyBatch, scripted) as { id: number; requester_id: number; kind: string; pay: number; redundancy: number }[];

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

  const perTask = Math.max(1, size - 1);
  for (const b of batches) {
    const rows = ordinary.all(b.id, workerId, b.redundancy, perTask) as { id: number }[];
    const g = gold.get(b.id, workerId) as { id: number } | undefined;
    if (rows.length === 0 || !g) continue;
    const pay = shortTaskPay(b.pay, rows.length, perTask);
    const fee = feeFor(pay, feePercent);
    const open = (promised.get(b.requester_id) as { p: number }).p;
    if (pay <= 0 || balance(db, account.requester(b.requester_id)) - open < pay + fee) continue;
    const itemIds = rows.map((r) => r.id);
    itemIds.splice(randomInt(itemIds.length + 1), 0, g.id);
    return { batchId: b.id, requesterId: b.requester_id, kind: b.kind, pay, fee, itemIds };
  }
  return null;
}

/** Workers named `smoke-…` are the scripted live check, not people (ADR 0008). */
export function isScripted(db: Db, workerId: number): boolean {
  const w = db.prepare("select pseudonym from workers where id = ?").get(workerId) as { pseudonym: string } | undefined;
  return w !== undefined && w.pseudonym.startsWith("smoke-");
}

export type Choice = { pick: PickedBatch } | { practice: string } | null;

/**
 * The task for one request. A batch link (`batch`) is served first while that batch runs and has work for the
 * worker; otherwise, or for an id that is not a running batch, the usual order. Tasks come only from kinds whose
 * practice quiz the worker passed; when only an unpractised kind has work, `practice` names it.
 */
export function chooseTask(
  db: Db,
  workerId: number,
  opts: { size: number; feePercent: number; randomInt: (n: number) => number; kind?: string | undefined; batch?: number | null | undefined },
): Choice {
  const skills = skillsOf(db, workerId);
  const wanted = opts.kind ? [opts.kind] : null;
  const allowed = wanted ? wanted.filter((k) => skills.includes(k)) : skills;
  const pickFrom = (kinds: readonly string[] | null, only: number | null) => pickTask(db, workerId, opts.size, opts.feePercent, opts.randomInt, kinds, only);
  for (const only of opts.batch ? [opts.batch, null] : [null]) {
    const pick = pickFrom(allowed, only);
    if (pick) return { pick };
    const untried = pickFrom(wanted, only);
    if (untried) return { practice: untried.kind };
  }
  return null;
}
