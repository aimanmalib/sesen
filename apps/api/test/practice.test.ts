import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, describe, expect, it } from "vitest";
import { MIGRATIONS } from "../src/migrations.js";
import { loadTemplate, practiceItems, templateItems, type T1Template, type T3Template } from "../src/templates.js";
import { answersFor, harness, lockedTask, newWorker, practiceAnswers, seedBatch, type TaskJson } from "./support/fixture.js";

const dir = mkdtempSync(join(tmpdir(), "sesen-kinds-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const write = (name: string, body: unknown) => {
  const p = join(dir, name);
  writeFileSync(p, JSON.stringify(body));
  return p;
};
const pair = (n: number) => ({ en: `sentence ${n}`, a: `ayat ${n}`, b: `ayat lain ${n}` });
const T1: T1Template = {
  id: "t1-test",
  jenis: "T1",
  kelompok: "Test T1",
  peminta: "Test team",
  sumber: "test",
  kuiz: [1, 2, 3, 4].map((n) => ({ ...pair(n), jawapan: n % 2 ? "a" : "b" })),
  emas: [{ ...pair(5), jawapan: "b" }],
  butir: [6, 7, 8, 9].map(pair),
};
const T3: T3Template = {
  id: "t3-test",
  jenis: "T3",
  kelompok: "Test T3",
  peminta: "Test team",
  sumber: "test",
  niat: ["harga", "aduan", "lain"],
  kuiz: ["m1", "m2", "m3", "m4"].map((teks) => ({ teks, niat: "harga" })),
  emas: [{ teks: "m5", niat: "aduan" }],
  butir: ["m6", "m7", "m8", "m9"],
};

describe("T1 and T3 templates", () => {
  it("turn into worker content and gold answers per kind", () => {
    const t1 = templateItems(loadTemplate(write("t1.json", T1)));
    expect(t1.at(-1)).toEqual({ content: { en: "sentence 5", a: "ayat 5", b: "ayat lain 5" }, goldAnswer: '"b"' });
    expect(t1.filter((r) => r.goldAnswer === null)).toHaveLength(4);
    const t3 = templateItems(loadTemplate(write("t3.json", T3)));
    expect(t3.at(-1)).toEqual({ content: { teks: "m5", niat: ["harga", "aduan", "lain"] }, goldAnswer: '"aduan"' });
    expect(practiceItems(T3).map((r) => r.goldAnswer)).toEqual(Array(4).fill('"harga"'));
  });
  it("refuse a gold pair answered 'same', identical options, and an intent not in niat", () => {
    expect(() => loadTemplate(write("s.json", { ...T1, emas: [{ ...pair(5), jawapan: "same" }] }))).toThrow(/emas/);
    expect(() => loadTemplate(write("e.json", { ...T1, butir: [{ en: "x", a: "sama", b: "sama" }] }))).toThrow(/butir/);
    expect(() => loadTemplate(write("n.json", { ...T3, emas: [{ teks: "m5", niat: "tempahan" }] }))).toThrow(/emas/);
    expect(() => loadTemplate(write("k.json", { ...T1, jenis: "T4" }))).toThrow(/jenis T4/);
  });
});

const get = (h: Awaited<ReturnType<typeof harness>>, url: string, headers: Record<string, string>) => h.app.inject({ method: "GET", url, headers });
const post = (h: Awaited<ReturnType<typeof harness>>, url: string, headers: Record<string, string>, payload?: unknown) =>
  h.app.inject({ method: "POST", url, headers, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

describe("practice quiz per task kind", () => {
  it("shows four items without answers and records a pass at the config pass mark", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const view = get(h, "/api/practice/T3", w.auth);
    const body = (await view).body;
    expect((await view).statusCode).toBe(200);
    expect((JSON.parse(body) as { items: unknown[] }).items).toHaveLength(4);
    expect(body).not.toMatch(/jawapan|goldAnswer|"niat":"/);

    const right = practiceAnswers("T3");
    const oneWrong = [...right.slice(0, -1), "not-an-intent"];
    const twoWrong = ["x", "y", ...right.slice(2)];
    const fail = (await post(h, "/api/practice/T3", w.auth, { answers: twoWrong })).json() as { passed: boolean; score: number; right: boolean[] };
    expect(fail).toMatchObject({ passed: false, score: 2, right: [false, false, true, true] });
    const me1 = (await get(h, "/api/workers/me", w.auth)).json() as { skills: string[] };
    expect(me1.skills).toEqual(["T2"]);
    const pass = (await post(h, "/api/practice/T3", w.auth, { answers: oneWrong })).json() as { passed: boolean; score: number };
    expect(pass).toMatchObject({ passed: true, score: h.config.kuiz.ambang_lulus });
    expect(((await get(h, "/api/workers/me", w.auth)).json() as { skills: string[] }).skills).toEqual(["T2", "T3"]);
  });

  it("refuses a short answer list, an unknown kind, and a request without a session", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    expect((await post(h, "/api/practice/T1", w.auth, { answers: ["a"] })).statusCode).toBe(422);
    expect((await get(h, "/api/practice/T9", w.auth)).statusCode).toBe(400);
    expect((await get(h, "/api/practice/T1", {})).statusCode).toBe(401);
  });

  it("gates tasks of an unpractised kind and names the kind; a pass opens them", async () => {
    const h = await harness();
    seedBatch(h.db, { kind: "T1" });
    const w = await newWorker(h.app);
    // The T2 batch comes first for a worker who practised T2 only; asking for T1 names the practice to do.
    const t1 = await post(h, "/api/tasks", w.auth, { kind: "T1" });
    expect(t1.statusCode).toBe(403);
    expect(t1.json()).toMatchObject({ error: "practice_required", kind: "T1" });
    expect((await post(h, "/api/tasks", w.auth, { kind: "T7" })).statusCode).toBe(400);
    await post(h, "/api/practice/T1", w.auth, { answers: practiceAnswers("T1") });
    const ok = await post(h, "/api/tasks", w.auth, { kind: "T1" });
    expect(ok.statusCode).toBe(201);
    expect((ok.json() as TaskJson & { kind: string }).kind).toBe("T1");
  });

  it("asks for practice when the only work left is of a kind the worker has not practised", async () => {
    const h = await harness({}, { fundCkb: 100, kind: "T3" });
    const w = await newWorker(h.app);
    expect((await post(h, "/api/tasks", w.auth)).json()).toMatchObject({ error: "practice_required", kind: "T3" });
  });
});

describe("worker payment history", () => {
  it("lists passed and paid tasks with their hash, newest first, and never a preimage", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t) })).json() as TaskJson;
    h.fiber.settle(t.paymentHash, done.preimage as string);
    await post(h, `/api/tasks/${t.id}/confirm`, w.auth);
    const res = await get(h, "/api/workers/me/payments", w.auth);
    expect(res.json()).toMatchObject({ count: 1, totalShannons: t.amount, payments: [{ taskId: t.id, kind: "T2", paymentHash: t.paymentHash }] });
    expect(res.body).not.toContain((done.preimage as string).slice(2));
    expect((await get(h, "/api/workers/me/payments", {})).statusCode).toBe(401);
  });

  it("lists only the newest dompet.bayaran_maks payments while count and total cover all of them", async () => {
    const h = await harness({ dompet: { bayaran_maks: 1 } });
    const w = await newWorker(h.app);
    const paid: TaskJson[] = [];
    for (let i = 0; i < 2; i++) {
      const t = await lockedTask(h, w);
      h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
      const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers: answersFor(t) })).json() as TaskJson;
      h.fiber.settle(t.paymentHash, done.preimage as string);
      await post(h, `/api/tasks/${t.id}/confirm`, w.auth);
      paid.push(t);
    }
    const body = (await get(h, "/api/workers/me/payments", w.auth)).json() as { payments: { taskId: number }[]; count: number; totalShannons: number };
    expect(body.payments).toHaveLength(1);
    expect(body.payments[0]?.taskId).toBe(paid[1]?.id);
    expect(body.count).toBe(2);
    expect(body.totalShannons).toBe((paid[0]?.amount ?? 0) + (paid[1]?.amount ?? 0));
  });
});

describe("migration 3", () => {
  it("counts a worker already paid for a T2 task as having passed T2 practice", () => {
    const db = new Database(":memory:");
    for (const m of MIGRATIONS.slice(0, 2)) db.exec(m);
    db.exec(`insert into workers (id, pseudonym, node_pubkey, token_hash, created_at) values (1, 'a', 'p1', 't1', 0), (2, 'b', 'p2', 't2', 0);
      insert into requesters (id, name, token_hash, created_at) values (1, 'r', 'rt', 0);
      insert into batches (id, requester_id, template, pay, redundancy, status, created_at) values (1, 1, 't2-rojak', 1, 1, 'running', 0);
      insert into tasks (batch_id, worker_id, status, payment_hash, preimage, amount, fee, requested_at, expires_at, decided_at)
        values (1, 1, 'passed', 'h1', 's1', 1, 0, 0, 1, 50), (1, 2, 'failed', 'h2', 's2', 1, 0, 0, 1, 60);`);
    db.exec(MIGRATIONS[2] as string);
    expect(db.prepare("select worker_id, kind, passed_at from worker_skills").all()).toEqual([{ worker_id: 1, kind: "T2", passed_at: 50 }]);
    expect(db.prepare("select kind from batches").get()).toEqual({ kind: "T2" });
  });
});
