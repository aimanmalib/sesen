import { describe, expect, it } from "vitest";
import { account, balance, ledgerTotal, transfer, unbalancedTransactions } from "../src/ledger.js";
import { FEE, harness, newWorker, PAY, type Harness, type TaskJson } from "./support/fixture.js";

/**
 * A real platform node takes time to route a payment. These tests make the stand-in node slow and fire requests
 * that overlap that wait, so any check-then-act gap around sendPayment shows up as double locks or a negative balance.
 */
const DELAY_MS = 50;

const post = (h: Harness, url: string, headers: Record<string, string>, payload?: unknown) =>
  h.app.inject({ method: "POST", url, headers, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

async function requestTask(h: Harness, w: { auth: { authorization: string } }): Promise<TaskJson> {
  const res = await post(h, "/api/tasks", w.auth);
  expect(res.statusCode).toBe(201);
  return res.json() as TaskJson;
}

function expectHealthyLedger(h: Harness): void {
  expect(unbalancedTransactions(h.db)).toEqual([]);
  expect(ledgerTotal(h.db)).toBe(0);
}

describe("locking a task while the platform node is slow", () => {
  it("two invoices for the same task at once: one locks, the other is refused, pay + fee is held once", async () => {
    const h = await harness();
    h.fiber.sendDelayMs = DELAY_MS;
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await requestTask(h, w);
    const invoice = h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
    const [a, b] = await Promise.all([
      post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice }),
      post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect(balance(h.db, account.lock(t.id))).toBe(PAY + FEE);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start - PAY - FEE);
    expectHealthyLedger(h);
  });

  it("two workers, funds for one task: one locks, the other gets insufficient_funds, the balance never goes negative", async () => {
    const h = await harness({}, { fundCkb: 10 });
    h.fiber.sendDelayMs = DELAY_MS;
    const w1 = await newWorker(h.app);
    const w2 = await newWorker(h.app);
    const t1 = await requestTask(h, w1);
    const t2 = await requestTask(h, w2);
    // The requester's balance shrinks after both tasks were handed out, leaving enough for exactly one.
    const spare = balance(h.db, account.requester(h.requesterId)) - (PAY + FEE);
    transfer(h.db, "test.drain", "test", account.requester(h.requesterId), account.funding("demo"), spare, 2);
    const inv1 = h.fiber.newInvoice({ amount: t1.amount, paymentHash: t1.paymentHash, payeePubkey: w1.pubkey });
    const inv2 = h.fiber.newInvoice({ amount: t2.amount, paymentHash: t2.paymentHash, payeePubkey: w2.pubkey });
    const [a, b] = await Promise.all([
      post(h, `/api/tasks/${t1.id}/invoice`, w1.auth, { invoice: inv1 }),
      post(h, `/api/tasks/${t2.id}/invoice`, w2.auth, { invoice: inv2 }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect([a.json().error, b.json().error]).toContain("insufficient_funds");
    expect(balance(h.db, account.requester(h.requesterId))).toBe(0);
    expect(balance(h.db, account.lock(t1.id)) + balance(h.db, account.lock(t2.id))).toBe(PAY + FEE);
    expect(h.fiber.payments.size).toBe(1);
    expectHealthyLedger(h);
  });

  it("a requester funded for one task is not handed out to a second worker", async () => {
    const h = await harness({}, { fundCkb: 0 });
    transfer(h.db, "fund.demo", "test", account.funding("demo"), account.requester(h.requesterId), PAY + FEE, 2);
    const w1 = await newWorker(h.app);
    const w2 = await newWorker(h.app);
    await requestTask(h, w1);
    expect((await post(h, "/api/tasks", w2.auth)).json()).toMatchObject({ error: "no_task_available" });
  });
});

describe("the platform node refuses or errors", () => {
  it("a refused payment returns the reservation and the task can take a new invoice", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await requestTask(h, w);
    const invoice = h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
    h.fiber.nextSendStatus = "Failed";
    expect((await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice })).statusCode).toBe(502);
    expect(balance(h.db, account.lock(t.id))).toBe(0);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);
    const again = await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice });
    expect(again.statusCode).toBe(200);
    expect((again.json() as TaskJson).status).toBe("locked");
    expect(balance(h.db, account.lock(t.id))).toBe(PAY + FEE);
    expectHealthyLedger(h);
  });

  it("a send that throws before the node records anything returns the reservation", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const start = balance(h.db, account.requester(h.requesterId));
    const t = await requestTask(h, w);
    const invoice = h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
    h.fiber.sendPayment = async () => {
      throw new Error("connection reset");
    };
    expect((await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice })).statusCode).toBe(500);
    expect(balance(h.db, account.lock(t.id))).toBe(0);
    expect(balance(h.db, account.requester(h.requesterId))).toBe(start);
    expectHealthyLedger(h);
  });
});
