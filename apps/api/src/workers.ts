import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";

/**
 * Worker identity (K-17): a pseudonym and the public key of the worker's in-browser Fiber node. No real name, phone
 * or ID number is asked for or stored. The session token is returned once; only its sha256 is kept.
 */
export class WorkerError extends Error {
  override name = "WorkerError";
  constructor(
    readonly code: "invalid_pseudonym" | "invalid_pubkey" | "invite_required" | "invite_invalid" | "pubkey_taken" | "consent_required",
    message: string,
  ) {
    super(message);
  }
}

export const PSEUDONYM_MAX = 40;
const PUBKEY_RE = /^0[23][0-9a-f]{64}$/;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface RegisterInput {
  pseudonym: string;
  nodePubkey: string;
  inviteCode?: string | undefined;
  /** The pilot consent screen was accepted (PRD 8.1). Required when the invite code is a pilot code. */
  consent?: boolean | undefined;
}

export function registerWorker(
  db: Db,
  config: Pick<SesenConfig, "gerbang_jemputan">,
  input: RegisterInput,
  at: number,
): { workerId: number; token: string } {
  const pseudonym = input.pseudonym.trim();
  if (pseudonym.length < 1 || pseudonym.length > PSEUDONYM_MAX) {
    throw new WorkerError("invalid_pseudonym", `pseudonym must be 1 to ${PSEUDONYM_MAX} characters`);
  }
  const pubkey = input.nodePubkey.trim().toLowerCase().replace(/^0x/, "");
  if (!PUBKEY_RE.test(pubkey)) throw new WorkerError("invalid_pubkey", "node public key must be 33 bytes of hex");
  const code = input.inviteCode?.trim() || null;

  return db.transaction(() => {
    // A pilot code asks for consent first; this throws before the code loses a use.
    const pilot = code !== null && (db.prepare("select pilot from invite_codes where code = ?").get(code) as { pilot: number } | undefined)?.pilot === 1;
    if (pilot && input.consent !== true) throw new WorkerError("consent_required", "this pilot invite needs the consent screen accepted");
    if (config.gerbang_jemputan) {
      if (!code) throw new WorkerError("invite_required", "an invite code is required");
      const used = db.prepare("update invite_codes set uses_left = uses_left - 1 where code = ? and uses_left > 0").run(code);
      if (used.changes !== 1) throw new WorkerError("invite_invalid", "invite code is not valid or has no uses left");
    }
    if (db.prepare("select 1 from workers where node_pubkey = ?").get(pubkey)) {
      throw new WorkerError("pubkey_taken", "this node is already registered");
    }
    const token = randomBytes(32).toString("base64url");
    const id = Number(
      db
        .prepare("insert into workers (pseudonym, node_pubkey, invite_code, token_hash, created_at, consent_at) values (?, ?, ?, ?, ?, ?)")
        .run(pseudonym, pubkey, code, hashToken(token), at, pilot ? at : null).lastInsertRowid,
    );
    logEvent(db, "worker.registered", `worker:${id}`, at, pilot ? { pilot: true } : {});
    return { workerId: id, token };
  })();
}

export interface WorkerRow {
  id: number;
  pseudonym: string;
  node_pubkey: string;
  ckb_address: string | null;
  quiz_passed_at: number | null;
  status: string;
}

/** Finds an active worker by session token; null when unknown or blocked. */
export function workerByToken(db: Db, token: string): WorkerRow | null {
  const row = db
    .prepare("select id, pseudonym, node_pubkey, ckb_address, quiz_passed_at, status from workers where token_hash = ?")
    .get(hashToken(token)) as WorkerRow | undefined;
  return row && row.status === "active" ? row : null;
}

/** Route guard: the worker named by the request's bearer token, or null after answering 401. */
export function workerAuth(db: Db): (req: FastifyRequest, reply: FastifyReply) => WorkerRow | null {
  return (req, reply) => {
    const m = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "");
    const w = m?.[1] ? workerByToken(db, m[1]) : null;
    if (!w) void reply.code(401).send({ error: "unauthorized" });
    return w;
  };
}
