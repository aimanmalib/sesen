import { ckbToShannons } from "./amount.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import type { FiberAdapter } from "./fiber.js";
import { gradeQuiz, type Quiz } from "./quiz.js";
import { LockNotAllowedError, type CkbSeeder, type FundingLock } from "./seeder.js";
import { isPaused } from "./settings.js";
import type { WorkerRow } from "./workers.js";

/**
 * Worker onboarding at level L1 (PRD 5.2): seed the browser node's address from the seed wallet, then confirm the
 * channel the browser opened to the platform node. Limits (per day, per IP) come from config. The quiz runs beside it.
 */
export type OnboardingErrorCode =
  | "paused"
  | "seed_limit_day"
  | "seed_limit_ip"
  | "lock_not_allowed"
  | "seed_failed"
  | "funding_turn"
  | "funding_refused"
  | "quiz_mismatch";

export class OnboardingError extends Error {
  override name = "OnboardingError";
  constructor(
    readonly code: OnboardingErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const ONBOARDING_STATUS: Record<OnboardingErrorCode, number> = {
  paused: 503,
  seed_limit_day: 429,
  seed_limit_ip: 429,
  lock_not_allowed: 422,
  seed_failed: 502,
  funding_turn: 409,
  funding_refused: 422,
  quiz_mismatch: 422,
};

const DAY_MS = 86_400_000;

/**
 * Seed limits from config (per rolling day, per client network). Both kinds of seed row count. Throws OnboardingError.
 * A worker who joined with a known invite code skips the per-network limit: judges and students often share one
 * campus or office address, and the code's own use count is the limit for them (ADR 0021). The daily limit always holds.
 */
export function checkSeedLimits(db: Db, config: SesenConfig, ip: string, at: number, invited: boolean): void {
  const reason = seedLimitReason(db, config, ip, at, invited);
  if (reason === "seed_limit_day") throw new OnboardingError(reason, "the seed limit for today is reached");
  if (reason === "seed_limit_ip") throw new OnboardingError(reason, "the seed limit for this network today is reached");
}

/** Which seed limit a new worker from `ip` would hit now, or null when there is room. */
export function seedLimitReason(db: Db, config: SesenConfig, ip: string, at: number, invited: boolean): "seed_limit_day" | "seed_limit_ip" | null {
  const since = at - DAY_MS;
  const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;
  if (count("select count(*) as n from seeds where status <> 'failed' and created_at > ?", since) >= config.benih_had_sehari) return "seed_limit_day";
  if (invited) return null;
  if (count("select count(*) as n from seeds where status <> 'failed' and ip = ? and created_at > ?", ip, since) >= config.benih_had_setiap_ip_sehari) {
    return "seed_limit_ip";
  }
  return null;
}

/** Whether this worker joined with an invite code that exists (codes are spent when the worker registers). */
export function joinedWithInvite(db: Db, workerId: number): boolean {
  return !!db.prepare("select 1 from workers w join invite_codes i on i.code = w.invite_code where w.id = ?").get(workerId);
}

/** Whether an invite code exists and still has a use left (the first screen asks before the worker types anything else). */
export function inviteUsable(db: Db, code: string): boolean {
  return !!db.prepare("select 1 from invite_codes where code = ? and uses_left > 0").get(code);
}

export interface SeedView {
  status: "pending" | "sent" | "confirmed" | "failed";
  txHash: string | null;
  amountCkb: number;
  address: string | null;
}

export interface ChannelView {
  state: string;
  channelId: string;
  fundingTxHash: string | null;
  ready: boolean;
}

interface SeedRow {
  id: number;
  tx_hash: string | null;
  amount: number;
  status: SeedView["status"];
}

export interface OnboardingDeps {
  db: Db;
  config: SesenConfig;
  quiz: Quiz;
  seeder?: CkbSeeder | undefined;
  fiber?: FiberAdapter | undefined;
  now?: () => number;
}

/**
 * Brings one 'sent' seed row up to date with the chain and returns its status. A channel funding row (S2) that the
 * chain still does not know after dana_luar.sabar_s was never broadcast by the worker's node, so it counts as failed.
 */
export async function refreshSeed(db: Db, config: SesenConfig, seeder: CkbSeeder | undefined, id: number, at: number): Promise<SeedView["status"]> {
  const row = db.prepare("select worker_id, tx_hash, kind, created_at, status from seeds where id = ?").get(id) as
    | { worker_id: number; tx_hash: string | null; kind: string; created_at: number; status: SeedView["status"] }
    | undefined;
  if (!row || row.status !== "sent" || !row.tx_hash || !seeder) return row?.status ?? "failed";
  const s = await seeder.txStatus(row.tx_hash);
  let next: SeedView["status"] = "sent";
  if (s === "committed") next = "confirmed";
  else if (s === "rejected") next = "failed";
  else if (s === "unknown" && row.kind === "channel" && at - row.created_at > config.dana_luar.sabar_s * 1000) next = "failed";
  if (next !== "sent") {
    db.prepare("update seeds set status = ? where id = ? and status = 'sent'").run(next, id);
    logEvent(db, `seed.${next}`, `worker:${row.worker_id}`, at, { tx: row.tx_hash, kind: row.kind });
  }
  return next;
}

export class Onboarding {
  private readonly now: () => number;

  constructor(private readonly deps: OnboardingDeps) {
    this.now = deps.now ?? Date.now;
  }

  get canSeed(): boolean {
    return !!this.deps.seeder;
  }

  private latestSeed(workerId: number): SeedRow | undefined {
    return this.deps.db
      .prepare("select id, tx_hash, amount, status from seeds where worker_id = ? order by id desc limit 1")
      .get(workerId) as SeedRow | undefined;
  }

  private view(row: SeedRow, address: string | null): SeedView {
    return { status: row.status, txHash: row.tx_hash, amountCkb: row.amount / 1e8, address };
  }

  /**
   * Whether a new worker from `ip` could be set up now, asked by the first screen before the name and the quiz.
   * `invite` is the code typed or carried in the link; only a usable code lifts the per-network limit.
   */
  room(ip: string, invite: string): { open: boolean; reason: "paused" | "seed_limit_day" | "seed_limit_ip" | null; invite: "none" | "usable" | "unusable" } {
    const { db, config } = this.deps;
    const code = invite.trim();
    const inviteState = code === "" ? "none" : inviteUsable(db, code) ? "usable" : "unusable";
    const reason = isPaused(db, config) ? "paused" : seedLimitReason(db, config, ip, this.now(), inviteState === "usable");
    return { open: reason === null, reason, invite: inviteState };
  }

  /** Sends the seed once per worker; asking again returns the same seed. A failed send may be retried. */
  async seed(worker: WorkerRow, lock: FundingLock, ip: string): Promise<SeedView> {
    const { db, config } = this.deps;
    const seeder = this.deps.seeder as CkbSeeder;
    const existing = this.latestSeed(worker.id);
    if (existing && existing.status !== "failed") return this.view(existing, worker.ckb_address ?? null);
    if (isPaused(db, config)) throw new OnboardingError("paused", "onboarding is paused");

    let address: string;
    try {
      address = await seeder.addressOf(lock);
    } catch (e) {
      if (e instanceof LockNotAllowedError) throw new OnboardingError("lock_not_allowed", e.message);
      throw e;
    }
    const at = this.now();
    const amount = ckbToShannons(config.benih_ckb);
    const seedId = db.transaction(() => {
      const again = this.latestSeed(worker.id);
      if (again && again.status !== "failed") return null;
      checkSeedLimits(db, config, ip, at, joinedWithInvite(db, worker.id));
      db.prepare("update workers set ckb_address = ? where id = ?").run(address, worker.id);
      return Number(
        db.prepare("insert into seeds (worker_id, amount, status, ip, created_at) values (?, ?, 'pending', ?, ?)").run(worker.id, amount, ip, at)
          .lastInsertRowid,
      );
    })();
    if (seedId === null) return this.view(this.latestSeed(worker.id) as SeedRow, address);

    try {
      const txHash = await seeder.send(lock, BigInt(amount));
      db.prepare("update seeds set status = 'sent', tx_hash = ? where id = ?").run(txHash, seedId);
      logEvent(db, "seed.sent", `worker:${worker.id}`, this.now(), { tx: txHash, amount });
    } catch (e) {
      db.prepare("update seeds set status = 'failed' where id = ?").run(seedId);
      logEvent(db, "seed.failed", `worker:${worker.id}`, this.now(), { error: (e as Error).message.slice(0, 200) });
      throw new OnboardingError("seed_failed", "the seed could not be sent; try again");
    }
    return this.view(this.latestSeed(worker.id) as SeedRow, address);
  }

  /** The worker's seed, with its on-chain status refreshed while it is still in flight. */
  async seedStatus(worker: WorkerRow): Promise<SeedView | null> {
    const row = this.latestSeed(worker.id);
    if (!row) return null;
    if (row.status === "sent") row.status = await refreshSeed(this.deps.db, this.deps.config, this.deps.seeder, row.id, this.now());
    return this.view(row, worker.ckb_address ?? null);
  }

  /** Asks the platform node about its channel with this worker and records it once ready. */
  async channel(worker: WorkerRow): Promise<ChannelView | null> {
    const fiber = this.deps.fiber as FiberAdapter;
    const c = await fiber.channelWith(worker.node_pubkey);
    if (!c) return null;
    const ready = c.state === "ChannelReady";
    if (ready) {
      const { db } = this.deps;
      const known = db.prepare("select 1 from channels where channel_id = ?").get(c.channelId);
      if (!known) {
        db.prepare("insert into channels (worker_id, channel_id, funding_tx_hash, status, created_at) values (?, ?, ?, 'ready', ?)").run(
          worker.id,
          c.channelId,
          c.fundingTxHash,
          this.now(),
        );
        logEvent(db, "channel.ready", `worker:${worker.id}`, this.now(), { channel: c.channelId, tx: c.fundingTxHash });
      }
    }
    return { state: c.state, channelId: c.channelId, fundingTxHash: c.fundingTxHash, ready };
  }

  /** Grades the eligibility quiz; a pass is recorded once and kept. */
  quiz(worker: WorkerRow, answers: Record<string, number>): { correct: number; required: number; passed: boolean } {
    const { db, config, quiz } = this.deps;
    const ids = Object.keys(answers);
    if (ids.length !== quiz.soalan.length || !quiz.soalan.every((q) => ids.includes(q.id))) {
      throw new OnboardingError("quiz_mismatch", "answer every question once");
    }
    const correct = gradeQuiz(quiz, answers);
    const required = config.kuiz.ambang_lulus;
    const passed = correct >= required;
    const at = this.now();
    if (passed) db.prepare("update workers set quiz_passed_at = coalesce(quiz_passed_at, ?) where id = ?").run(at, worker.id);
    logEvent(db, passed ? "quiz.passed" : "quiz.failed", `worker:${worker.id}`, at, { correct });
    return { correct, required, passed };
  }
}
