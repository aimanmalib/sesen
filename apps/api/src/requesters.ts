import { randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ckbToShannons, feeFor } from "./amount.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import { account, balance, transfer } from "./ledger.js";
import { templateItems, type ItemContent, type Template } from "./templates.js";
import { hashToken } from "./workers.js";

/**
 * Requester workspaces (PRD 3.2): a secret link instead of a password or e-mail. The token is shown once, in the link;
 * only its hash is stored. Money in a workspace is held by the platform node while batches run (K-9).
 */
export type RequesterErrorCode =
  | "bad_name"
  | "bad_pay"
  | "bad_redundancy"
  | "unknown_template"
  | "no_items"
  | "rate_limited"
  | "not_found"
  | "wrong_state"
  | "insufficient_funds"
  | "bad_amount"
  | "bad_invoice";

export class RequesterError extends Error {
  override name = "RequesterError";
  constructor(
    readonly code: RequesterErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const REQUESTER_STATUS: Record<RequesterErrorCode, number> = {
  bad_name: 422,
  bad_pay: 422,
  bad_redundancy: 422,
  unknown_template: 404,
  no_items: 422,
  rate_limited: 429,
  not_found: 404,
  wrong_state: 409,
  insufficient_funds: 409,
  bad_amount: 422,
  bad_invoice: 422,
};

export const NAME_MAX = 60;
const cleanName = (s: unknown): string => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

export interface RequesterRow {
  id: number;
  name: string;
}

export function createRequester(db: Db, name: unknown, at: number): { id: number; token: string; name: string } {
  const n = cleanName(name);
  if (n === "" || n.length > NAME_MAX) throw new RequesterError("bad_name", `name must be 1 to ${NAME_MAX} characters`);
  const token = "rq_" + randomBytes(32).toString("base64url");
  const id = Number(db.prepare("insert into requesters (name, token_hash, created_at) values (?, ?, ?)").run(n, hashToken(token), at).lastInsertRowid);
  logEvent(db, "requester.created", `requester:${id}`, at);
  return { id, token, name: n };
}

export function requesterByToken(db: Db, token: string): RequesterRow | null {
  return (db.prepare("select id, name from requesters where token_hash = ?").get(hashToken(token)) as RequesterRow | undefined) ?? null;
}

/** Route guard: the workspace named by the bearer token, or null after answering 401. */
export function requesterAuth(db: Db): (req: FastifyRequest, reply: FastifyReply) => RequesterRow | null {
  return (req, reply) => {
    const m = /^Bearer (rq_\S+)$/.exec(req.headers.authorization ?? "");
    const r = m?.[1] ? requesterByToken(db, m[1]) : null;
    if (!r) void reply.code(401).send({ error: "unauthorized" });
    return r;
  };
}

const HOUR_MS = 3_600_000;
export const DEMO_KIND = "fund.demo";

/**
 * Testnet demo credit (PRD 3.2 b), labelled DEMO everywhere it shows. At most `kredit_demo_had_sejam` grants per
 * rolling hour across all workspaces, and one per workspace per hour: the credit is ledger money, but the platform
 * node pays workers from its own channels, so the rate limit protects that liquidity.
 */
export function grantDemoCredit(db: Db, config: SesenConfig, requesterId: number, at: number): number {
  return db.transaction(() => {
    const since = at - HOUR_MS;
    const recent = db.prepare("select ref from ledger_tx where kind = ? and created_at > ?").all(DEMO_KIND, since) as { ref: string }[];
    const ref = `requester:${requesterId}`;
    if (recent.length >= config.kredit_demo_had_sejam || recent.some((r) => r.ref === ref)) {
      throw new RequesterError("rate_limited", "demo credit is limited; try again within the hour");
    }
    transfer(db, DEMO_KIND, ref, account.funding("demo"), account.requester(requesterId), ckbToShannons(config.kredit_demo_ckb), at);
    logEvent(db, "requester.demo_credit", ref, at, { ckb: config.kredit_demo_ckb });
    return balance(db, account.requester(requesterId));
  })();
}

export interface CostPreview {
  items: number;
  redundancy: number;
  /** Tasks needed: each task carries (size - 1) of the requester's items and one hidden gold item. */
  tasks: number;
  pay: number;
  fee: number;
  total: number;
}

/** Cost of a batch in shannons: every judgment the requester asked for, at pay + platform fee per task (config). */
export function costPreview(config: SesenConfig, items: number, payShannons: number, redundancy: number): CostPreview {
  const perTask = Math.max(1, config.pertimbangan_setiap_tugasan - 1);
  const tasks = Math.ceil((items * redundancy) / perTask);
  const fee = feeFor(payShannons, config.yuran_platform_peratus);
  return { items, redundancy, tasks, pay: payShannons, fee, total: tasks * (payShannons + fee) };
}

export interface BatchInput {
  name: unknown;
  payCkb: unknown;
  redundancy: unknown;
}

/** Checks pay and redundancy against the config limits; returns them in shannons and as a whole number. */
export function batchTerms(config: SesenConfig, input: Omit<BatchInput, "name">): { pay: number; redundancy: number } {
  const p = config.peminta;
  const payCkb = Number(input.payCkb);
  if (!Number.isFinite(payCkb) || payCkb < p.bayaran_min_ckb || payCkb > p.bayaran_maks_ckb) {
    throw new RequesterError("bad_pay", `pay must be between ${p.bayaran_min_ckb} and ${p.bayaran_maks_ckb} CKB`);
  }
  const redundancy = Number(input.redundancy);
  if (!Number.isInteger(redundancy) || redundancy < 1 || redundancy > p.lebihan_maks) {
    throw new RequesterError("bad_redundancy", `redundancy must be a whole number from 1 to ${p.lebihan_maks}`);
  }
  return { pay: ckbToShannons(payCkb), redundancy };
}

/** Creates a draft batch: the requester's items plus the template's hidden gold items, which check every task (K-8). */
export function createBatch(db: Db, config: SesenConfig, requesterId: number, t: Template, input: BatchInput, items: readonly ItemContent[], at: number): number {
  const name = cleanName(input.name);
  if (name === "" || name.length > NAME_MAX) throw new RequesterError("bad_name", `batch name must be 1 to ${NAME_MAX} characters`);
  const { pay, redundancy } = batchTerms(config, input);
  if (items.length === 0) throw new RequesterError("no_items", "a batch needs at least one item");
  return db.transaction(() => {
    const batchId = Number(
      db
        .prepare("insert into batches (requester_id, template, kind, name, pay, redundancy, status, created_at) values (?, ?, ?, ?, ?, ?, 'draft', ?)")
        .run(requesterId, t.id, t.jenis, name, pay, redundancy, at).lastInsertRowid,
    );
    const ins = db.prepare("insert into items (batch_id, content, gold_answer) values (?, ?, ?)");
    for (const c of items) ins.run(batchId, JSON.stringify(c), null);
    for (const g of templateItems(t).filter((r) => r.goldAnswer !== null)) ins.run(batchId, JSON.stringify(g.content), g.goldAnswer);
    logEvent(db, "batch.created", `batch:${batchId}`, at, { requester: requesterId, template: t.id, items: items.length });
    return batchId;
  })();
}

export type BatchAction = "launch" | "pause" | "end";
const FROM: Record<BatchAction, readonly string[]> = { launch: ["draft", "paused"], pause: ["running"], end: ["draft", "running", "paused"] };
const TO: Record<BatchAction, string> = { launch: "running", pause: "paused", end: "ended" };

/**
 * Launch, pause or end one of the requester's batches. Launch needs money for at least one task; pause and end stop
 * new tasks only, so work already locked still finishes and is paid or refunded as usual.
 */
export function setBatchStatus(db: Db, config: SesenConfig, requesterId: number, batchId: number, action: BatchAction, at: number): string {
  return db.transaction(() => {
    const b = db.prepare("select status, pay from batches where id = ? and requester_id = ?").get(batchId, requesterId) as { status: string; pay: number } | undefined;
    if (!b) throw new RequesterError("not_found", "no such batch in this workspace");
    if (!FROM[action].includes(b.status)) throw new RequesterError("wrong_state", `cannot ${action} a batch that is ${b.status}`);
    if (action === "launch" && balance(db, account.requester(requesterId)) < b.pay + feeFor(b.pay, config.yuran_platform_peratus)) {
      throw new RequesterError("insufficient_funds", "add money to the workspace before launching");
    }
    db.prepare("update batches set status = ? where id = ?").run(TO[action], batchId);
    logEvent(db, `batch.${action}`, `batch:${batchId}`, at);
    return TO[action];
  })();
}
