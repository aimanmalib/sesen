import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { AdapterNotAllowedError } from "../src/fiber.js";
import { openDb, type Db } from "../src/db.js";
import { FakeSeeder, GOOD_LOCK } from "./support/fake-seeder.js";
import { Clock, newWorker, TEST_CONFIG, TEST_QUIZ } from "./support/fixture.js";
import { MockFiber } from "./support/mock-fiber.js";

let app: FastifyInstance;
let db: Db;
let seeder: FakeSeeder;
let fiber: MockFiber;
let clock: Clock;

async function make(over: Partial<typeof TEST_CONFIG> = {}, withSeeder = true) {
  db = openDb(":memory:");
  seeder = new FakeSeeder();
  fiber = new MockFiber();
  clock = new Clock();
  app = await buildApp({
    config: { ...TEST_CONFIG, ...over },
    db,
    fiber,
    seeder: withSeeder ? seeder : undefined,
    quiz: TEST_QUIZ,
    now: clock.now,
    webDist: "/nonexistent",
  });
}
afterEach(async () => app?.close());

const lockFor = (n: number) => ({ ...GOOD_LOCK, args: "0x" + n.toString(16).padStart(40, "0") });
const seed = (auth: object, lock = GOOD_LOCK, ip = "203.0.113.1") =>
  app.inject({ method: "POST", url: "/api/workers/me/seed", headers: { ...auth, "x-forwarded-for": ip }, payload: { fundingLock: lock } });

describe("seed (PRD 5.2)", () => {
  it("sends benih_ckb once to the worker's lock and returns the same seed when asked again", async () => {
    await make();
    const w = await newWorker(app);
    const first = await seed(w.auth);
    expect(first.statusCode).toBe(201);
    const body = first.json();
    expect(body).toMatchObject({ status: "sent", amountCkb: TEST_CONFIG.benih_ckb, address: expect.stringMatching(/^ckt1/) });
    expect(body.txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(seeder.sent).toHaveLength(1);
    expect(seeder.sent[0]?.shannons).toBe(BigInt(TEST_CONFIG.benih_ckb * 1e8));
    const again = await seed(w.auth);
    expect(again.json().txHash).toBe(body.txHash);
    expect(seeder.sent).toHaveLength(1);
  });

  it("sends one seed when the same worker asks twice at once", async () => {
    await make();
    seeder.sendDelayMs = 30;
    const w = await newWorker(app);
    const [a, b] = await Promise.all([seed(w.auth), seed(w.auth)]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 201]);
    expect(seeder.sent).toHaveLength(1);
  });

  it("refuses a lock that is not the standard single-key lock", async () => {
    await make();
    const w = await newWorker(app);
    const res = await seed(w.auth, { ...GOOD_LOCK, codeHash: "0x" + "00".repeat(32) });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("lock_not_allowed");
    expect(seeder.sent).toHaveLength(0);
  });

  it("enforces the per-network limit from config", async () => {
    await make({ benih_had_setiap_ip_sehari: 2 });
    const codes: number[] = [];
    for (let i = 0; i < 3; i++) codes.push((await seed((await newWorker(app)).auth, lockFor(i))).statusCode);
    expect(codes).toEqual([201, 201, 429]);
    expect((await seed((await newWorker(app)).auth, lockFor(9), "198.51.100.7")).statusCode).toBe(201);
    clock.advance(86_401);
    expect((await seed((await newWorker(app)).auth, lockFor(10))).statusCode).toBe(201);
  });

  it("enforces the daily limit from config across networks", async () => {
    await make({ benih_had_sehari: 2, benih_had_setiap_ip_sehari: 10 });
    const codes: number[] = [];
    for (let i = 0; i < 3; i++) codes.push((await seed((await newWorker(app)).auth, lockFor(i), `192.0.2.${i}`)).statusCode);
    expect(codes).toEqual([201, 201, 429]);
  });

  it("marks a failed send so the worker can try again, and a failure does not count against the limits", async () => {
    await make({ benih_had_setiap_ip_sehari: 1 });
    const w = await newWorker(app);
    seeder.failNext = true;
    const bad = await seed(w.auth);
    expect(bad.statusCode).toBe(502);
    expect(bad.json().error).toBe("seed_failed");
    const ok = await seed(w.auth);
    expect(ok.statusCode).toBe(201);
    expect(seeder.sent).toHaveLength(1);
  });

  it("stops seeding while paused", async () => {
    await make({ jeda: true });
    const res = await seed((await newWorker(app)).auth);
    expect(res.statusCode).toBe(503);
    expect(seeder.sent).toHaveLength(0);
  });

  it("answers 503 without a seed wallet, and 401 without a session", async () => {
    await make({}, false);
    expect((await seed((await newWorker(app)).auth)).statusCode).toBe(503);
    expect((await seed({})).statusCode).toBe(401);
  });

  it("follows the seed transaction until it is committed", async () => {
    await make();
    const w = await newWorker(app);
    const tx = (await seed(w.auth)).json().txHash as string;
    const get = () => app.inject({ url: "/api/workers/me/seed", headers: w.auth });
    expect((await get()).json().status).toBe("sent");
    seeder.status.set(tx, "committed");
    expect((await get()).json().status).toBe("confirmed");
    expect(db.prepare("select status from seeds").get()).toEqual({ status: "confirmed" });
  });

  it("refuses a stand-in seed wallet in production", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await expect(buildApp({ config: TEST_CONFIG, db: openDb(":memory:"), seeder: new FakeSeeder(), quiz: TEST_QUIZ, webDist: "/nonexistent" })).rejects.toBeInstanceOf(
        AdapterNotAllowedError,
      );
    } finally {
      process.env.NODE_ENV = prev;
    }
  });
});

describe("channel check", () => {
  it("asks the platform node, records a ready channel once and shows it on the worker's status", async () => {
    await make();
    const w = await newWorker(app);
    const post = () => app.inject({ method: "POST", url: "/api/workers/me/channel", headers: w.auth });
    expect((await post()).statusCode).toBe(404);
    fiber.channels.set(w.pubkey, { channelId: "0xc1", state: "NegotiatingFunding", fundingTxHash: null, localBalance: 0, remoteBalance: 0 });
    expect((await post()).json()).toMatchObject({ ready: false, state: "NegotiatingFunding" });
    fiber.channels.set(w.pubkey, { channelId: "0xc1", state: "ChannelReady", fundingTxHash: "0x" + "f0".repeat(32), localBalance: 1, remoteBalance: 2 });
    expect((await post()).json()).toMatchObject({ ready: true, fundingTxHash: "0x" + "f0".repeat(32) });
    await post();
    expect(db.prepare("select count(*) as n from channels").get()).toEqual({ n: 1 });
    const me = (await app.inject({ url: "/api/workers/me", headers: w.auth })).json();
    expect(me.channel).toEqual({ channelId: "0xc1", fundingTxHash: "0x" + "f0".repeat(32) });
  });
});

describe("eligibility quiz", () => {
  it("serves the questions without the answers", async () => {
    await make();
    const body = (await app.inject({ url: "/api/quiz" })).body;
    expect(JSON.parse(body).soalan).toHaveLength(TEST_QUIZ.soalan.length);
    expect(body).not.toContain("jawapan");
  });

  it("passes at the config threshold and keeps the pass", async () => {
    await make();
    const w = await newWorker(app);
    const right = Object.fromEntries(TEST_QUIZ.soalan.map((q) => [q.id, q.jawapan]));
    const post = (answers: Record<string, number>) => app.inject({ method: "POST", url: "/api/workers/me/quiz", headers: w.auth, payload: { answers } });
    const oneWrong = { ...right, a: 1 - (right.a as number), b: 1 - (right.b as number) };
    expect((await post(oneWrong)).json()).toEqual({ correct: 2, required: TEST_CONFIG.kuiz.ambang_lulus, passed: false });
    expect((await post(right)).json()).toMatchObject({ correct: 4, passed: true });
    expect((await app.inject({ url: "/api/workers/me", headers: w.auth })).json().quizPassed).toBe(true);
    expect((await post({ a: 0 })).statusCode).toBe(422);
  });
});
