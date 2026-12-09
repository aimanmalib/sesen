import { describe, expect, it } from "vitest";
import { createInvite } from "../src/invites.js";
import { computeMetrics, percentile } from "../src/metrics.js";
import { metricsMarkdown } from "../src/metrics-report.js";
import { answersFor, harness, lockedTask, newWorker, type Harness, type TaskJson } from "./support/fixture.js";

// Pilot mode (PRD 8.1): consent screen for pilot invite codes, the five-question survey, and the H2-H4 numbers.
type W = Awaited<ReturnType<typeof newWorker>>;
const register = (h: Harness, code: string, consent?: boolean) =>
  h.app.inject({ method: "POST", url: "/api/workers", payload: { pseudonym: "pilot-person", nodePubkey: "02" + "7a".repeat(32), inviteCode: code, ...(consent === undefined ? {} : { consent }) } });
const usesLeft = (h: Harness, code: string) => (h.db.prepare("select uses_left as n from invite_codes where code = ?").get(code) as { n: number }).n;

async function paidTask(h: Harness, w: W): Promise<TaskJson> {
  const t = await lockedTask(h, w);
  h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
  const passed = (await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: w.auth, payload: { answers: answersFor(t) } })).json() as TaskJson;
  h.fiber.settle(t.paymentHash, passed.preimage as string);
  h.clock.advance(0.6);
  return (await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/confirm`, headers: w.auth })).json() as TaskJson;
}

async function failedTask(h: Harness, w: W): Promise<void> {
  const t = await lockedTask(h, w);
  h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
  await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: w.auth, payload: { answers: answersFor(t, false) } });
  h.fiber.cancel(t.paymentHash);
  await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/confirm`, headers: w.auth });
}

const survey = (h: Harness, w: W, body: unknown) => h.app.inject({ method: "POST", url: "/api/workers/me/survey", headers: w.auth, payload: body as object });
const GOOD = { scale: { easy: 4, trust: 5 }, open: { confusing: "  what locked means  " } };

describe("pilot consent", () => {
  it("a pilot code needs the consent screen accepted, and keeps its use until then", async () => {
    const h = await harness({ gerbang_jemputan: true });
    const code = createInvite(h.db, 3, "pilot group", 1, true);
    for (const consent of [undefined, false]) {
      const res = await register(h, code, consent);
      expect(res.statusCode).toBe(422);
      expect(res.json()).toMatchObject({ error: "consent_required" });
    }
    expect(usesLeft(h, code)).toBe(3);
    const ok = await register(h, code, true);
    expect(ok.statusCode).toBe(201);
    expect(usesLeft(h, code)).toBe(2);
    const row = h.db.prepare("select consent_at from workers where id = ?").get((ok.json() as { workerId: number }).workerId) as { consent_at: number };
    expect(row.consent_at).toBe(h.clock.now());
  });

  it("an ordinary code needs no consent and records none", async () => {
    const h = await harness({ gerbang_jemputan: true });
    const code = createInvite(h.db, 1, "judges", 1);
    const res = await register(h, code);
    expect(res.statusCode).toBe(201);
    expect(h.db.prepare("select consent_at from workers").get()).toEqual({ consent_at: null });
  });
});

describe("pilot survey", () => {
  it("opens after the configured paid tasks, is answered once, and stores the trimmed answers", async () => {
    const h = await harness();
    const code = createInvite(h.db, 5, "pilot", 1, true);
    const w = await newWorker(h.app, code, true, { consent: true });
    const status = async () => (await h.app.inject({ method: "GET", url: "/api/workers/me/pilot", headers: w.auth })).json() as { member: boolean; survey: string };
    expect(await status()).toMatchObject({ member: true, survey: "waiting" });
    expect((await survey(h, w, GOOD)).statusCode).toBe(409);
    await paidTask(h, w);
    expect(await status()).toMatchObject({ member: true, survey: "due" });
    const res = await survey(h, w, GOOD);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ survey: "done" });
    expect(JSON.parse((h.db.prepare("select answers from survey_responses").get() as { answers: string }).answers)).toEqual({
      scale: { easy: 4, trust: 5 },
      open: { confusing: "what locked means" },
    });
    expect((await survey(h, w, GOOD)).json()).toMatchObject({ error: "survey_done" });
  });

  it.each([
    ["a scale question missing", { scale: { easy: 4 }, open: {} }],
    ["a value above the scale", { scale: { easy: 6, trust: 1 }, open: {} }],
    ["a value of zero", { scale: { easy: 0, trust: 1 }, open: {} }],
    ["an unknown question", { scale: { easy: 1, trust: 1, other: 2 }, open: {} }],
    ["an open answer too long", { scale: { easy: 1, trust: 1 }, open: { confusing: "x".repeat(201) } }],
  ])("rejects %s", async (_n, body) => {
    const h = await harness();
    const w = await newWorker(h.app, createInvite(h.db, 1, "", 1, true), true, { consent: true });
    await paidTask(h, w);
    const res = await survey(h, w, body);
    expect(res.statusCode).toBe(422);
    expect(h.db.prepare("select count(*) as n from survey_responses").get()).toEqual({ n: 0 });
  });

  it("is not for workers outside the pilot", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    await paidTask(h, w);
    expect((await survey(h, w, GOOD)).json()).toMatchObject({ error: "not_pilot" });
  });
});

describe("H2-H4 metrics", () => {
  it("nearest-rank percentile", () => {
    expect(percentile([], 95)).toBeNull();
    expect(percentile([5], 95)).toBe(5);
    expect(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95)).toBe(95);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
  });

  it("splits pilot, scripted smoke runs and others, and counts release time, payment and refunds per cohort", async () => {
    const h = await harness({}, { fundCkb: 200, ordinary: 40 });
    const pilot = await newWorker(h.app, createInvite(h.db, 5, "", 1, true), true, { consent: true });
    const smoke = await newWorker(h.app, undefined, true, { pseudonym: "smoke-run-1" });
    await newWorker(h.app);
    await paidTask(h, pilot);
    await paidTask(h, pilot);
    await failedTask(h, pilot);
    await paidTask(h, smoke);
    await survey(h, pilot, GOOD);
    const m = computeMetrics(h.db, h.config, 0);
    expect(m.cohorts.pilot).toMatchObject({
      workers: 1,
      workersPaid: 1,
      release: { n: 2, medianMs: 600, p95Ms: 600 },
      reliability: { passed: 2, paid: 2, paidShare: 1, notPassed: 1, refunded: 1, stillLocked: 0 },
      judgments: 15,
    });
    expect(m.cohorts.automated).toMatchObject({ workers: 1, reliability: { passed: 1, paid: 1 } });
    expect(m.cohorts.other).toMatchObject({ workers: 1, workersPaid: 0, release: { n: 0, medianMs: null } });
    expect(m.pilot).toMatchObject({ invites: 1, joined: 1, consented: 1, surveys: 1, openAnswers: { confusing: 1 } });
    expect(m.pilot.scale.easy).toEqual({ n: 1, mean: 4, median: 4, counts: [0, 0, 0, 1, 0] });
    const md = metricsMarkdown(m);
    expect(md).toContain("| pilot | 1 | 1 | 2 | 600 ms | 600 ms | 600 ms | 2 | 2 | 100.0 % | 1 | 1 | 0 |");
    expect(md).toContain("| easy | 1 | 4.00 | 4.0 | 0 / 0 / 0 / 1 / 0 |");
  });

  it("flags a not-passed task whose lock was never returned", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: w.auth, payload: { answers: answersFor(t, false) } });
    // The browser never cancelled the invoice, so the lock is still held.
    expect(computeMetrics(h.db, h.config, 0).cohorts.other.reliability).toMatchObject({ notPassed: 1, refunded: 0, stillLocked: 1 });
  });
});
