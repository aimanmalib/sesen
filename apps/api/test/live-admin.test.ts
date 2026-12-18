import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { basicAuthOk } from "../src/admin-auth.js";
import { buildApp } from "../src/app.js";
import { openDb } from "../src/db.js";
import type { LiveView } from "../src/live.js";
import { FakeSeeder, GOOD_LOCK } from "./support/fake-seeder.js";
import { answersFor, Clock, harness, lockedTask, newWorker, seedBatch, TEST_CONFIG, TEST_QUIZ, type Harness, type TaskJson } from "./support/fixture.js";
import { MockFiber } from "./support/mock-fiber.js";

// Proof wall /live (PRD 3.1 step 5), the admin screen /admin and its pause switch (PRD 3.2 Admin).
const CREDS = { user: "admin", password: "correct-horse-battery" };
const basic = (user: string, password: string) => ({ authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}` });
const ADMIN = basic(CREDS.user, CREDS.password);

async function adminHarness(admin: typeof CREDS | null = CREDS): Promise<Harness & { seeder: FakeSeeder }> {
  const db = openDb(":memory:");
  const fiber = new MockFiber();
  const seeder = new FakeSeeder();
  const clock = new Clock();
  const app = await buildApp({ config: TEST_CONFIG, db, fiber, seeder, quiz: TEST_QUIZ, now: clock.now, webDist: "/nonexistent", admin: admin ?? undefined });
  seedBatch(db);
  return { app, db, fiber, clock, config: TEST_CONFIG, seeder };
}

async function paidAndFailed(h: Harness) {
  const w = await newWorker(h.app);
  const ok = await lockedTask(h, w);
  h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
  const passed = (await h.app.inject({ method: "POST", url: `/api/tasks/${ok.id}/submit`, headers: w.auth, payload: { answers: answersFor(ok) } })).json() as TaskJson;
  h.fiber.settle(ok.paymentHash, passed.preimage as string);
  h.clock.advance(0.4);
  await h.app.inject({ method: "POST", url: `/api/tasks/${ok.id}/confirm`, headers: w.auth });
  const bad = await lockedTask(h, w);
  h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
  await h.app.inject({ method: "POST", url: `/api/tasks/${bad.id}/submit`, headers: w.auth, payload: { answers: answersFor(bad, false) } });
  h.fiber.cancel(bad.paymentHash);
  await h.app.inject({ method: "POST", url: `/api/tasks/${bad.id}/confirm`, headers: w.auth });
  return { w, ok, bad, preimage: passed.preimage as string };
}

describe("proof wall /api/live", () => {
  it("lists each locked payment with its result and settle time, totals, and a preimage only once paid", async () => {
    const h = await harness();
    const { ok, bad, preimage } = await paidAndFailed(h);
    const res = await h.app.inject({ method: "GET", url: "/api/live" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const live = res.json() as LiveView;
    expect(live.payments.map((p) => [p.paymentHash, p.result])).toEqual([
      [bad.paymentHash, "not_paid"],
      [ok.paymentHash, "paid"],
    ]);
    const paid = live.payments[1];
    expect(paid).toMatchObject({ amount: ok.amount, kind: "T2", automated: false });
    expect(paid?.settleMs).toBe((paid?.paidAt ?? 0) - (paid?.decidedAt ?? 0));
    expect(paid?.settleMs).toBeGreaterThanOrEqual(0);
    expect(live.totals).toEqual({ locks: 2, paid: 1, paidAmount: ok.amount, notPaid: 1, channels: 0, automatedPaid: 0 });
    expect(live.refreshMs).toBe(TEST_CONFIG.dinding.semak_ms);
    expect(live.rowsStep).toBe(TEST_CONFIG.dinding.papar_baris);
    // A paid task carries its preimage (ADR 0037); sha256 of its bytes is the payment hash. The cancelled one has none.
    expect(paid?.preimage).toBe(preimage);
    expect("0x" + createHash("sha256").update(Buffer.from(preimage.slice(2), "hex")).digest("hex")).toBe(ok.paymentHash);
    expect(live.payments[0]).not.toHaveProperty("preimage");
    // No pseudonym, no worker key.
    expect(res.body).not.toMatch(/tester\d+|pubkey/i);
  });

  it("never shows the preimage of a task that is locked or passed but not yet settled", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const open = await lockedTask(h, w);
    let live = (await h.app.inject({ method: "GET", url: "/api/live" })).json() as LiveView;
    expect(live.payments.map((p) => p.result)).toEqual(["locked"]);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const passed = (await h.app.inject({ method: "POST", url: `/api/tasks/${open.id}/submit`, headers: w.auth, payload: { answers: answersFor(open) } })).json() as TaskJson;
    const res = await h.app.inject({ method: "GET", url: "/api/live" });
    live = res.json() as LiveView;
    expect(live.payments.map((p) => p.result)).toEqual(["settling"]);
    expect(res.body).not.toContain((passed.preimage as string).slice(2));
    expect(res.body).not.toContain('"preimage"');
  });

  it("returns only the newest dinding.bayaran_maks payments while totals.locks counts every lock", async () => {
    const h = await harness({ dinding: { ...TEST_CONFIG.dinding, bayaran_maks: 1 } });
    const { bad } = await paidAndFailed(h);
    const live = (await h.app.inject({ method: "GET", url: "/api/live" })).json() as LiveView;
    expect(live.payments.map((p) => p.paymentHash)).toEqual([bad.paymentHash]);
    expect(live.totals).toMatchObject({ locks: 2, paid: 1, notPaid: 1 });
  });

  it("marks the scripted live check as automated and lists funding transactions, newest first, up to the config limit", async () => {
    const h = await harness({ dinding: { ...TEST_CONFIG.dinding, saluran_maks: 2 } });
    const insW = h.db.prepare("insert into workers (pseudonym, node_pubkey, token_hash, created_at) values (?, ?, ?, ?)");
    const insC = h.db.prepare("insert into channels (worker_id, channel_id, funding_tx_hash, status, created_at) values (?, ?, ?, 'ready', ?)");
    ["smoke-1", "student", "smoke-2"].forEach((name, i) => {
      const id = Number(insW.run(name, `02${i}`, `t${i}`, i).lastInsertRowid);
      insC.run(id, `c${i}`, `0x${String(i).repeat(64)}`, 1000 + i);
    });
    const live = (await h.app.inject({ method: "GET", url: "/api/live" })).json() as LiveView;
    expect(live.totals.channels).toBe(3);
    expect(live.channels).toEqual([
      { fundingTxHash: `0x${"2".repeat(64)}`, openedAt: 1002, automated: true },
      { fundingTxHash: `0x${"1".repeat(64)}`, openedAt: 1001, automated: false },
    ]);
  });
});

describe("admin basic auth", () => {
  it("answers 401 with a challenge without or with wrong credentials, on the page and on its API", async () => {
    const h = await adminHarness();
    for (const url of ["/admin", "/admin/", "/admin/api/status", "/admin?x=1"]) {
      const none = await h.app.inject({ method: "GET", url });
      expect(none.statusCode, url).toBe(401);
      expect(none.headers["www-authenticate"]).toMatch(/^Basic realm=/);
      expect((await h.app.inject({ method: "GET", url, headers: basic(CREDS.user, "wrong-password-1") })).statusCode).toBe(401);
      expect((await h.app.inject({ method: "GET", url, headers: basic("root", CREDS.password) })).statusCode).toBe(401);
    }
    expect((await h.app.inject({ method: "POST", url: "/admin/api/pause", payload: { paused: true } })).statusCode).toBe(401);
    // Paths that only start with the same letters are not admin.
    expect((await h.app.inject({ method: "GET", url: "/administrator" })).statusCode).toBe(404);
  });

  it("is switched off (503) when no credentials are configured", async () => {
    const h = await adminHarness(null);
    expect((await h.app.inject({ method: "GET", url: "/admin/api/status", headers: ADMIN })).statusCode).toBe(503);
  });

  it("parses only well-formed Basic headers", () => {
    expect(basicAuthOk(undefined, CREDS)).toBe(false);
    expect(basicAuthOk("Bearer x", CREDS)).toBe(false);
    expect(basicAuthOk(`Basic ${Buffer.from("admincorrect-horse-battery").toString("base64")}`, CREDS)).toBe(false);
    expect(basicAuthOk(ADMIN.authorization, CREDS)).toBe(true);
  });
});

describe("admin screen API", () => {
  it("reports node, seed wallet, channels, seeds, pause, config, workers and invites", async () => {
    const h = await adminHarness();
    await newWorker(h.app);
    const s = (await h.app.inject({ method: "GET", url: "/admin/api/status", headers: ADMIN })).json() as Record<string, unknown>;
    expect(s).toMatchObject({
      node: { reachable: false, info: null },
      seedWallet: { balance: null },
      channels: { ready: 0, total: 0 },
      seeds: { lastDay: 0, limit: TEST_CONFIG.benih_had_sehari },
      pause: { config: false, switch: false, paused: false },
      config: { benih_ckb: TEST_CONFIG.benih_ckb },
      invites: [],
    });
    expect(s.workers).toEqual([expect.objectContaining({ pseudonym: expect.stringMatching(/^tester/), paid: 0, notPaid: 0, skills: "T2" })]);
  });

  it("creates invite codes that open worker sign-up while the gate is on", async () => {
    const db = openDb(":memory:");
    const app = await buildApp({ config: { ...TEST_CONFIG, gerbang_jemputan: true }, db, quiz: TEST_QUIZ, webDist: "/nonexistent", admin: CREDS });
    const made = await app.inject({ method: "POST", url: "/admin/api/invites", headers: ADMIN, payload: { uses: 1, label: "pilot group A" } });
    expect(made.statusCode).toBe(201);
    const { code } = made.json() as { code: string };
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect((await app.inject({ method: "POST", url: "/admin/api/invites", headers: ADMIN, payload: { uses: 0 } })).statusCode).toBe(400);
    const reg = (inviteCode: string, n: number) =>
      app.inject({ method: "POST", url: "/api/workers", payload: { pseudonym: `pilot${n}`, nodePubkey: "03" + String(n).padStart(64, "0"), inviteCode } });
    expect((await reg(code, 1)).statusCode).toBe(201);
    expect((await reg(code, 2)).statusCode).not.toBe(201);
    const s = (await app.inject({ method: "GET", url: "/admin/api/status", headers: ADMIN })).json() as { invites: unknown[]; workers: { invite: string }[] };
    expect(s.invites).toEqual([expect.objectContaining({ code, label: "pilot group A", usesLeft: 0 })]);
    expect(s.workers[0]?.invite).toBe("pilot group A");
  });

  it("creates pilot invite codes whose workers show consent in the worker list and the pilot summary", async () => {
    const db = openDb(":memory:");
    const app = await buildApp({ config: { ...TEST_CONFIG, gerbang_jemputan: true }, db, quiz: TEST_QUIZ, webDist: "/nonexistent", admin: CREDS });
    const made = await app.inject({ method: "POST", url: "/admin/api/invites", headers: ADMIN, payload: { uses: 5, label: "campus pilot", pilot: true } });
    const { code } = made.json() as { code: string };
    const reg = await app.inject({ method: "POST", url: "/api/workers", payload: { pseudonym: "p1", nodePubkey: "03" + "9".repeat(64), inviteCode: code, consent: true } });
    expect(reg.statusCode).toBe(201);
    const s = (await app.inject({ method: "GET", url: "/admin/api/status", headers: ADMIN })).json() as {
      invites: { pilot: boolean }[];
      workers: { pilot: number; consentAt: number | null; survey: number }[];
      pilot: { invites: number; joined: number; consented: number; surveys: number; cohort: { workers: number } };
    };
    expect(s.invites[0]?.pilot).toBe(true);
    expect(s.workers[0]).toMatchObject({ pilot: 1, survey: 0 });
    expect(s.workers[0]?.consentAt).toEqual(expect.any(Number));
    expect(s.pilot).toMatchObject({ invites: 1, joined: 1, consented: 1, surveys: 0, cohort: { workers: 1 } });
  });

  it("pause switch stops new seeds and new tasks, shows in /api/config, and lifts again", async () => {
    const h = await adminHarness();
    const w = await newWorker(h.app);
    const pause = (paused: boolean) => h.app.inject({ method: "POST", url: "/admin/api/pause", headers: ADMIN, payload: { paused } });
    expect((await pause(true)).json()).toEqual({ switch: true, paused: true });
    expect(((await h.app.inject({ method: "GET", url: "/api/config" })).json() as { jeda: boolean }).jeda).toBe(true);
    const task = await h.app.inject({ method: "POST", url: "/api/tasks", headers: w.auth });
    expect(task.statusCode).toBe(503);
    expect(task.json()).toMatchObject({ error: "paused" });
    const seed = await h.app.inject({ method: "POST", url: "/api/workers/me/seed", headers: w.auth, payload: { fundingLock: GOOD_LOCK } });
    expect(seed.statusCode).toBe(503);
    expect(h.seeder.sent).toHaveLength(0);

    await pause(false);
    expect(((await h.app.inject({ method: "GET", url: "/api/config" })).json() as { jeda: boolean }).jeda).toBe(false);
    expect((await h.app.inject({ method: "POST", url: "/api/tasks", headers: w.auth })).statusCode).toBe(201);
  });
});
