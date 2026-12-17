import { loadTemplates, practiceItems, practiceTemplate } from "../../src/templates.js";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { ckbToShannons } from "../../src/amount.js";
import { parseConfig, type SesenConfig } from "../../src/config.js";
import { openDb, type Db } from "../../src/db.js";
import { account, transfer } from "../../src/ledger.js";
import type { Quiz } from "../../src/quiz.js";
import { hashToken } from "../../src/workers.js";
import { MockFiber } from "./mock-fiber.js";

/**
 * A frozen config for tests. It does not read config/sesen.json, so owner edits to amounts or limits there never
 * turn these tests red; tests assert behaviour relative to these values.
 */
export const TEST_CONFIG: SesenConfig = parseConfig({
  mod: "L1",
  aset: "CKB",
  rangkaian: "testnet",
  benih_ckb: 200,
  dana_pekerja_ckb: 110,
  rizab_saluran_ckb: 100,
  auto_terima: { open_channel_auto_accept_min_ckb_funding_amount: 1, auto_accept_channel_ckb_funding_amount: 600 },
  bayaran_tugasan_ckb: 2,
  yuran_platform_peratus: 10,
  lebihan_lalai: 3,
  pertimbangan_setiap_tugasan: 5,
  had_masa_tugasan_s: 300,
  amaran_masa_tugasan_s: 60,
  masa_minimum_tugasan_s: 15,
  kuiz: { soalan: 4, ambang_lulus: 3 },
  benih_had_sehari: 40,
  benih_had_setiap_ip_sehari: 2,
  kredit_demo_ckb: 500,
  kredit_demo_had_sejam: 5,
  kelompok_butir_maks: 500,
  harga_kerja: { sen_setiap_tugasan: 30, contoh_butir: 2000, contoh_pertimbangan: 3 },
  peminta: { bayaran_min_ckb: 1, bayaran_maks_ckb: 20, lebihan_maks: 5, teks_maks_aksara: 500, invois_min_ckb: 10, invois_maks_ckb: 5000, invois_tamat_s: 3600, keluar_min_ckb: 1, keluar_sabar_s: 120, contoh_butir: 8, contoh_lebihan: 1, templat_lalai: "T2" },
  pengeluaran_kadar_yuran: 1000,
  nod: { pubkey: "02" + "11".repeat(32), alamat_wss: "/dns4/node.example/tcp/443/wss/p2p/QmTest", alamat_ckb: "ckt1qtest" },
  onboarding: { semak_ms: 1000, sabar_s: 600, langkah_s: { node: 9, seed: 10, channel: 63, ready: 1 }, macet_s: 300, nod_sabar_s: 90, cuba_semula_maks: 3, cuba_semula_s: 5 },
  dana_luar: { aktif: true, yuran_maks_ckb: 0.1, sabar_s: 120 },
  tugasan: { semak_ms: 200, sabar_s: 60, sapu_kunci_s: 300 },
  pantau: { dompet_benih_min_ckb: 1000, perbendaharaan_min_ckb: 10000, benih_amaran_peratus: 80, asap_had_s: 600, asap_cuba: 2, nod_status_cache_s: 15 },
  dinding: { semak_ms: 1000, bayaran_maks: 100, saluran_maks: 40, papar_baris: 10 },
  dompet: { bayaran_maks: 50 },
  pilot: { soalan_skala: ["easy", "trust"], soalan_terbuka: ["confusing"], skala_maks: 5, teks_maks_aksara: 200, borang_selepas_bayaran: 1 },
  ckb_rpc_url: "https://rpc.example/",
  penjelajah_tx_url: "https://explorer.example/tx/{tx}",
  penjelajah_alamat_url: "https://explorer.example/address/{alamat}",
  gerbang_jemputan: false,
  pelancaran_awam: false,
  jeda: false,
});

/** A frozen four-question quiz, so edits to config/kuiz-kelayakan.json never turn these tests red. */
export const TEST_QUIZ: Quiz = {
  soalan: ["a", "b", "c", "d"].map((id, i) => ({
    id,
    ms: `soalan ${id}`,
    en: `question ${id}`,
    pilihan: [
      { ms: "satu", en: "one" },
      { ms: "dua", en: "two" },
    ],
    jawapan: i % 2,
  })),
};

export const PAY = ckbToShannons(2);
export const FEE = ckbToShannons(0.2);
export const GOLD = { tokens: ["meeting", "deadline"] };

export class Clock {
  constructor(public t = Date.UTC(2026, 11, 8, 3, 0, 0)) {}
  now = (): number => this.t;
  advance(seconds: number): void {
    this.t += seconds * 1000;
  }
}

/** One requester with `fundCkb` of demo credit and one running batch: `ordinary` plain items plus `gold` gold items. */
export function seedBatch(db: Db, opts: { fundCkb?: number; ordinary?: number; gold?: number; redundancy?: number; kind?: string } = {}): {
  requesterId: number;
  batchId: number;
} {
  const { fundCkb = 100, ordinary = 12, gold = 2, redundancy = 3, kind = "T2" } = opts;
  const at = 1;
  const requesterId = Number(
    db.prepare("insert into requesters (name, token_hash, created_at) values ('Test team', ?, ?)").run(hashToken("req-" + Math.random()), at).lastInsertRowid,
  );
  if (fundCkb > 0) transfer(db, "fund.demo", `requester:${requesterId}`, account.funding("demo"), account.requester(requesterId), ckbToShannons(fundCkb), at);
  const batchId = Number(
    db
      .prepare("insert into batches (requester_id, template, kind, pay, redundancy, status, created_at) values (?, ?, ?, ?, ?, 'running', ?)")
      .run(requesterId, kind, kind, PAY, redundancy, at).lastInsertRowid,
  );
  const ins = db.prepare("insert into items (batch_id, content, gold_answer) values (?, ?, ?)");
  for (let i = 0; i < ordinary; i++) ins.run(batchId, JSON.stringify({ text: `sentence ${i}` }), null);
  for (let i = 0; i < gold; i++) ins.run(batchId, JSON.stringify({ text: `gold sentence ${i}` }), JSON.stringify(GOLD));
  return { requesterId, batchId };
}

export interface Harness {
  app: FastifyInstance;
  db: Db;
  fiber: MockFiber;
  clock: Clock;
  config: SesenConfig;
}

export async function harness(over: Partial<SesenConfig> = {}, seed: Parameters<typeof seedBatch>[1] = {}): Promise<Harness & ReturnType<typeof seedBatch>> {
  const db = openDb(":memory:");
  const fiber = new MockFiber();
  const clock = new Clock();
  const config = { ...TEST_CONFIG, ...over };
  const app = await buildApp({ config, db, fiber, quiz: TEST_QUIZ, now: clock.now, webDist: "/nonexistent" });
  return { app, db, fiber, clock, config, ...seedBatch(db, seed) };
}

let keyCounter = 0;
/**
 * Registers a worker with a fresh node key and returns its pubkey and bearer header. The worker passes the
 * eligibility quiz unless `quiz` is false (paid tasks need it).
 */
export async function newWorker(
  app: FastifyInstance,
  inviteCode?: string,
  quiz = true,
  extra: { consent?: boolean; pseudonym?: string } = {},
): Promise<{ pubkey: string; auth: { authorization: string }; workerId: number }> {
  keyCounter += 1;
  const pubkey = "03" + keyCounter.toString(16).padStart(64, "0");
  const res = await app.inject({ method: "POST", url: "/api/workers", payload: { pseudonym: `tester${keyCounter}`, nodePubkey: pubkey, ...(inviteCode ? { inviteCode } : {}), ...extra } });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.statusCode} ${res.body}`);
  const body = res.json() as { token: string; workerId: number };
  if (quiz) {
    const answers = Object.fromEntries(TEST_QUIZ.soalan.map((q) => [q.id, q.jawapan]));
    const q = await app.inject({ method: "POST", url: "/api/workers/me/quiz", headers: { authorization: `Bearer ${body.token}` }, payload: { answers } });
    if (q.statusCode !== 200) throw new Error(`quiz failed: ${q.statusCode} ${q.body}`);
    // Task tests start from a worker who has also passed the T2 practice quiz (practice.test.ts covers the gate).
    const p = await app.inject({ method: "POST", url: "/api/practice/T2", headers: { authorization: `Bearer ${body.token}` }, payload: { answers: practiceAnswers("T2") } });
    if (!(p.json() as { passed?: boolean }).passed) throw new Error(`practice failed: ${p.statusCode} ${p.body}`);
  }
  return { pubkey, auth: { authorization: `Bearer ${body.token}` }, workerId: body.workerId };
}

/** Right answers to the shipped practice quiz of a kind, worked out from the template (never written in tests). */
export function practiceAnswers(kind: string): unknown[] {
  const t = practiceTemplate(loadTemplates(), kind);
  if (!t) throw new Error(`no ${kind} template`);
  return practiceItems(t).map((r) => JSON.parse(r.goldAnswer as string) as unknown);
}

export interface TaskJson {
  id: number;
  status: string;
  paymentHash: string;
  amount: number;
  reason: string | null;
  items: { id: number; content: { text: string } }[];
  preimage?: string;
  paidAt: number | null;
  refundedAt: number | null;
}

/** Requests a task and has the mock browser node issue + the platform pay its hold invoice. */
export async function lockedTask(h: Harness, w: { pubkey: string; auth: { authorization: string } }): Promise<TaskJson> {
  const t = (await h.app.inject({ method: "POST", url: "/api/tasks", headers: w.auth })).json() as TaskJson;
  const invoice = h.fiber.newInvoice({ amount: t.amount, paymentHash: t.paymentHash, payeePubkey: w.pubkey });
  const res = await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/invoice`, headers: w.auth, payload: { invoice } });
  if (res.statusCode !== 200) throw new Error(`lock failed: ${res.statusCode} ${res.body}`);
  return res.json() as TaskJson;
}

/** Answers for a task: every item answered, gold answered `goldRight`ly. */
export function answersFor(t: TaskJson, goldRight = true): { itemId: number; value: unknown; ms: number }[] {
  return t.items.map((it) => ({
    itemId: it.id,
    value: it.content.text.startsWith("gold") ? (goldRight ? { tokens: ["deadline", "meeting"] } : { tokens: ["meeting"] }) : { tokens: [] },
    ms: 4000,
  }));
}
