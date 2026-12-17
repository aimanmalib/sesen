import { describe, expect, it } from "vitest";
import { FnnRpcError } from "../src/fnn.js";
import { account, balance, ledgerTotal, unbalancedTransactions } from "../src/ledger.js";
import { answersFor, FEE, GOLD, harness, lockedTask, newWorker, PAY, type Harness, type TaskJson } from "./support/fixture.js";

const post = (h: Harness, url: string, headers: Record<string, string>, payload?: unknown) =>
  h.app.inject({ method: "POST", url, headers, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

function expectHealthyLedger(h: Harness): void {
  expect(unbalancedTransactions(h.db)).toEqual([]);
  expect(ledgerTotal(h.db)).toBe(0);
}

describe("one task, end to end over the stand-in Fiber node", () => {
  it("pass: locks pay + fee, reveals the preimage, and after settlement pays the worker and the fee", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await lockedTask(h, w);
    expect(t.status).toBe("locked");
    expect(t.items).toHaveLength(h.config.pertimbangan_setiap_tugasan);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start - PAY - FEE);
    expect(balance(h.db, account.lock(t.id))).toBe(PAY + FEE);

    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t) })).json() as TaskJson;
    expect(done.status).toBe("passed");
    expect(done.preimage).toMatch(/^0x[0-9a-f]{64}$/);

    h.fiber.settle(t.paymentHash, done.preimage as string);
    const paid = (await post(h, `/api/tasks/${t.id}/confirm`, w.auth)).json() as TaskJson;
    expect(paid.paidAt).not.toBeNull();
    expect(balance(h.db, account.lock(t.id))).toBe(0);
    expect(balance(h.db, account.worker(w.workerId))).toBe(PAY);
    expect(balance(h.db, account.fee)).toBe(FEE);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start - PAY - FEE);
    expectHealthyLedger(h);
  });

  it("fail: wrong gold answer gives a reason, no preimage, and after the cancel nothing moved", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t, false) })).json() as TaskJson;
    expect(done.status).toBe("failed");
    expect(done.reason).toBe("gold_wrong");
    expect(done.preimage).toBeUndefined();
    expect(() => h.fiber.settle(t.paymentHash, "0x" + "00".repeat(32))).toThrow();

    h.fiber.cancel(t.paymentHash);
    const back = (await post(h, `/api/tasks/${t.id}/confirm`, w.auth)).json() as TaskJson;
    expect(back.refundedAt).not.toBeNull();
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);
    expect(balance(h.db, account.worker(w.workerId))).toBe(0);
    expect(balance(h.db, account.fee)).toBe(0);
    expectHealthyLedger(h);
  });

  it("gold_wrong: the failed answer does not single out the check sentence or its answer (tester finding)", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t, false) })).json() as TaskJson;
    expect(done.reason).toBe("gold_wrong");
    const text = JSON.stringify(done);
    expect(text).not.toContain(JSON.stringify(GOLD.tokens));
    expect(text).not.toMatch(/gold_?answer|goldItem|gold_item/i);
    expect(Object.keys(done).filter((k) => /gold|correct|expect|solution/i.test(k))).toEqual([]);
    // The items are the list the worker already saw, in the same order: none is marked or dropped.
    expect(done.items.map((i) => i.id)).toEqual(t.items.map((i) => i.id));
    expect(JSON.stringify({ ...done, items: undefined })).not.toMatch(/gold sentence/);
  });

  it("too fast: answers sent before the minimum time fail with too_fast", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s - 1);
    const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t) })).json() as TaskJson;
    expect([done.status, done.reason]).toEqual(["failed", "too_fast"]);
  });

  it("expiry: a locked task past its deadline expires, refuses answers, and refunds once the invoice is cancelled", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.had_masa_tugasan_s + 1);
    const late = await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t) });
    expect(late.statusCode).toBe(410);
    expect(((await h.app.inject({ url: `/api/tasks/${t.id}`, headers: w.auth })).json() as TaskJson).status).toBe("expired");
    expect(balance(h.db, account.lock(t.id))).toBe(PAY + FEE);
    h.fiber.cancel(t.paymentHash);
    await post(h, `/api/tasks/${t.id}/confirm`, w.auth);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);
    expectHealthyLedger(h);
  });

  it("time out: a locked task left after its deadline is recorded as expired/timeout, not left, and refunds on cancel", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.had_masa_tugasan_s);
    const out = (await post(h, `/api/tasks/${t.id}/abandon`, w.auth)).json() as TaskJson;
    expect([out.status, out.reason]).toEqual(["expired", "timeout"]);
    h.fiber.cancel(t.paymentHash);
    await post(h, `/api/tasks/${t.id}/confirm`, w.auth);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);
    expectHealthyLedger(h);
  });

  it("leave early: a locked task left one second before its deadline is abandoned/left", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.had_masa_tugasan_s - 1);
    const out = (await post(h, `/api/tasks/${t.id}/abandon`, w.auth)).json() as TaskJson;
    expect([out.status, out.reason]).toEqual(["abandoned", "left"]);
  });

  it("abandon: leaving a locked task frees the slot; a cancel the server has not seen yet is picked up on confirm", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await lockedTask(h, w);
    expect(((await post(h, `/api/tasks/${t.id}/abandon`, w.auth)).json() as TaskJson).status).toBe("abandoned");
    h.fiber.cancel(t.paymentHash);
    await post(h, `/api/tasks/${t.id}/confirm`, w.auth);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);

    const t2 = await lockedTask(h, w);
    h.fiber.cancel(t2.paymentHash);
    const after = (await post(h, `/api/tasks/${t2.id}/confirm`, w.auth)).json() as TaskJson;
    expect([after.status, after.reason]).toEqual(["abandoned", "cancelled"]);
    expectHealthyLedger(h);
  });
});

describe("rules around a task", () => {
  it("one active task per worker: a second request is refused until the first is decided", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    const second = await post(h, "/api/tasks", w.auth);
    expect(second.statusCode).toBe(409);
    expect(second.json()).toMatchObject({ error: "active_task_exists" });
    expect(() =>
      h.db
        .prepare("insert into tasks (batch_id, worker_id, status, payment_hash, preimage, amount, fee, requested_at, expires_at) values (?, ?, 'requested', 'x', 'y', 1, 0, 0, 0)")
        .run(h.batchId, w.workerId),
    ).toThrow(/UNIQUE/);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t) });
    expect((await post(h, "/api/tasks", w.auth)).statusCode).toBe(201);
  });

  it("refuses an invoice with the wrong amount, hash or payee, and locks nothing", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const other = await newWorker(h.app);
    const t = (await post(h, "/api/tasks", w.auth)).json() as TaskJson;
    const bad = [
      h.fiber.newInvoice({ amount: t.amount + 1, paymentHash: t.paymentHash, payeePubkey: w.pubkey }),
      h.fiber.newInvoice({ amount: t.amount, paymentHash: "0x" + "ab".repeat(32), payeePubkey: w.pubkey }),
      h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: other.pubkey }),
      h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey, currency: "Fibb" }),
      "not an invoice",
    ];
    for (const invoice of bad) {
      const res = await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice });
      expect(res.statusCode, invoice).toBe(422);
    }
    expect(balance(h.db, account.lock(t.id))).toBe(0);
    expect(h.fiber.payments.size).toBe(0);
  });

  it("pause switch stops new tasks; no funds or no items means no task", async () => {
    const paused = await harness({ jeda: true });
    const w = await newWorker(paused.app);
    expect((await post(paused, "/api/tasks", w.auth)).statusCode).toBe(503);

    const broke = await harness({}, { fundCkb: 0 });
    const w2 = await newWorker(broke.app);
    expect((await post(broke, "/api/tasks", w2.auth)).json()).toMatchObject({ error: "no_task_available" });

    const noGold = await harness({}, { gold: 0 });
    const w3 = await newWorker(noGold.app);
    expect((await post(noGold, "/api/tasks", w3.auth)).statusCode).toBe(404);
  });

  it("each task carries exactly one gold item and never repeats an ordinary item for the same worker", async () => {
    const h = await harness({}, { ordinary: 8, gold: 1 });
    const w = await newWorker(h.app);
    const seen = new Set<number>();
    for (let i = 0; i < 2; i++) {
      const t = await lockedTask(h, w);
      const golds = t.items.filter((it) => it.content.text.startsWith("gold"));
      expect(golds).toHaveLength(1);
      for (const it of t.items) if (!it.content.text.startsWith("gold")) {
        expect(seen.has(it.id)).toBe(false);
        seen.add(it.id);
      }
      await post(h, `/api/tasks/${t.id}/abandon`, w.auth);
    }
    expect((await post(h, "/api/tasks", w.auth)).statusCode).toBe(404);
  });

  it("rejects unknown workers and answers naming items outside the task", async () => {
    const h = await harness();
    expect((await post(h, "/api/tasks", { authorization: "Bearer nope" })).statusCode).toBe(401);
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    const res = await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: [{ itemId: 999999, value: "x", ms: 1 }] });
    expect(res.json()).toMatchObject({ error: "bad_answers" });
    const other = await newWorker(h.app);
    expect((await h.app.inject({ url: `/api/tasks/${t.id}`, headers: other.auth })).statusCode).toBe(404);
  });
});

describe("no route to the worker's node (ADR 0028)", () => {
  it("answers worker_unreachable, gives the money back, and takes the same invoice once the link is back", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = (await post(h, "/api/tasks", w.auth)).json() as TaskJson;
    const invoice = h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
    const real = h.fiber.sendPayment.bind(h.fiber);
    h.fiber.sendPayment = async () => {
      throw new FnnRpcError("send_payment", -32000, "Send payment error: Failed to build route, Insufficient balance: max outbound liquidity 0 is insufficient, required amount: 200000000");
    };
    const refused = await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice });
    expect([refused.statusCode, (refused.json() as { error: string }).error]).toEqual([503, "worker_unreachable"]);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);
    h.fiber.sendPayment = real;
    const locked = await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice });
    expect((locked.json() as TaskJson).status).toBe("locked");
    expectHealthyLedger(h);
  });
});
