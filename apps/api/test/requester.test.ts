import { describe, expect, it } from "vitest";
import { ckbToShannons, feeFor } from "../src/amount.js";
import { exportCsv, exportJsonl, itemResults } from "../src/board.js";
import { account, balance, ledgerTotal, unbalancedTransactions } from "../src/ledger.js";
import { parseCsv, parseRows } from "../src/rows.js";
import { englishPositions, loadTemplates, tokenize, type T1Template, type T2Template } from "../src/templates.js";
import { harness, lockedTask, newWorker, TEST_CONFIG, type Harness, type TaskJson } from "./support/fixture.js";

// Requester workspace (PRD 3.2): secret link, demo credit, Fiber funding invoice, batch from a template, cost preview,
// launch/pause/end, board and export. Amounts are asserted relative to the frozen TEST_CONFIG, never config/sesen.json.
const T2 = [...loadTemplates().values()].find((t): t is T2Template => t.jenis === "T2") as T2Template;
const T1: T1Template = { id: "t1-frozen", jenis: "T1", kelompok: "k", peminta: "p", sumber: "s", kuiz: [], emas: [], butir: [] };
const SIZE = TEST_CONFIG.pertimbangan_setiap_tugasan;

async function workspace(h: Harness, name = "NLP lab") {
  const res = await h.app.inject({ method: "POST", url: "/api/requesters", payload: { name } });
  expect(res.statusCode).toBe(201);
  const { token } = res.json() as { token: string };
  return { token, headers: { authorization: `Bearer ${token}` } };
}
const lines = (n: number, prefix = "Saya nak check status order") => Array.from({ length: n }, (_, i) => `${prefix} nombor ${i + 1}`).join("\n");
const batchBody = (over: Record<string, unknown> = {}) => ({ name: "Rojak set", template: T2.id, format: "lines", text: lines(8), payCkb: 2, redundancy: 2, ...over });

describe("workspace by secret link", () => {
  it("creates a workspace whose token is the only key; a wrong or missing token is 401", async () => {
    const h = await harness();
    const w = await workspace(h);
    expect(w.token).toMatch(/^rq_[A-Za-z0-9_-]{40,}$/);
    const me = await h.app.inject({ method: "GET", url: "/api/requester", headers: w.headers });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ name: "NLP lab", balance: 0, batches: [] });
    expect((await h.app.inject({ method: "GET", url: "/api/requester" })).statusCode).toBe(401);
    expect((await h.app.inject({ method: "GET", url: "/api/requester", headers: { authorization: "Bearer rq_nope" } })).statusCode).toBe(401);
    // The token itself is never stored.
    expect(JSON.stringify(h.db.prepare("select * from requesters").all())).not.toContain(w.token);
    expect((await h.app.inject({ method: "POST", url: "/api/requesters", payload: { name: "  " } })).statusCode).toBe(422);
  });
});

describe("demo credit", () => {
  it("adds the configured DEMO amount once per workspace per hour, and at most the hourly limit overall", async () => {
    const h = await harness({ kredit_demo_had_sejam: 2 });
    const a = await workspace(h, "a");
    const first = await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers: a.headers });
    expect(first.json()).toEqual({ balance: ckbToShannons(TEST_CONFIG.kredit_demo_ckb) });
    expect((await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers: a.headers })).statusCode).toBe(429);
    const b = await workspace(h, "b");
    expect((await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers: b.headers })).statusCode).toBe(200);
    const c = await workspace(h, "c");
    expect((await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers: c.headers })).statusCode).toBe(429);
    h.clock.advance(3601);
    expect((await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers: c.headers })).statusCode).toBe(200);
    expect(unbalancedTransactions(h.db)).toEqual([]);
  });
});

describe("rows", () => {
  it("reads quoted CSV fields with commas, doubled quotes and line breaks", () => {
    expect(parseCsv('text\n"a, b"\n"say ""hi""\nthere"\r\nplain\n')).toEqual([
      { line: 1, fields: ["text"] },
      { line: 2, fields: ["a, b"] },
      { line: 3, fields: ['say "hi"\nthere'] },
      { line: 5, fields: ["plain"] },
    ]);
  });
  it("reads T1 pairs split on a tab or ' | ', and names the line of each problem", () => {
    const t = parseRows(T1, "lines", "Hello\tHalo\tHai\n\nBye | Selamat tinggal | Jumpa lagi\nonly one field\nSame | x | x\nHello\tHalo\tHai", 500, 500);
    expect(t.items).toEqual([
      { en: "Hello", a: "Halo", b: "Hai" },
      { en: "Bye", a: "Selamat tinggal", b: "Jumpa lagi" },
    ]);
    expect(t.problems).toEqual([
      { line: 4, problem: "fields" },
      { line: 5, problem: "empty" },
      { line: 6, problem: "duplicate" },
    ]);
  });
  it("needs the kind's CSV header, limits length and count", () => {
    expect(parseRows(T2, "csv", "sentence\nabc", 500, 500).problems).toEqual([{ line: 1, problem: "header" }]);
    const csv = parseRows(T2, "csv", "id,text\n1,Saya nak pergi meeting\n2," + "x".repeat(20), 10, 500);
    expect(csv.items).toEqual([]);
    expect(csv.problems.map((p) => p.problem)).toEqual(["too_long", "too_long"]);
    const many = parseRows(T2, "lines", lines(5), 500, 3);
    expect(many.items).toHaveLength(3);
    expect(many.problems).toEqual([{ line: 4, problem: "too_many" }]);
    expect(parseRows(T2, "lines", "Saya  nak   meeting", 500, 5).items).toEqual([{ tokens: ["Saya", "nak", "meeting"] }]);
  });
});

describe("batches", () => {
  it("previews the cost from config: tasks of (size - 1) items plus one gold, pay + platform fee each", async () => {
    const h = await harness();
    const w = await workspace(h);
    const res = await h.app.inject({ method: "POST", url: "/api/requester/preview", headers: w.headers, payload: batchBody({ text: lines(10), redundancy: 3, payCkb: 4 }) });
    const pay = ckbToShannons(4);
    const fee = feeFor(pay, TEST_CONFIG.yuran_platform_peratus);
    const tasks = Math.ceil((10 * 3) / (SIZE - 1));
    expect(res.json()).toMatchObject({ items: 10, redundancy: 3, tasks, pay, fee, total: tasks * (pay + fee), problemCount: 0 });
    for (const [over, code] of [
      [{ payCkb: TEST_CONFIG.peminta.bayaran_maks_ckb + 1 }, "bad_pay"],
      [{ redundancy: TEST_CONFIG.peminta.lebihan_maks + 1 }, "bad_redundancy"],
      [{ template: "nope" }, "unknown_template"],
    ] as const) {
      expect((await h.app.inject({ method: "POST", url: "/api/requester/preview", headers: w.headers, payload: batchBody(over) })).json()).toMatchObject({ error: code });
    }
  });

  it("creates a draft with the requester's items and the template's gold, then launch needs money, pause and end follow", async () => {
    const h = await harness();
    const w = await workspace(h);
    const bad = await h.app.inject({ method: "POST", url: "/api/requester/batches", headers: w.headers, payload: batchBody({ format: "csv", text: "nope\nx" }) });
    expect(bad.statusCode).toBe(422);
    expect(bad.json()).toMatchObject({ error: "rows_invalid", problemCount: 1 });
    const res = await h.app.inject({ method: "POST", url: "/api/requester/batches", headers: w.headers, payload: batchBody() });
    expect(res.statusCode).toBe(201);
    const b = res.json() as { id: number; status: string; items: number; wanted: number; done: number; kind: string };
    expect(b).toMatchObject({ status: "draft", items: 8, wanted: 16, done: 0, kind: "T2" });
    const gold = h.db.prepare("select count(*) as n from items where batch_id = ? and gold_answer is not null").get(b.id) as { n: number };
    expect(gold.n).toBe(T2.emas.length);

    const act = (action: string) => h.app.inject({ method: "POST", url: `/api/requester/batches/${b.id}/status`, headers: w.headers, payload: { action } });
    expect((await act("launch")).json()).toMatchObject({ error: "insufficient_funds" });
    expect((await act("pause")).json()).toMatchObject({ error: "wrong_state" });
    await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers: w.headers });
    expect((await act("launch")).json()).toMatchObject({ status: "running" });
    expect((await act("pause")).json()).toMatchObject({ status: "paused" });
    expect((await act("launch")).json()).toMatchObject({ status: "running" });
    expect((await act("end")).json()).toMatchObject({ status: "ended" });
    expect((await act("launch")).json()).toMatchObject({ error: "wrong_state" });
    // Another workspace cannot see or steer the batch.
    const other = await workspace(h, "other");
    expect((await h.app.inject({ method: "POST", url: `/api/requester/batches/${b.id}/status`, headers: other.headers, payload: { action: "end" } })).statusCode).toBe(404);
    expect((await h.app.inject({ method: "GET", url: `/api/requester/batches/${b.id}/export`, headers: other.headers })).statusCode).toBe(404);
  });

  it("pays a worker from the requester's balance; the board and the ledger agree after the batch", async () => {
    // The seeded team batch has no money, so the worker is handed the requester's batch.
    const h = await harness({}, { fundCkb: 0 });
    const w = await workspace(h);
    await h.app.inject({ method: "POST", url: "/api/requester/demo-credit", headers: w.headers });
    const b = (await h.app.inject({ method: "POST", url: "/api/requester/batches", headers: w.headers, payload: batchBody({ text: lines(4), redundancy: 1 }) })).json() as { id: number };
    await h.app.inject({ method: "POST", url: `/api/requester/batches/${b.id}/status`, headers: w.headers, payload: { action: "launch" } });

    const worker = await newWorker(h.app);
    const t = await lockedTask(h, worker);
    expect(h.db.prepare("select batch_id from tasks where id = ?").get(t.id)).toEqual({ batch_id: b.id });
    h.clock.advance(TEST_CONFIG.masa_minimum_tugasan_s + 1);
    const goldOf = new Map(T2.emas.map((g) => [tokenize(g.teks).join(" "), englishPositions(g)]));
    const answers = (t.items as unknown as { id: number; content: { tokens: string[] } }[]).map((it) => ({
      itemId: it.id,
      value: goldOf.get(it.content.tokens.join(" ")) ?? [0],
      ms: 3000,
    }));
    const done = (await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: worker.auth, payload: { answers } })).json() as TaskJson;
    expect(done.status).toBe("passed");
    h.fiber.settle(done.paymentHash, done.preimage as string);
    await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/confirm`, headers: worker.auth });

    const pay = ckbToShannons(2);
    const fee = feeFor(pay, TEST_CONFIG.yuran_platform_peratus);
    const board = (await h.app.inject({ method: "GET", url: "/api/requester", headers: w.headers })).json() as { balance: number; batches: Record<string, unknown>[] };
    expect(board.balance).toBe(ckbToShannons(TEST_CONFIG.kredit_demo_ckb) - pay - fee);
    expect(board.batches[0]).toMatchObject({ id: b.id, done: SIZE - 1, passed: 1, failed: 0, passRate: 1, spent: pay + fee, locked: 0 });
    expect(ledgerTotal(h.db)).toBe(0);
    expect(unbalancedTransactions(h.db)).toEqual([]);
    expect(balance(h.db, account.fee)).toBe(fee);
  });
});

describe("export", () => {
  async function voted() {
    const h = await harness({}, { fundCkb: 0, ordinary: 0, gold: 0 });
    const w = await workspace(h);
    const b = (await h.app.inject({ method: "POST", url: "/api/requester/batches", headers: w.headers, payload: batchBody({ text: "=SUM(A1) one\nkata two\nayat three" }) })).json() as { id: number };
    const items = (h.db.prepare("select id from items where batch_id = ? and gold_answer is null order by id").all(b.id) as { id: number }[]).map((r) => r.id);
    const worker = (name: string) => Number(h.db.prepare("insert into workers (pseudonym, node_pubkey, token_hash, created_at) values (?, ?, ?, 1)").run(name, name, name).lastInsertRowid);
    let n = 0;
    const task = (workerId: number, status: string, votes: unknown[]) => {
      const id = Number(
        h.db
          .prepare("insert into tasks (batch_id, worker_id, status, payment_hash, preimage, amount, fee, requested_at, expires_at, decided_at) values (?, ?, ?, ?, 'p', 1, 0, 1, 2, ?)")
          .run(b.id, workerId, status, `0x${++n}`, n).lastInsertRowid,
      );
      votes.forEach((v, i) => {
        h.db.prepare("insert into task_items (task_id, item_id, position) values (?, ?, ?)").run(id, items[i], i);
        h.db.prepare("insert into answers (task_id, item_id, value, ms) values (?, ?, ?, 1000)").run(id, items[i], JSON.stringify(v));
      });
    };
    task(worker("amy"), "passed", [[2], [1, 0], [0]]);
    task(worker("ben"), "passed", [[2], [0, 1], [1]]);
    task(worker("cai"), "passed", [[0], [0, 1]]);
    task(worker("dee"), "failed", [[0], [0], [0]]);
    task(worker("smoke-1"), "passed", [[0], [0], [0]]);
    return { h, w, b, items };
  }

  it("counts votes from passed tasks of people only: majority, ties, agreement", async () => {
    const { h, b, items } = await voted();
    const r = itemResults(h.db, b.id);
    expect(r.map((x) => x.itemId)).toEqual(items);
    expect(r[0]).toMatchObject({ votes: [{ worker: 1, value: [2] }, { worker: 2, value: [2] }, { worker: 3, value: [0] }], majority: [2] });
    expect(r[0]?.agreement).toBeCloseTo(2 / 3);
    // Word positions are a set: [1, 0] and [0, 1] are the same answer.
    expect(r[1]).toMatchObject({ majority: [1, 0], agreement: 1 });
    expect(r[2]).toMatchObject({ majority: null, agreement: 0.5 });
  });

  it("writes JSONL and CSV the requester can download; CSV never starts a cell with a formula", async () => {
    const { h, w, b } = await voted();
    const jsonl = await h.app.inject({ method: "GET", url: `/api/requester/batches/${b.id}/export?format=jsonl`, headers: w.headers });
    expect(jsonl.headers["content-disposition"]).toContain(`sesen-batch-${b.id}.jsonl`);
    const rows = jsonl.body.trim().split("\n").map((l) => JSON.parse(l) as { content: { tokens: string[] }; votes: unknown[] });
    expect(rows).toHaveLength(3);
    expect(rows[0]?.content.tokens[0]).toBe("=SUM(A1)");
    const csv = await h.app.inject({ method: "GET", url: `/api/requester/batches/${b.id}/export?format=csv`, headers: w.headers });
    expect(csv.headers["content-type"]).toContain("text/csv");
    const lines = csv.body.trim().split("\r\n");
    expect(lines[0]).toBe("item_id,content,votes,n_votes,majority,agreement");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toMatch(/,3,\[2\],0\.667$/);
    expect(exportCsv([{ itemId: 1, content: "=1+1", votes: [], majority: null, agreement: null }])).toContain(`"'=1+1"`);
    expect(exportJsonl([])).toBe("");
    const board = (await h.app.inject({ method: "GET", url: "/api/requester", headers: w.headers })).json() as { batches: { passRate: number; agreement: number }[] };
    expect(board.batches[0]?.passRate).toBeCloseTo(4 / 5);
    expect(board.batches[0]?.agreement).toBeCloseTo((2 / 3 + 1 + 0.5) / 3);
  });
});

describe("Fiber funding invoice", () => {
  it("credits the workspace once when the platform node reports the invoice paid", async () => {
    const h = await harness();
    const w = await workspace(h);
    const inv = await h.app.inject({ method: "POST", url: "/api/requester/invoices", headers: w.headers, payload: { ckb: 50 } });
    expect(inv.statusCode).toBe(201);
    const { paymentHash, invoice, status } = inv.json() as { paymentHash: string; invoice: string; status: string };
    expect(status).toBe("open");
    expect(invoice).not.toBe("");
    const list = () => h.app.inject({ method: "GET", url: "/api/requester/invoices", headers: w.headers }).then((r) => r.json() as { balance: number; invoices: { status: string }[] });
    expect((await list()).balance).toBe(0);
    h.fiber.setIssued(paymentHash, "Paid");
    expect(await list()).toMatchObject({ balance: ckbToShannons(50), invoices: [{ status: "paid" }] });
    expect((await list()).balance).toBe(ckbToShannons(50));
    expect(unbalancedTransactions(h.db)).toEqual([]);

    const second = (await h.app.inject({ method: "POST", url: "/api/requester/invoices", headers: w.headers, payload: { ckb: 20 } })).json() as { paymentHash: string };
    h.fiber.setIssued(second.paymentHash, "Expired");
    expect(await list()).toMatchObject({ balance: ckbToShannons(50), invoices: [{ status: "closed" }, { status: "paid" }] });
    for (const ckb of [TEST_CONFIG.peminta.invois_min_ckb - 1, TEST_CONFIG.peminta.invois_maks_ckb + 1]) {
      expect((await h.app.inject({ method: "POST", url: "/api/requester/invoices", headers: w.headers, payload: { ckb } })).json()).toMatchObject({ error: "bad_amount" });
    }
  });
});
