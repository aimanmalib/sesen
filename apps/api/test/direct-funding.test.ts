import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { openDb, type Db } from "../src/db.js";
import { FakeSeeder, GOOD_LOCK } from "./support/fake-seeder.js";
import { Clock, newWorker, TEST_CONFIG, TEST_QUIZ } from "./support/fixture.js";
import { MockFiber } from "./support/mock-fiber.js";

// Direct channel funding (PRD 3.4 S2, ADR 0015): one worker at a time gets the turn to fund its channel straight
// from the seed wallet; everyone else, and every failure, falls back to the separate seed.
let app: FastifyInstance;
let db: Db;
let seeder: FakeSeeder;
let clock: Clock;

async function make(over: Partial<typeof TEST_CONFIG> = {}) {
  db = openDb(":memory:");
  seeder = new FakeSeeder();
  clock = new Clock();
  app = await buildApp({ config: { ...TEST_CONFIG, ...over }, db, fiber: new MockFiber(), seeder, quiz: TEST_QUIZ, now: clock.now, webDist: "/nonexistent" });
}
afterEach(async () => app?.close());

const CHANNEL = "0x" + "ab".repeat(32);
const TX = { version: "0x0", inputs: [], outputs: [], witnesses: [] };
const post = (url: string, auth: object, payload?: object, ip = "203.0.113.1") =>
  app.inject({ method: "POST", url, headers: { ...auth, "x-forwarded-for": ip }, ...(payload ? { payload } : {}) });
const offer = (auth: object, ip?: string) => post("/api/workers/me/funding", auth, undefined, ip);
const sign = (auth: object, ip?: string) => post("/api/workers/me/funding/sign", auth, { channelId: CHANNEL, tx: TX }, ip);
const seedRows = () => db.prepare("select kind, status, amount, tx_hash from seeds order by id").all() as { kind: string; status: string; amount: number; tx_hash: string | null }[];

describe("direct channel funding (S2)", () => {
  it("offers the seed wallet's lock, signs once within dana_pekerja_ckb + fee cap and records a channel seed row", async () => {
    await make();
    const w = await newWorker(app);
    const o = await offer(w.auth);
    expect(o.statusCode).toBe(200);
    expect(o.json()).toMatchObject({ mode: "direct", fundingCkb: TEST_CONFIG.dana_pekerja_ckb, fundingLock: { code_hash: GOOD_LOCK.codeHash } });
    const s = await sign(w.auth);
    expect(s.statusCode).toBe(200);
    expect(s.json().txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(s.json().signedTx.witnesses).toEqual(["0xsigned"]);
    const cap = BigInt((TEST_CONFIG.dana_pekerja_ckb + TEST_CONFIG.dana_luar.yuran_maks_ckb) * 1e8);
    expect(seeder.signedFunding[0]?.maxSpend).toBe(cap);
    expect(seedRows()).toEqual([{ kind: "channel", status: "sent", amount: Number(cap - 1000n), tx_hash: s.json().txHash }]);
    // The turn is used up: signing again is refused, and asking again sends this worker to the seed it already has.
    expect((await sign(w.auth)).json().error).toBe("funding_turn");
    expect((await offer(w.auth)).json()).toMatchObject({ mode: "seed", reason: "seeded" });
    expect(seeder.sent).toHaveLength(0);
  });

  it("gives the turn to one worker at a time and to nobody while a seed-wallet transaction is unconfirmed", async () => {
    await make();
    const a = await newWorker(app);
    const b = await newWorker(app);
    expect((await offer(a.auth)).json().mode).toBe("direct");
    expect((await offer(b.auth)).json()).toMatchObject({ mode: "seed", reason: "busy" });
    expect((await sign(b.auth)).statusCode).toBe(409);
    const tx = (await sign(a.auth)).json().txHash as string;
    seeder.status.set(tx, "pending");
    expect((await offer(b.auth)).json()).toMatchObject({ mode: "seed", reason: "busy" });
    seeder.status.set(tx, "committed");
    expect((await offer(b.auth)).json().mode).toBe("direct");
    expect(seedRows()[0]?.status).toBe("confirmed");
  });

  it("lets the turn lapse after dana_luar.sabar_s", async () => {
    await make();
    const a = await newWorker(app);
    const b = await newWorker(app);
    expect((await offer(a.auth)).json().mode).toBe("direct");
    clock.advance(TEST_CONFIG.dana_luar.sabar_s + 1);
    expect((await offer(b.auth)).json().mode).toBe("direct");
    expect((await sign(a.auth)).json().error).toBe("funding_turn");
  });

  it("refuses a transaction that takes more than the cap, marks it failed and lets the separate seed follow", async () => {
    await make();
    const w = await newWorker(app);
    await offer(w.auth);
    seeder.fundingSpend = BigInt(TEST_CONFIG.dana_pekerja_ckb * 1e8) * 2n;
    const s = await sign(w.auth);
    expect(s.statusCode).toBe(422);
    expect(s.json().error).toBe("funding_refused");
    expect(seedRows()[0]?.status).toBe("failed");
    expect((await post("/api/workers/me/seed", w.auth, { fundingLock: GOOD_LOCK })).statusCode).toBe(201);
    expect(seeder.sent).toHaveLength(1);
  });

  it("marks a signed transaction the chain never saw as failed on abandon, and leaves one the chain knows", async () => {
    await make();
    const w = await newWorker(app);
    await offer(w.auth);
    await sign(w.auth);
    expect((await post("/api/workers/me/funding/abandon", w.auth)).json()).toEqual({ status: "failed" });
    expect((await post("/api/workers/me/seed", w.auth, { fundingLock: GOOD_LOCK })).statusCode).toBe(201);
    seeder.status.set(seeder.sent[0]!.txHash, "committed");

    const v = await newWorker(app);
    expect((await offer(v.auth, "198.51.100.9")).json().mode).toBe("direct");
    const tx = (await sign(v.auth, "198.51.100.9")).json().txHash as string;
    seeder.status.set(tx, "pending");
    expect((await post("/api/workers/me/funding/abandon", v.auth)).json()).toEqual({ status: "on_chain" });
  });

  it("counts a signed transaction the chain does not know after dana_luar.sabar_s as failed", async () => {
    await make();
    const w = await newWorker(app);
    await offer(w.auth);
    await sign(w.auth);
    clock.advance(TEST_CONFIG.dana_luar.sabar_s + 1);
    const me = await app.inject({ method: "GET", url: "/api/workers/me/seed", headers: w.auth });
    expect(me.json().status).toBe("failed");
  });

  it("counts against the seed limits, stops while paused and is off when dana_luar.aktif is false", async () => {
    await make({ benih_had_setiap_ip_sehari: 1 });
    const a = await newWorker(app);
    await offer(a.auth);
    await sign(a.auth);
    seeder.status.set(seedRows()[0]!.tx_hash!, "committed");
    expect((await offer((await newWorker(app)).auth)).json().error).toBe("seed_limit_ip");
    await app.close();

    await make({ jeda: true });
    expect((await offer((await newWorker(app)).auth)).json().error).toBe("paused");
    await app.close();

    await make({ dana_luar: { ...TEST_CONFIG.dana_luar, aktif: false } });
    expect((await offer((await newWorker(app)).auth)).json()).toEqual({ mode: "seed", reason: "off" });
  });
});
