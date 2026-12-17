import { describe, expect, it } from "vitest";
import { harness, newWorker, type Harness, type TaskJson } from "./support/fixture.js";

// The requester loop end to end on the API (JR2b): sample sentences from the template, launch, two tasks through the
// batch link, then the on-screen results and the export. Sentences come from the shipped template via the API; the
// test writes no owner data and no amounts.
interface Ws {
  headers: { authorization: string };
  sampleRedundancy: number;
  samples: string[];
  template: string;
}
type Worker = Awaited<ReturnType<typeof newWorker>>;
interface Results {
  items: { itemId: number; content: { tokens: string[] }; votes: { worker: number; value: unknown; scripted: boolean }[]; majority: unknown; agreement: number | null }[];
}

const post = (h: Harness, url: string, headers: Record<string, string>, payload?: unknown) =>
  h.app.inject({ method: "POST", url, headers, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

async function sampleBatch(h: Harness): Promise<Ws & { batchId: number }> {
  const { token } = (await h.app.inject({ method: "POST", url: "/api/requesters", payload: { name: "Lab" } })).json() as { token: string };
  const headers = { authorization: `Bearer ${token}` };
  const me = (await h.app.inject({ method: "GET", url: "/api/requester", headers })).json() as {
    templates: { id: string; kind: string; samples: string[] }[];
    limits: { sampleRedundancy: number };
    defaultKind: string;
  };
  expect(me.defaultKind).toBe(h.config.peminta.templat_lalai);
  const t2 = me.templates.find((t) => t.kind === "T2") as { id: string; samples: string[] };
  await post(h, "/api/requester/demo-credit", headers);
  const made = await post(h, "/api/requester/batches", headers, { name: "Sample", template: t2.id, format: "lines", text: t2.samples.join("\n"), payCkb: 2, redundancy: me.limits.sampleRedundancy });
  expect(made.statusCode).toBe(201);
  const batchId = (made.json() as { id: number }).id;
  expect((await post(h, `/api/requester/batches/${batchId}/status`, headers, { action: "launch" })).statusCode).toBe(200);
  return { headers, sampleRedundancy: me.limits.sampleRedundancy, samples: t2.samples, template: t2.id, batchId };
}

/** One task from the batch link: lock, answer after the minimum time (gold right, read from the database), settle. */
async function linkTask(h: Harness, w: Worker, batch: number): Promise<TaskJson> {
  const t = (await post(h, "/api/tasks", w.auth, { kind: "T2", batch })).json() as TaskJson;
  const invoice = h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
  expect((await post(h, `/api/tasks/${t.id}/invoice`, w.auth, { invoice })).statusCode).toBe(200);
  h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
  const gold = (id: number) => (h.db.prepare("select gold_answer from items where id = ?").get(id) as { gold_answer: string | null }).gold_answer;
  const answers = t.items.map((it) => ({ itemId: it.id, value: JSON.parse(gold(it.id) ?? "[0]") as unknown, ms: 4000 }));
  const done = (await post(h, `/api/tasks/${t.id}/submit`, w.auth, { answers })).json() as TaskJson;
  expect(done.status).toBe("passed");
  h.fiber.settle(t.paymentHash, done.preimage as string);
  await post(h, `/api/tasks/${t.id}/confirm`, w.auth);
  return t;
}

const results = async (h: Harness, ws: Ws, id: number) => (await h.app.inject({ method: "GET", url: `/api/requester/batches/${id}/results`, headers: ws.headers })).json() as Results;
const exported = async (h: Harness, ws: Ws, id: number) =>
  (await h.app.inject({ method: "GET", url: `/api/requester/batches/${id}/export?format=jsonl`, headers: ws.headers })).body
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as { votes: unknown[]; majority: unknown });

describe("sample sentences, batch link, results table (JR2b)", () => {
  it("offers the template's own sentences with one worker per item; two tasks from the link fill 8 of 8, on screen and in the file", async () => {
    const h = await harness();
    const ws = await sampleBatch(h);
    expect(ws.samples).toHaveLength(h.config.peminta.contoh_butir);
    expect(ws.sampleRedundancy).toBe(h.config.peminta.contoh_lebihan);
    const w = await newWorker(h.app);
    // Another running batch exists (the harness seeds one); the link still serves this batch first.
    for (let i = 0; i < 2; i++) expect((await linkTask(h, w, ws.batchId)).items.length).toBeGreaterThan(1);
    const board = (await h.app.inject({ method: "GET", url: "/api/requester", headers: ws.headers })).json() as { batches: { id: number; done: number; wanted: number }[] };
    expect(board.batches.find((b) => b.id === ws.batchId)).toMatchObject({ done: ws.samples.length, wanted: ws.samples.length });

    const table = await results(h, ws, ws.batchId);
    expect(table.items.map((r) => r.content.tokens.join(" "))).toEqual(ws.samples);
    expect(table.items.every((r) => r.votes.length === 1 && r.votes[0]?.scripted === false && r.majority !== null && r.agreement === 1)).toBe(true);
    const file = await exported(h, ws, ws.batchId);
    expect(file).toHaveLength(ws.samples.length);
    expect(file.every((r) => r.votes.length === 1)).toBe(true);
  });

  it("marks the scripted live check's votes in the table and keeps them out of the file and the majority", async () => {
    const h = await harness();
    const ws = await sampleBatch(h);
    const smoke = await newWorker(h.app, undefined, true, { pseudonym: "smoke-jr2b" });
    for (let i = 0; i < 2; i++) await linkTask(h, smoke, ws.batchId);
    const table = await results(h, ws, ws.batchId);
    expect(table.items).toHaveLength(ws.samples.length);
    expect(table.items.every((r) => r.votes.length === 1 && r.votes[0]?.scripted === true && r.majority === null && r.agreement === null)).toBe(true);
    expect((await exported(h, ws, ws.batchId)).every((r) => r.votes.length === 0 && r.majority === null)).toBe(true);
  });

  it("answers 404 for another workspace's batch and 401 without the link", async () => {
    const h = await harness();
    const ws = await sampleBatch(h);
    const other = await sampleBatch(h);
    expect((await h.app.inject({ method: "GET", url: `/api/requester/batches/${ws.batchId}/results`, headers: other.headers })).statusCode).toBe(404);
    expect((await h.app.inject({ method: "GET", url: `/api/requester/batches/${ws.batchId}/results` })).statusCode).toBe(401);
  });
});
