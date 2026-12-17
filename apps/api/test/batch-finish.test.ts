import { describe, expect, it } from "vitest";
import { account, balance, ledgerTotal, unbalancedTransactions } from "../src/ledger.js";
import { costPreview } from "../src/requesters.js";
import { minSecondsFor, shortTaskPay } from "../src/task-pick.js";
import { answersFor, harness, newWorker, PAY, seedBatch, type Harness, type TaskJson } from "./support/fixture.js";

const post = (h: Harness, url: string, headers: Record<string, string>, payload?: unknown) =>
  h.app.inject({ method: "POST", url, headers, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

type Worker = Awaited<ReturnType<typeof newWorker>>;

/** One full task for `w`: request (optionally from a batch link), lock, answer after the minimum time, settle, confirm. Null = no task. */
async function doTask(h: Harness, w: Worker, body?: Record<string, unknown>): Promise<TaskJson | null> {
  const res = await post(h, "/api/tasks", w.auth, body);
  if (res.statusCode === 404) return null;
  const t = res.json() as TaskJson;
  const invoice = h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
  const locked = await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice });
  if (locked.statusCode !== 200) throw new Error(`lock failed: ${locked.body}`);
  h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
  const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t) })).json() as TaskJson;
  if (done.status !== "passed") throw new Error(`task ${t.id} ${done.status} ${done.reason}`);
  h.fiber.settle(t.paymentHash, done.preimage as string);
  await post(h, `/api/tasks/${t.id}/confirm`, w.auth);
  return t;
}

/** Runs workers in turn until none of them is offered a task; returns the tasks done. */
async function drain(h: Harness, workers: Worker[]): Promise<TaskJson[]> {
  const tasks: TaskJson[] = [];
  const idle = new Set<number>();
  while (idle.size < workers.length) {
    for (const w of workers) {
      if (idle.has(w.workerId)) continue;
      const t = await doTask(h, w);
      if (t) tasks.push(t);
      else idle.add(w.workerId);
    }
  }
  return tasks;
}

/** Passed judgments per ordinary item of the batch. */
function judgmentsPerItem(h: Harness, batchId: number): number[] {
  return (
    h.db
      .prepare(
        `select (select count(*) from task_items ti join tasks t on t.id = ti.task_id where ti.item_id = i.id and t.status = 'passed') as n
         from items i where i.batch_id = ? and i.gold_answer is null order by i.id`,
      )
      .all(batchId) as { n: number }[]
  ).map((r) => r.n);
}

describe("a batch finishes: the last task carries the sentences left (JR2a)", () => {
  const cases: [items: number, redundancy: number][] = [
    [3, 1],
    [5, 1],
    [10, 1],
    [10, 3],
  ];
  for (const [items, redundancy] of cases) {
    for (const extra of [0, 2]) {
      const people = redundancy + extra;
      it(`${items} items x ${redundancy} with ${people} worker(s): every item judged ${redundancy}x, charge <= preview, ledger balanced`, async () => {
        const h = await harness({}, { ordinary: items, gold: 2, redundancy, fundCkb: 1000 });
        const start = balance(h.db, account.requester(h.requesterId));
        const workers: Worker[] = [];
        for (let i = 0; i < people; i++) workers.push(await newWorker(h.app));
        const tasks = await drain(h, workers);

        expect(judgmentsPerItem(h, h.batchId)).toEqual(Array(items).fill(redundancy));
        for (const t of tasks) expect(t.items.filter((it) => it.content.text.startsWith("gold"))).toHaveLength(1);
        const spent = start - balance(h.db, account.requester(h.requesterId));
        expect(spent).toBeGreaterThan(0);
        expect(spent).toBeLessThanOrEqual(costPreview(h.config, items, PAY, redundancy).total);
        expect(unbalancedTransactions(h.db)).toEqual([]);
        expect(ledgerTotal(h.db)).toBe(0);
      });
    }
  }

  it("a short task pays its share of the task pay and needs its share of the minimum time", async () => {
    const h = await harness({}, { ordinary: 2, gold: 1, redundancy: 1 });
    const w = await newWorker(h.app);
    const t = (await post(h, "/api/tasks", w.auth)).json() as TaskJson;
    const perTask = h.config.pertimbangan_setiap_tugasan - 1;
    expect(t.items).toHaveLength(3);
    expect(t.amount).toBe(shortTaskPay(PAY, 2, perTask));
    expect(t.amount).toBe(Math.floor((PAY * 2) / perTask));
    expect(shortTaskPay(PAY, perTask, perTask)).toBe(PAY);
    expect(minSecondsFor(15, 3, 5)).toBe(9);
    expect(minSecondsFor(15, 5, 5)).toBe(15);
  });
});

describe("batch link: /work?batch=<id> serves that batch first (JR2a)", () => {
  it("serves the linked batch while it has work, then the usual order; an id that is not a running batch changes nothing", async () => {
    // 24 items in the first batch: worker b sees four of them in each of four requests it leaves.
    const h = await harness({}, { ordinary: 24, gold: 1, redundancy: 1 });
    const second = seedBatch(h.db, { ordinary: 4, gold: 1, redundancy: 1 });
    const batchOf = (t: TaskJson) => (h.db.prepare("select batch_id as b from tasks where id = ?").get(t.id) as { b: number }).b;
    const a = await newWorker(h.app);

    const linked = await doTask(h, a, { batch: second.batchId });
    expect(linked && batchOf(linked)).toBe(second.batchId);
    // The linked batch has no work left: the usual order (first batch) follows.
    const next = await doTask(h, a, { batch: second.batchId });
    expect(next && batchOf(next)).toBe(h.batchId);

    const b = await newWorker(h.app);
    for (const bad of [999_999, "abc", -1, 1.5]) {
      const res = await post(h, "/api/tasks", b.auth, { batch: bad });
      expect(res.statusCode).toBe(201);
      const t = res.json() as TaskJson;
      expect(batchOf(t)).toBe(h.batchId);
      await post(h, `/api/tasks/${t.id}/abandon`, b.auth);
    }
  });

  it("a linked batch of a kind the worker has not practised asks for that practice quiz", async () => {
    const h = await harness({}, { ordinary: 8, gold: 1, redundancy: 1 });
    const t3 = seedBatch(h.db, { ordinary: 4, gold: 1, redundancy: 1, kind: "T3" });
    const w = await newWorker(h.app);
    const res = await post(h, "/api/tasks", w.auth, { batch: t3.batchId });
    expect(res.json()).toMatchObject({ error: "practice_required", kind: "T3" });
    // Without the link the worker still gets the kind they practised.
    expect((await post(h, "/api/tasks", w.auth)).statusCode).toBe(201);
  });
});
