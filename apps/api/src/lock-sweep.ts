import type { Db } from "./db.js";
import { isFinal, TASK_STATES } from "./task-state.js";
import type { TaskService } from "./tasks.js";

/**
 * Finishes tasks whose worker never came back (ADR 0022). Reconciling a task normally starts from the worker's page;
 * when that page is gone, the platform node still learns the outcome (the payment fails once its time limit ends) but
 * nobody asks it. This sweep asks for every decided task that still holds locked funds. It only reads the node: a
 * payment still in flight stays locked, and the next sweep looks again.
 */
export function heldTaskIds(db: Db): number[] {
  const final = TASK_STATES.filter(isFinal);
  const rows = db
    .prepare(
      `select t.id from tasks t where t.status in (${final.map(() => "?").join(", ")})
         and (select coalesce(sum(e.amount), 0) from ledger_entries e where e.account = 'lock:task:' || t.id) <> 0
       order by t.id`,
    )
    .all(...final) as { id: number }[];
  return rows.map((r) => r.id);
}

/** One pass. Returns how many tasks were looked at, still held, and could not be read from the node. */
export async function sweepLocks(db: Db, tasks: Pick<TaskService, "expireDue" | "reconcile">): Promise<{ looked: number; held: number; errors: number }> {
  tasks.expireDue();
  const ids = heldTaskIds(db);
  let held = 0;
  let errors = 0;
  for (const id of ids) {
    try {
      if ((await tasks.reconcile(id)).held) held++;
    } catch {
      errors++;
    }
  }
  return { looked: ids.length, held, errors };
}

/** Sweeps now and then every `seconds`; passes never overlap. Returns the stop function. */
export function startLockSweep(db: Db, tasks: Pick<TaskService, "expireDue" | "reconcile">, seconds: number, onError: (err: unknown) => void): () => void {
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await sweepLocks(db, tasks);
      if (r.errors) onError(new Error(`lock sweep: ${r.errors} of ${r.looked} task(s) could not be read from the node`));
    } catch (err) {
      onError(err);
    } finally {
      busy = false;
    }
  };
  void run();
  const timer = setInterval(() => void run(), seconds * 1000);
  timer.unref();
  return () => clearInterval(timer);
}
