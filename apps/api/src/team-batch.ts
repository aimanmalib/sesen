import { randomBytes } from "node:crypto";
import { ckbToShannons } from "./amount.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import { account, balance, transfer } from "./ledger.js";
import { templateItems, type Template } from "./templates.js";
import { hashToken } from "./workers.js";

/**
 * The first batch ("Sesen-BM-1", PRD 7) is requested by the team itself and paid from the platform node's own
 * channel liquidity. Loading is idempotent per template: a second run finds the batch and changes nothing.
 * Pay and redundancy come from config; the ledger records the team's money as `funding:team`.
 */
export interface TeamBatch {
  requesterId: number;
  batchId: number;
  items: number;
  created: boolean;
}

export function loadTeamBatch(db: Db, config: SesenConfig, t: Template, at: number): TeamBatch {
  return db.transaction(() => {
    const found = db.prepare("select id, requester_id from batches where template = ? order by id limit 1").get(t.id) as
      | { id: number; requester_id: number }
      | undefined;
    if (found) {
      const n = (db.prepare("select count(*) as n from items where batch_id = ?").get(found.id) as { n: number }).n;
      return { requesterId: found.requester_id, batchId: found.id, items: n, created: false };
    }
    const existing = db.prepare("select id from requesters where name = ? order by id limit 1").get(t.peminta) as { id: number } | undefined;
    // The team's workspace token is never used to sign in (no requester screen yet); only its hash is stored.
    const requesterId =
      existing?.id ??
      Number(db.prepare("insert into requesters (name, token_hash, created_at) values (?, ?, ?)").run(t.peminta, hashToken(randomBytes(32).toString("hex")), at).lastInsertRowid);
    const batchId = Number(
      db
        .prepare("insert into batches (requester_id, template, kind, pay, redundancy, status, created_at) values (?, ?, ?, ?, ?, 'running', ?)")
        .run(requesterId, t.id, t.jenis, ckbToShannons(config.bayaran_tugasan_ckb), config.lebihan_lalai, at).lastInsertRowid,
    );
    const ins = db.prepare("insert into items (batch_id, content, gold_answer) values (?, ?, ?)");
    const rows = templateItems(t);
    for (const r of rows) ins.run(batchId, JSON.stringify(r.content), r.goldAnswer);
    logEvent(db, "batch.loaded", `batch:${batchId}`, at, { template: t.id, items: rows.length });
    return { requesterId, batchId, items: rows.length, created: true };
  })();
}

/** Adds team money to a requester's balance; returns the new balance in shannons. */
export function fundTeam(db: Db, requesterId: number, ckb: number, at: number): number {
  const amount = ckbToShannons(ckb);
  if (!(amount > 0)) throw new Error("amount must be positive");
  if (!db.prepare("select 1 from requesters where id = ?").get(requesterId)) throw new Error(`no requester ${requesterId}`);
  transfer(db, "fund.team", `requester:${requesterId}`, account.funding("team"), account.requester(requesterId), amount, at);
  return balance(db, account.requester(requesterId));
}
