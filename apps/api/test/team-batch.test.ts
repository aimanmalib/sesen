import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { openDb } from "../src/db.js";
import { account, balance } from "../src/ledger.js";
import { fundTeam, loadTeamBatch } from "../src/team-batch.js";
import { englishPositions, KINDS, loadTemplate, loadTemplates, QUIZ_ITEMS, templateItems, type Template } from "../src/templates.js";
import { MockFiber } from "./support/mock-fiber.js";
import { Clock, newWorker, TEST_CONFIG, TEST_QUIZ, type TaskJson } from "./support/fixture.js";

// Shape of the shipped templates, never their sentences: the team edits content without touching these tests.
describe("task templates in config/tugasan", () => {
  const templates = loadTemplates();
  it("cover all three task kinds (PRD 7)", () => {
    expect(new Set([...templates.values()].map((t) => t.jenis))).toEqual(new Set(KINDS));
  });
  it("load, and each has its quiz, at least one gold item and items enough for a task", () => {
    expect(templates.size).toBeGreaterThan(0);
    for (const t of templates.values()) {
      expect(t.kuiz).toHaveLength(QUIZ_ITEMS);
      expect(t.emas.length).toBeGreaterThan(0);
      expect(t.butir.length).toBeGreaterThanOrEqual(TEST_CONFIG.pertimbangan_setiap_tugasan - 1);
      if (t.jenis !== "T2") continue;
      for (const g of t.emas) {
        const tokens = g.teks.split(" ");
        expect(englishPositions(g).map((i) => tokens[i]).sort()).toEqual([...new Set(g.inggeris)].sort());
      }
    }
  });
});

const dir = mkdtempSync(join(tmpdir(), "sesen-tpl-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const FROZEN: Template = {
  id: "t2-test",
  jenis: "T2",
  kelompok: "Test batch",
  peminta: "Test team",
  sumber: "test",
  kuiz: ["a b", "c d", "e f", "g h"].map((teks) => ({ teks, inggeris: [] })),
  emas: [{ teks: "esok ada meeting dan meeting lagi", inggeris: ["meeting"] }],
  butir: ["satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "lapan"],
};
const write = (name: string, body: unknown) => {
  const p = join(dir, name);
  writeFileSync(p, JSON.stringify(body));
  return p;
};

describe("template checks", () => {
  it("marks every position of a repeated English word in the gold answer", () => {
    const gold = templateItems(loadTemplate(write("ok.json", FROZEN))).filter((i) => i.goldAnswer !== null);
    expect(gold).toEqual([{ content: { tokens: ["esok", "ada", "meeting", "dan", "meeting", "lagi"] }, goldAnswer: "[2,4]" }]);
  });
  it("refuses a gold word missing from its sentence, a short quiz, and a repeated sentence", () => {
    expect(() => loadTemplate(write("w.json", { ...FROZEN, emas: [{ teks: "esok ada mesyuarat", inggeris: ["meeting"] }] }))).toThrow(/not a word/);
    expect(() => loadTemplate(write("q.json", { ...FROZEN, kuiz: FROZEN.kuiz.slice(1) }))).toThrow(/kuiz/);
    expect(() => loadTemplate(write("d.json", { ...FROZEN, butir: [...FROZEN.butir, "satu"] }))).toThrow(/twice/);
  });
});

async function teamApp() {
  const db = openDb(":memory:");
  const fiber = new MockFiber();
  const clock = new Clock();
  const app = await buildApp({ config: TEST_CONFIG, db, fiber, quiz: TEST_QUIZ, now: clock.now, webDist: "/nonexistent" });
  const batch = loadTeamBatch(db, TEST_CONFIG, FROZEN, clock.now());
  fundTeam(db, batch.requesterId, 100, clock.now());
  return { db, fiber, clock, app, batch };
}

describe("team batch", () => {
  it("loads once per template; a second load changes nothing", async () => {
    const { db, batch } = await teamApp();
    expect(batch).toMatchObject({ created: true, items: FROZEN.butir.length + FROZEN.emas.length });
    expect(loadTeamBatch(db, TEST_CONFIG, FROZEN, 2)).toMatchObject({ created: false, batchId: batch.batchId });
    expect((db.prepare("select count(*) as n from batches").get() as { n: number }).n).toBe(1);
    expect(balance(db, account.requester(batch.requesterId))).toBe(100e8);
    expect(() => fundTeam(db, 999, 1, 3)).toThrow(/no requester/);
  });

  it("a worker who has not passed the quiz cannot start a paid task", async () => {
    const { app } = await teamApp();
    const w = await newWorker(app, undefined, false);
    const res = await app.inject({ method: "POST", url: "/api/tasks", headers: w.auth });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: "quiz_required" });
  });

  it("pass over a team batch: the gold item is checked by word position, and `current` follows the task until paid", async () => {
    const { app, fiber, clock } = await teamApp();
    const w = await newWorker(app);
    const get = async () => ((await app.inject({ method: "GET", url: "/api/tasks/current", headers: w.auth })).json() as { task: (TaskJson & { held: boolean; template: string }) | null }).task;
    expect(await get()).toBeNull();
    const t = (await app.inject({ method: "POST", url: "/api/tasks", headers: w.auth })).json() as TaskJson & { template: string };
    expect(t.template).toBe(FROZEN.id);
    expect((await get())?.id).toBe(t.id);
    const invoice = fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
    await app.inject({ method: "POST", url: `/api/tasks/${t.id}/invoice`, headers: w.auth, payload: { invoice } });
    const answers = (t.items as unknown as { id: number; content: { tokens: string[] } }[]).map((it) => ({
      itemId: it.id,
      value: it.content.tokens.flatMap((x, i) => (x === "meeting" ? [i] : [])),
      ms: 1000,
    }));
    clock.advance(TEST_CONFIG.masa_minimum_tugasan_s + 1);
    const done = (await app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: w.auth, payload: { answers } })).json() as TaskJson;
    expect(done.status).toBe("passed");
    // Decided but still holding funds: a reloaded page must be able to finish the settle.
    expect(await get()).toMatchObject({ id: t.id, held: true, status: "passed" });
    fiber.settle(t.paymentHash, done.preimage as string);
    await app.inject({ method: "POST", url: `/api/tasks/${t.id}/confirm`, headers: w.auth });
    expect(await get()).toBeNull();
  });
});
