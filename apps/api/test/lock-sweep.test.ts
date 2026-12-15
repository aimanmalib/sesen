import { describe, expect, it } from "vitest";
import { account, balance } from "../src/ledger.js";
import { liveView } from "../src/live.js";
import { heldTaskIds, startLockSweep, sweepLocks } from "../src/lock-sweep.js";
import { TaskService } from "../src/tasks.js";
import { harness, lockedTask, newWorker, type Harness } from "./support/fixture.js";

// ADR 0022: the worker closed the tab while a task was locked and never came back, so no page asks the server to
// reconcile. The sweep must return the requester's money once the node reports the payment Failed, and not before.
const service = (h: Harness) => new TaskService({ db: h.db, config: h.config, fiber: h.fiber, now: h.clock.now });

async function leftBehind() {
  const h = await harness();
  const w = await newWorker(h.app);
  const start = balance(h.db, account.requester(h.requesterId));
  const t = await lockedTask(h, w);
  h.clock.advance(h.config.had_masa_tugasan_s + 1);
  return { h, t, start };
}

describe("locks left behind by a closed tab", () => {
  it("stay held while the payment is in flight, then go back to the requester without the worker", async () => {
    const { h, t, start } = await leftBehind();
    expect(await sweepLocks(h.db, service(h))).toEqual({ looked: 1, held: 1, errors: 0 });
    expect(heldTaskIds(h.db)).toEqual([t.id]);
    expect(balance(h.db, account.requester(h.requesterId))).toBeLessThan(start);

    h.fiber.cancel(t.paymentHash); // the time limit ended on the node
    expect(await sweepLocks(h.db, service(h))).toEqual({ looked: 1, held: 0, errors: 0 });
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);
    expect(await sweepLocks(h.db, service(h))).toEqual({ looked: 0, held: 0, errors: 0 });
  });

  it("count on the proof wall as locked, and as cancelled only after the refund", async () => {
    const { h, t } = await leftBehind();
    await sweepLocks(h.db, service(h));
    const before = liveView(h.db, h.config);
    expect([before.payments[0]?.result, before.totals.notPaid]).toEqual(["locked", 0]);
    h.fiber.cancel(t.paymentHash);
    await sweepLocks(h.db, service(h));
    const after = liveView(h.db, h.config);
    expect([after.payments[0]?.result, after.totals.notPaid]).toEqual(["not_paid", 1]);
  });

  it("are left alone when the node cannot answer, and the timer reports it", async () => {
    const { h, t } = await leftBehind();
    const down = new TaskService({ db: h.db, config: h.config, now: h.clock.now, fiber: Object.assign(Object.create(h.fiber), { getPayment: async () => Promise.reject(new Error("down")) }) });
    const seen = await new Promise<unknown>((resolve) => {
      const stop = startLockSweep(h.db, down, 3600, (err) => {
        stop();
        resolve(err);
      });
    });
    expect(String(seen)).toContain("1 of 1 task(s)");
    expect(heldTaskIds(h.db)).toEqual([t.id]);
  });
});
