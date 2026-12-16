import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { openDb, type Db } from "../src/db.js";
import { addInviteUses, createInvite } from "../src/invites.js";
import { FakeSeeder, GOOD_LOCK } from "./support/fake-seeder.js";
import { Clock, newWorker, TEST_CONFIG, TEST_QUIZ } from "./support/fixture.js";
import { MockFiber } from "./support/mock-fiber.js";

/**
 * A known invite code lifts the per-network seed limit (judges and students behind one shared address), while the
 * daily limit, the code's uses and the pause switch still hold (ADR 0021, amended). The first screen asks
 * /api/setup/room before the name and the quiz.
 */
let app: FastifyInstance;
let db: Db;
let seeder: FakeSeeder;
let clock: Clock;

const PER_IP = 12;
const PER_DAY = 120;
const SHARED = "203.0.113.9";

async function make(over: Partial<typeof TEST_CONFIG> = {}) {
  db = openDb(":memory:");
  seeder = new FakeSeeder();
  clock = new Clock();
  app = await buildApp({
    config: { ...TEST_CONFIG, benih_had_setiap_ip_sehari: PER_IP, benih_had_sehari: PER_DAY, ...over },
    db,
    fiber: new MockFiber(),
    seeder,
    quiz: TEST_QUIZ,
    now: clock.now,
    webDist: "/nonexistent",
  });
}
afterEach(async () => app?.close());

let lockN = 0;
const nextLock = () => ({ ...GOOD_LOCK, args: "0x" + (++lockN).toString(16).padStart(40, "0") });
const seed = async (code: string | undefined, ip = SHARED) => {
  const w = await newWorker(app, code, false);
  return app.inject({ method: "POST", url: "/api/workers/me/seed", headers: { ...w.auth, "x-forwarded-for": ip }, payload: { fundingLock: nextLock() } });
};
const room = async (invite?: string, ip = SHARED) =>
  (
    await app.inject({
      method: "GET",
      url: `/api/setup/room${invite === undefined ? "" : `?invite=${encodeURIComponent(invite)}`}`,
      headers: { "x-forwarded-for": ip },
    })
  ).json() as { open: boolean; reason: string | null; invite: string };

describe("seed limits with an invite code", () => {
  it("lets 13 workers with a code set up from one network, and refuses the next one without a code", async () => {
    await make();
    const code = createInvite(db, 200, "judges", clock.now());
    const withCode: number[] = [];
    for (let i = 0; i < PER_IP + 1; i++) withCode.push((await seed(code)).statusCode);
    expect(withCode).toEqual(Array(PER_IP + 1).fill(201));
    const without = await seed(undefined);
    expect(without.statusCode).toBe(429);
    expect(without.json().error).toBe("seed_limit_ip");
    // Another network without a code still has room.
    expect((await seed(undefined, "198.51.100.3")).statusCode).toBe(201);
  });

  it("still refuses worker 121 of the day, code or not", async () => {
    await make();
    const code = createInvite(db, 1000, "pilot", clock.now());
    for (let i = 0; i < PER_DAY; i++) expect((await seed(code, `192.0.2.${i % 200}`)).statusCode).toBe(201);
    const over = await seed(code);
    expect(over.statusCode).toBe(429);
    expect(over.json().error).toBe("seed_limit_day");
    expect(seeder.sent).toHaveLength(PER_DAY);
  });

  it("treats a code that does not exist as no code", async () => {
    await make({ benih_had_setiap_ip_sehari: 1 });
    expect((await seed("NOSUCH")).statusCode).toBe(201);
    expect((await seed("NOSUCH")).json().error).toBe("seed_limit_ip");
  });
});

describe("GET /api/setup/room (first screen)", () => {
  it("says the network is busy without a code, and open with a usable code", async () => {
    await make({ benih_had_setiap_ip_sehari: 1 });
    const code = createInvite(db, 5, "judges", clock.now());
    expect(await room()).toEqual({ open: true, reason: null, invite: "none" });
    await seed(undefined);
    expect(await room()).toEqual({ open: false, reason: "seed_limit_ip", invite: "none" });
    expect(await room(code)).toEqual({ open: true, reason: null, invite: "usable" });
    expect(await room("NOSUCH")).toEqual({ open: false, reason: "seed_limit_ip", invite: "unusable" });
    expect(await room(undefined, "198.51.100.4")).toMatchObject({ open: true });
  });

  it("says when today's seeds are all sent, and when setup is paused", async () => {
    await make({ benih_had_sehari: 1 });
    const code = createInvite(db, 5, "judges", clock.now());
    await seed(code, "192.0.2.50");
    expect(await room(code)).toEqual({ open: false, reason: "seed_limit_day", invite: "usable" });
    await app.close();
    await make({ jeda: true });
    expect(await room()).toMatchObject({ open: false, reason: "paused" });
  });

  it("does not count a code with no uses left as usable", async () => {
    await make({ gerbang_jemputan: true });
    const code = createInvite(db, 1, "one", clock.now());
    await newWorker(app, code, false);
    expect((await room(code)).invite).toBe("unusable");
  });
});

describe("addInviteUses (invite-cli add)", () => {
  it("adds uses to an existing code within the maximum, and returns null for an unknown code", async () => {
    await make();
    const code = createInvite(db, 9, "pilot", clock.now(), true);
    expect(addInviteUses(db, code, 40)).toBe(49);
    expect(addInviteUses(db, code, 1000)).toBe(1000);
    expect(addInviteUses(db, "NOSUCH", 5)).toBeNull();
    expect(() => addInviteUses(db, code, 0)).toThrow(RangeError);
  });
});
