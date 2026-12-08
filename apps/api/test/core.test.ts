import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { checkTask, type CheckInput } from "../src/check.js";
import { openDb } from "../src/db.js";
import { AdapterNotAllowedError, assertAdapterAllowed } from "../src/fiber.js";
import { account, balance, LedgerError, post, transfer } from "../src/ledger.js";
import { migrate, MIGRATIONS } from "../src/migrations.js";
import { assertTransition, canTransition, isFinal, TASK_STATES } from "../src/task-state.js";
import { registerWorker, WorkerError } from "../src/workers.js";
import { TEST_CONFIG } from "./support/fixture.js";
import { MockFiber } from "./support/mock-fiber.js";

describe("schema", () => {
  it("migrates a fresh database, is idempotent, and refuses a newer schema", () => {
    const db = openDb(":memory:");
    expect(db.pragma("user_version", { simple: true })).toBe(MIGRATIONS.length);
    expect(migrate(db)).toBe(MIGRATIONS.length);
    const tables = (db.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[]).map((r) => r.name);
    for (const t of ["workers", "seeds", "channels", "requesters", "batches", "items", "tasks", "answers", "ledger_tx", "ledger_entries", "events", "invite_codes"]) {
      expect(tables).toContain(t);
    }
    db.pragma(`user_version = ${MIGRATIONS.length + 1}`);
    expect(() => migrate(db)).toThrow(/newer than this build/);
  });
});

describe("ledger", () => {
  it("records balanced transactions and refuses unbalanced or fractional ones", () => {
    const db = openDb(":memory:");
    transfer(db, "fund", "r1", account.funding("demo"), account.requester(1), 500, 1);
    expect(balance(db, account.requester(1))).toBe(500);
    expect(balance(db, account.funding("demo"))).toBe(-500);
    expect(() => post(db, "bad", "x", [{ account: "a", amount: 5 }, { account: "b", amount: -4 }], 1)).toThrow(LedgerError);
    expect(() => post(db, "bad", "x", [{ account: "a", amount: 0.5 }, { account: "b", amount: -0.5 }], 1)).toThrow(LedgerError);
    expect(() => post(db, "bad", "x", [{ account: "a", amount: 5 }], 1)).toThrow(LedgerError);
    expect((db.prepare("select count(*) as n from ledger_tx").get() as { n: number }).n).toBe(1);
  });
});

describe("task state machine", () => {
  it("allows only the documented moves and keeps final states final", () => {
    expect(canTransition("requested", "locked")).toBe(true);
    expect(canTransition("locked", "submitted")).toBe(true);
    expect(canTransition("submitted", "passed")).toBe(true);
    expect(canTransition("requested", "passed")).toBe(false);
    expect(canTransition("locked", "passed")).toBe(false);
    expect(() => assertTransition("failed", "passed")).toThrow(/cannot go/);
    for (const s of ["passed", "failed", "abandoned", "expired"] as const) {
      expect(isFinal(s)).toBe(true);
      for (const to of TASK_STATES) expect(canTransition(s, to)).toBe(false);
    }
  });
});

describe("K-8 check: each rule decides on its own", () => {
  const base: CheckInput = {
    items: [
      { itemId: 1, goldAnswer: null },
      { itemId: 2, goldAnswer: JSON.stringify({ tokens: ["Meeting", "deadline"] }) },
    ],
    answers: [
      { itemId: 1, value: JSON.stringify("A") },
      { itemId: 2, value: JSON.stringify({ tokens: [" deadline", "meeting"] }) },
    ],
    lockedAt: 0,
    submittedAt: 20_000,
    minSeconds: 15,
  };
  it("passes a complete, unhurried task with the gold item right (set order and case ignored)", () => {
    expect(checkTask(base)).toEqual({ pass: true });
  });
  it("fails a missing or blank answer as incomplete", () => {
    expect(checkTask({ ...base, answers: base.answers.slice(1) })).toEqual({ pass: false, reason: "incomplete" });
    expect(checkTask({ ...base, answers: [{ itemId: 1, value: '"  "' }, base.answers[1]!] })).toEqual({ pass: false, reason: "incomplete" });
  });
  it("fails work sent before the minimum time as too_fast", () => {
    expect(checkTask({ ...base, submittedAt: 14_999 })).toEqual({ pass: false, reason: "too_fast" });
  });
  it("fails a wrong gold answer as gold_wrong (removing the gold rule turns this red)", () => {
    const wrong = [base.answers[0]!, { itemId: 2, value: JSON.stringify({ tokens: ["meeting"] }) }];
    expect(checkTask({ ...base, answers: wrong })).toEqual({ pass: false, reason: "gold_wrong" });
  });
});

describe("Fiber adapter guard", () => {
  it("a production process refuses the test stand-in, at the guard and at app start", async () => {
    expect(() => assertAdapterAllowed(new MockFiber(), "production")).toThrow(AdapterNotAllowedError);
    expect(() => assertAdapterAllowed(new MockFiber(), "test")).not.toThrow();
    expect(() => assertAdapterAllowed({ kind: "fnn" } as never, "production")).not.toThrow();
    vi.stubEnv("NODE_ENV", "production");
    try {
      await expect(buildApp({ config: TEST_CONFIG, db: openDb(":memory:"), fiber: new MockFiber(), webDist: "/nonexistent" })).rejects.toThrow(
        AdapterNotAllowedError,
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("worker registration (K-16, K-17)", () => {
  const pk = "02" + "aa".repeat(32);
  it("stores a pseudonym and node key only, and needs a live invite code when the gate is on", () => {
    const db = openDb(":memory:");
    const gated = { gerbang_jemputan: true };
    expect(() => registerWorker(db, gated, { pseudonym: "ali", nodePubkey: pk }, 1)).toThrow(WorkerError);
    db.prepare("insert into invite_codes (code, uses_left, created_at) values ('PILOT1', 1, 1)").run();
    const { token } = registerWorker(db, gated, { pseudonym: " ali ", nodePubkey: pk.toUpperCase().replace("0X", ""), inviteCode: "PILOT1" }, 1);
    expect(token.length).toBeGreaterThan(30);
    expect(() => registerWorker(db, gated, { pseudonym: "abu", nodePubkey: "03" + "bb".repeat(32), inviteCode: "PILOT1" }, 1)).toThrow(/no uses left/);
    expect(() => registerWorker(db, { gerbang_jemputan: false }, { pseudonym: "x", nodePubkey: pk }, 1)).toThrow(/already registered/);
    expect(() => registerWorker(db, { gerbang_jemputan: false }, { pseudonym: "x", nodePubkey: "04zz" }, 1)).toThrow(WorkerError);
    const row = db.prepare("select * from workers").get() as Record<string, unknown>;
    expect(row.pseudonym).toBe("ali");
    expect(JSON.stringify(row)).not.toContain(token);
  });
});
