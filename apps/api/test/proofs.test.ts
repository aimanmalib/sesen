import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { paymentProofs } from "../src/proofs.js";
import { answersFor, harness, lockedTask, newWorker, type TaskJson } from "./support/fixture.js";

// Evidence proofs export (ADR 0037): every paid task with its preimage; nothing for tasks that are not paid.
const sha = (hex: string) => "0x" + createHash("sha256").update(Buffer.from(hex.slice(2), "hex")).digest("hex");

describe("payment proofs export", () => {
  it("lists paid tasks only, each preimage hashing to its payment hash, with no pseudonym, key or invoice", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const paid = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const pass = (await h.app.inject({ method: "POST", url: `/api/tasks/${paid.id}/submit`, headers: w.auth, payload: { answers: answersFor(paid) } })).json() as TaskJson;
    h.fiber.settle(paid.paymentHash, pass.preimage as string);
    await h.app.inject({ method: "POST", url: `/api/tasks/${paid.id}/confirm`, headers: w.auth });
    // A failed (cancelled) task, then one passed but not yet settled, then one still locked.
    const bad = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    await h.app.inject({ method: "POST", url: `/api/tasks/${bad.id}/submit`, headers: w.auth, payload: { answers: answersFor(bad, false) } });
    h.fiber.cancel(bad.paymentHash);
    await h.app.inject({ method: "POST", url: `/api/tasks/${bad.id}/confirm`, headers: w.auth });
    const settling = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const pending = (await h.app.inject({ method: "POST", url: `/api/tasks/${settling.id}/submit`, headers: w.auth, payload: { answers: answersFor(settling) } })).json() as TaskJson;
    const w2 = await newWorker(h.app);
    await lockedTask(h, w2);

    const out = paymentProofs(h.db, 1234);
    expect(out.exportedAt).toBe(1234);
    expect(out.count).toBe(1);
    expect(out.proofs).toEqual([{ paymentHash: paid.paymentHash, preimage: pass.preimage, amount: paid.amount, kind: "T2", paidAt: expect.any(Number), automated: false }]);
    expect(sha(out.proofs[0]!.preimage)).toBe(paid.paymentHash);
    const text = JSON.stringify(out);
    expect(text).not.toContain((pending.preimage as string).slice(2));
    expect(text).not.toMatch(/tester\d+|pubkey|invoice|pseudonym/i);
  });

  it("marks runs of the scripted live check as automated", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const pass = (await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: w.auth, payload: { answers: answersFor(t) } })).json() as TaskJson;
    h.fiber.settle(t.paymentHash, pass.preimage as string);
    await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/confirm`, headers: w.auth });
    h.db.prepare("update workers set pseudonym = 'smoke-ph1'").run();
    expect(paymentProofs(h.db, 0).proofs[0]?.automated).toBe(true);
  });
});
