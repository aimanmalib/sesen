import { describe, expect, it, vi } from "vitest";
import { ckbToShannons } from "../src/amount.js";
import { account, balance, ledgerTotal, transfer, unbalancedTransactions } from "../src/ledger.js";
import { harness, TEST_CONFIG, type Harness } from "./support/fixture.js";

// Withdrawing unused money (PRD 3.4 S3): the platform node pays an invoice from the requester's own Fiber node. Only
// Fiber-funded money leaves; the lock is released to the requester when the payment fails. Amounts are relative to
// the frozen TEST_CONFIG.
const REQUESTER_NODE = "03" + "22".repeat(32);
let hashes = 0;
const nextHash = () => "0x" + (++hashes).toString(16).padStart(64, "0");

async function funded(h: Harness, fiberCkb: number, demo = false) {
  const res = await h.app.inject({ method: "POST", url: "/api/requesters", payload: { name: "Withdraw lab" } });
  const headers = { authorization: `Bearer ${(res.json() as { token: string }).token}` };
  if (demo) await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers });
  if (fiberCkb > 0) {
    const inv = (await h.app.inject({ method: "POST", url: "/api/requester/invoices", headers, payload: { ckb: fiberCkb } })).json() as { paymentHash: string };
    h.fiber.setIssued(inv.paymentHash, "Paid");
    await h.app.inject({ method: "GET", url: "/api/requester/invoices", headers });
  }
  const me = (await h.app.inject({ method: "GET", url: "/api/requester", headers })).json() as { balance: number; withdrawable: number };
  const { id } = h.db.prepare("select max(id) as id from requesters").get() as { id: number };
  return { id, headers, ...me };
}

const withdraw = (h: Harness, headers: Record<string, string>, invoice: string) => h.app.inject({ method: "POST", url: "/api/requester/withdrawals", headers, payload: { invoice } });
const list = (h: Harness, headers: Record<string, string>) =>
  h.app.inject({ method: "GET", url: "/api/requester/withdrawals", headers }).then((r) => r.json() as { balance: number; withdrawable: number; withdrawals: { status: string; amount: number }[] });
const invoiceFor = (h: Harness, ckb: number, over: { payeePubkey?: string; currency?: string; paymentHash?: string } = {}) => {
  const paymentHash = over.paymentHash ?? nextHash();
  return { paymentHash, invoice: h.fiber.newInvoice({ amount: ckbToShannons(ckb), paymentHash, payeePubkey: over.payeePubkey ?? REQUESTER_NODE, ...(over.currency ? { currency: over.currency } : {}) }) };
};

describe("requester withdrawal through a Fiber invoice", () => {
  it("locks the amount, pays it out once the node reports Success, and keeps the ledger balanced", async () => {
    const h = await harness();
    const w = await funded(h, 50, true);
    // Demo credit is in the balance but cannot be withdrawn.
    expect(w.balance).toBe(ckbToShannons(50 + TEST_CONFIG.kredit_demo_ckb));
    expect(w.withdrawable).toBe(ckbToShannons(50));

    const { invoice, paymentHash } = invoiceFor(h, 30);
    const res = await withdraw(h, w.headers, invoice);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ withdrawal: { status: "pending", amount: ckbToShannons(30) }, withdrawable: ckbToShannons(20) });
    expect(balance(h.db, account.requester(w.id))).toBe(w.balance - ckbToShannons(30));

    h.fiber.payments.set(paymentHash, "Success");
    expect(await list(h, w.headers)).toMatchObject({ withdrawable: ckbToShannons(20), withdrawals: [{ status: "paid", amount: ckbToShannons(30) }] });
    expect(balance(h.db, account.withdrawLock(1))).toBe(0);
    // Fiber money in (50) minus Fiber money out (30).
    expect(balance(h.db, account.funding("fiber"))).toBe(-ckbToShannons(20));
    expect(unbalancedTransactions(h.db)).toEqual([]);
    expect(ledgerTotal(h.db)).toBe(0);
    // The same invoice cannot be paid twice.
    expect((await withdraw(h, w.headers, invoice)).json()).toMatchObject({ error: "bad_invoice" });
  });

  it("gives the money back when the payment fails", async () => {
    const h = await harness();
    const w = await funded(h, 40);
    const { invoice } = invoiceFor(h, 40);
    h.fiber.nextSendStatus = "Failed";
    expect((await withdraw(h, w.headers, invoice)).json()).toMatchObject({ withdrawal: { status: "failed" }, balance: ckbToShannons(40), withdrawable: ckbToShannons(40) });
    expect(unbalancedTransactions(h.db)).toEqual([]);
  });

  it("refuses more than the Fiber money in, demo-only workspaces, foreign currencies, the platform's own invoices and tiny amounts", async () => {
    const h = await harness();
    const w = await funded(h, 20, true);
    expect((await withdraw(h, w.headers, invoiceFor(h, 21).invoice)).json()).toMatchObject({ error: "insufficient_funds" });
    expect((await withdraw(h, w.headers, invoiceFor(h, 5, { currency: "Fibb" }).invoice)).json()).toMatchObject({ error: "bad_invoice" });
    expect((await withdraw(h, w.headers, invoiceFor(h, 5, { payeePubkey: TEST_CONFIG.nod.pubkey }).invoice)).json()).toMatchObject({ error: "bad_invoice" });
    expect((await withdraw(h, w.headers, invoiceFor(h, TEST_CONFIG.peminta.keluar_min_ckb / 2).invoice)).json()).toMatchObject({ error: "bad_amount" });
    const bad = await withdraw(h, w.headers, "not an invoice");
    expect(bad.statusCode).toBe(422);
    expect(bad.json()).toMatchObject({ error: "bad_invoice" });

    const demoOnly = await funded(h, 0, true);
    expect(demoOnly.withdrawable).toBe(0);
    expect((await withdraw(h, demoOnly.headers, invoiceFor(h, 1).invoice)).json()).toMatchObject({ error: "insufficient_funds" });
    expect(h.db.prepare("select count(*) as n from withdrawals").get()).toEqual({ n: 0 });
  });

  it("caps withdrawals at the balance after money is spent on tasks", async () => {
    const h = await harness();
    const w = await funded(h, 30);
    // Stand in for spending: move 25 CKB of the balance to a task lock.
    transfer(h.db, "test.spend", "t", account.requester(w.id), account.lock(99), ckbToShannons(25), 1);
    expect((await list(h, w.headers)).withdrawable).toBe(ckbToShannons(5));
  });

  it("asks the node after a send_payment error, and fails a payment the node never saw only after the wait", async () => {
    const h = await harness();
    const w = await funded(h, 50);
    // The call threw but the node knows the payment: it stays pending and settles from the node's status.
    const known = invoiceFor(h, 10);
    vi.spyOn(h.fiber, "sendPayment").mockImplementationOnce(async () => {
      h.fiber.payments.set(known.paymentHash, "Inflight");
      throw new Error("timeout");
    });
    expect((await withdraw(h, w.headers, known.invoice)).json()).toMatchObject({ withdrawal: { status: "pending" } });
    h.fiber.payments.set(known.paymentHash, "Success");
    expect((await list(h, w.headers)).withdrawals[0]).toMatchObject({ status: "paid" });

    // The call threw and the node has no record: the money comes straight back.
    const unknown = invoiceFor(h, 10);
    vi.spyOn(h.fiber, "sendPayment").mockRejectedValueOnce(new Error("connection refused"));
    expect((await withdraw(h, w.headers, unknown.invoice)).json()).toMatchObject({ withdrawal: { status: "failed" } });

    // A pending row the node never heard of (the process stopped before sending) fails only after keluar_sabar_s.
    const stuck = invoiceFor(h, 10);
    vi.spyOn(h.fiber, "sendPayment").mockImplementationOnce(async () => ({ status: "Created" }));
    expect((await withdraw(h, w.headers, stuck.invoice)).json()).toMatchObject({ withdrawal: { status: "pending" } });
    h.fiber.payments.delete(stuck.paymentHash);
    expect((await list(h, w.headers)).withdrawals[0]).toMatchObject({ status: "pending" });
    h.clock.advance(TEST_CONFIG.peminta.keluar_sabar_s + 1);
    const after = await list(h, w.headers);
    expect(after.withdrawals.map((x) => x.status)).toEqual(["failed", "failed", "paid"]);
    expect(after.withdrawable).toBe(ckbToShannons(40));
    expect(unbalancedTransactions(h.db)).toEqual([]);
  });

  it("refuses an empty invoice without touching the ledger", async () => {
    const h = await harness();
    const w = await funded(h, 10);
    const res = await withdraw(h, w.headers, "   ");
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ error: "bad_invoice" });
    expect((await list(h, w.headers)).withdrawable).toBe(ckbToShannons(10));
  });
});
