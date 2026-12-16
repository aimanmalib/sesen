import { ckbToShannons } from "./amount.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import { checkSeedLimits, joinedWithInvite, OnboardingError, refreshSeed } from "./onboarding.js";
import { FundingRefusedError, type CkbSeeder, type RpcScript } from "./seeder.js";
import { isPaused } from "./settings.js";
import type { WorkerRow } from "./workers.js";

/**
 * Direct channel funding (PRD 3.4 S2): the worker's node opens its channel with external funding, so the node builds
 * the funding transaction from the seed wallet's cells, the API checks and signs the seed wallet's inputs, and the node
 * broadcasts it. Seed and channel open become one transaction (ADR 0015).
 *
 * The node picks the seed wallet's cells from the chain's indexer, which does not see transactions still in the
 * mempool. So only one worker holds the turn at a time, and only while no seed-wallet transaction is unconfirmed;
 * everyone else gets the separate seed (PRD 5.2), which is the fallback for every failure here too.
 */
export type DirectOffer = { mode: "direct"; fundingLock: RpcScript; fundingCkb: number } | { mode: "seed"; reason: string };

export interface DirectFundingDeps {
  db: Db;
  config: SesenConfig;
  seeder?: CkbSeeder | undefined;
  now?: () => number;
}

export class DirectFunding {
  private readonly now: () => number;
  private turn: { workerId: number; until: number } | null = null;

  constructor(private readonly deps: DirectFundingDeps) {
    this.now = deps.now ?? Date.now;
  }

  private get usable(): boolean {
    const s = this.deps.seeder;
    return this.deps.config.dana_luar.aktif && !!s?.fundingLock && !!s.signFunding;
  }

  /** Seed-wallet transactions not yet confirmed, refreshed from the chain. */
  private async unconfirmed(at: number): Promise<number> {
    const rows = this.deps.db.prepare("select id from seeds where status = 'sent'").all() as { id: number }[];
    let n = 0;
    for (const r of rows) if ((await refreshSeed(this.deps.db, this.deps.config, this.deps.seeder, r.id, at)) === "sent") n += 1;
    return n;
  }

  /** Offers the turn to fund this worker's channel directly, or says to use the separate seed. */
  async offer(worker: WorkerRow, ip: string): Promise<DirectOffer> {
    const { db, config } = this.deps;
    if (!this.usable) return { mode: "seed", reason: "off" };
    const live = db.prepare("select 1 from seeds where worker_id = ? and status <> 'failed'").get(worker.id);
    if (live) return { mode: "seed", reason: "seeded" };
    if (isPaused(db, config)) throw new OnboardingError("paused", "onboarding is paused");
    const at = this.now();
    checkSeedLimits(db, config, ip, at, joinedWithInvite(db, worker.id));
    if (this.turn && this.turn.until > at && this.turn.workerId !== worker.id) return { mode: "seed", reason: "busy" };
    if ((await this.unconfirmed(at)) > 0) return { mode: "seed", reason: "busy" };
    this.turn = { workerId: worker.id, until: at + config.dana_luar.sabar_s * 1000 };
    const fundingLock = await (this.deps.seeder as Required<CkbSeeder>).fundingLock();
    return { mode: "direct", fundingLock, fundingCkb: config.dana_pekerja_ckb };
  }

  /** Signs the seed wallet's share of the funding transaction for the worker holding the turn, and records it. */
  async sign(worker: WorkerRow, ip: string, channelId: string, tx: unknown): Promise<{ txHash: string; signedTx: unknown }> {
    const { db, config } = this.deps;
    const at = this.now();
    if (!this.usable || !this.turn || this.turn.workerId !== worker.id || this.turn.until <= at) {
      throw new OnboardingError("funding_turn", "ask for the funding turn first");
    }
    if (isPaused(db, config)) throw new OnboardingError("paused", "onboarding is paused");
    const maxSpend = BigInt(ckbToShannons(config.dana_pekerja_ckb)) + BigInt(ckbToShannons(config.dana_luar.yuran_maks_ckb));
    // The row holds the cap until the signature gives the real amount, so the limits count it from the start.
    const seedId = db.transaction(() => {
      if (db.prepare("select 1 from seeds where worker_id = ? and status <> 'failed'").get(worker.id)) {
        throw new OnboardingError("funding_turn", "this worker already has a seed");
      }
      checkSeedLimits(db, config, ip, at, joinedWithInvite(db, worker.id));
      return Number(
        db.prepare("insert into seeds (worker_id, amount, status, ip, created_at, kind) values (?, ?, 'pending', ?, ?, 'channel')").run(worker.id, Number(maxSpend), ip, at)
          .lastInsertRowid,
      );
    })();
    try {
      const signed = await (this.deps.seeder as Required<CkbSeeder>).signFunding(tx, maxSpend);
      db.prepare("update seeds set status = 'sent', tx_hash = ?, amount = ? where id = ?").run(signed.txHash, Number(signed.spend), seedId);
      logEvent(db, "seed.channel_signed", `worker:${worker.id}`, this.now(), { tx: signed.txHash, channel: channelId, amount: Number(signed.spend) });
      return { txHash: signed.txHash, signedTx: signed.signedTx };
    } catch (e) {
      db.prepare("update seeds set status = 'failed' where id = ?").run(seedId);
      logEvent(db, "seed.channel_refused", `worker:${worker.id}`, this.now(), { error: (e as Error).message.slice(0, 200) });
      if (e instanceof FundingRefusedError) throw new OnboardingError("funding_refused", e.message);
      throw new OnboardingError("seed_failed", "the funding could not be signed; try again");
    } finally {
      this.turn = null;
    }
  }

  /**
   * The worker's node could not broadcast the signed transaction (or gave up before): a signed row the chain does not
   * know is marked failed at once, so the separate seed can follow. A transaction the chain knows is left alone.
   */
  async abandon(worker: WorkerRow): Promise<{ status: string }> {
    const { db, seeder } = this.deps;
    if (this.turn?.workerId === worker.id) this.turn = null;
    const row = db.prepare("select id, tx_hash from seeds where worker_id = ? and kind = 'channel' and status = 'sent' order by id desc limit 1").get(worker.id) as
      | { id: number; tx_hash: string }
      | undefined;
    if (!row) return { status: "none" };
    if (seeder && (await seeder.txStatus(row.tx_hash)) !== "unknown") return { status: "on_chain" };
    db.prepare("update seeds set status = 'failed' where id = ? and status = 'sent'").run(row.id);
    logEvent(db, "seed.channel_abandoned", `worker:${worker.id}`, this.now(), { tx: row.tx_hash });
    return { status: "failed" };
  }
}
