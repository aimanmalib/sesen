import { canonicalAnswer } from "./check.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";

/**
 * The numbers PRD 2 asks for, read from the database (PRD 8.1: H2-H4 come from a script, not by hand). Every task is
 * counted in one cohort: "automated" = scripted smoke runs (pseudonym smoke-...), "pilot" = joined with a pilot
 * invite code, "other" = everyone else (team members, judges, visitors). Nothing is mixed across cohorts.
 */
export const COHORTS = ["pilot", "automated", "other"] as const;
export type Cohort = (typeof COHORTS)[number];

const COHORT_SQL = `case when w.pseudonym like 'smoke-%' then 'automated' when coalesce(i.pilot, 0) = 1 then 'pilot' else 'other' end`;
const HUMAN = "w.pseudonym not like 'smoke-%'";
const WORKER_JOIN = "from workers w left join invite_codes i on i.code = w.invite_code";

export interface Spread {
  n: number;
  medianMs: number | null;
  p95Ms: number | null;
  maxMs: number | null;
}

export interface CohortMetrics {
  workers: number;
  workersPaid: number;
  /** H2: from the server's pass decision to the server seeing the payment Success, per paid task. */
  release: Spread;
  /** H3: tasks that passed and how many were paid; tasks locked but not passed and how many gave the lock back. */
  reliability: { passed: number; paid: number; paidShare: number | null; notPassed: number; refunded: number; stillLocked: number };
  /** Answers given in tasks that reached a decision (passed or failed). */
  judgments: number;
  /** Items with two or more votes from passed tasks of this cohort, and the mean share of votes for the top label. */
  agreement: { items: number; mean: number | null };
}

export interface ScaleSummary {
  n: number;
  mean: number | null;
  median: number | null;
  /** counts[k] = answers with value k + 1. */
  counts: number[];
}

export interface PilotSummary {
  invites: number;
  joined: number;
  consented: number;
  surveys: number;
  scale: Record<string, ScaleSummary>;
  openAnswers: Record<string, number>;
}

export interface Metrics {
  generatedAt: number;
  cohorts: Record<Cohort, CohortMetrics>;
  pilot: PilotSummary;
}

/** Nearest-rank percentile of sorted values; null when empty. */
export function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1] as number;
}

function median(sorted: readonly number[]): number | null {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

function cohortMetrics(db: Db, cohort: Cohort): CohortMetrics {
  const inCohort = `w.id in (select w.id ${WORKER_JOIN} where ${COHORT_SQL} = ?)`;
  const one = (sql: string) => (db.prepare(sql).get(cohort) as { n: number }).n;
  const tasks = `from tasks t join workers w on w.id = t.worker_id where ${inCohort}`;
  const gaps = (db.prepare(`select t.paid_at - t.decided_at as ms ${tasks} and t.status = 'passed' and t.paid_at is not null`).all(cohort) as { ms: number }[])
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  const passed = one(`select count(*) as n ${tasks} and t.status = 'passed'`);
  const paid = one(`select count(*) as n ${tasks} and t.status = 'passed' and t.paid_at is not null`);
  const notPassedSql = `${tasks} and t.status in ('failed', 'abandoned', 'expired') and t.locked_at is not null`;
  const stillLocked = one(
    `select count(*) as n ${notPassedSql} and (select coalesce(sum(e.amount), 0) from ledger_entries e where e.account = 'lock:task:' || t.id) <> 0`,
  );
  const votes = db
    .prepare(`select a.item_id as item, a.value ${tasks.replace("from tasks t", "from answers a join tasks t on t.id = a.task_id")} and t.status = 'passed' order by a.item_id`)
    .all(cohort) as { item: number; value: string }[];
  const byItem = new Map<number, Map<string, number>>();
  for (const v of votes) {
    const m = byItem.get(v.item) ?? new Map<string, number>();
    const key = canonicalAnswer(v.value);
    m.set(key, (m.get(key) ?? 0) + 1);
    byItem.set(v.item, m);
  }
  const shares = [...byItem.values()]
    .map((m) => [...m.values()])
    .filter((c) => c.reduce((s, n) => s + n, 0) >= 2)
    .map((c) => Math.max(...c) / c.reduce((s, n) => s + n, 0));
  return {
    workers: one(`select count(*) as n ${WORKER_JOIN} where ${COHORT_SQL} = ?`),
    workersPaid: one(`select count(distinct t.worker_id) as n ${tasks} and t.paid_at is not null`),
    release: { n: gaps.length, medianMs: median(gaps), p95Ms: percentile(gaps, 95), maxMs: gaps.length ? (gaps[gaps.length - 1] as number) : null },
    reliability: {
      passed,
      paid,
      paidShare: passed ? paid / passed : null,
      notPassed: one(`select count(*) as n ${notPassedSql}`),
      refunded: one(`select count(*) as n ${notPassedSql} and t.refunded_at is not null`),
      stillLocked,
    },
    judgments: one(`select count(*) as n from answers a join tasks t on t.id = a.task_id join workers w on w.id = t.worker_id where ${inCohort} and t.status in ('passed', 'failed')`),
    agreement: { items: shares.length, mean: shares.length ? shares.reduce((s, x) => s + x, 0) / shares.length : null },
  };
}

function pilotSummary(db: Db, config: Pick<SesenConfig, "pilot">): PilotSummary {
  const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  const rows = (db.prepare(`select s.answers from survey_responses s join workers w on w.id = s.worker_id where ${HUMAN} order by s.created_at`).all() as { answers: string }[]).map(
    (r) => JSON.parse(r.answers) as { scale: Record<string, number>; open: Record<string, string> },
  );
  const scale: Record<string, ScaleSummary> = {};
  for (const id of config.pilot.soalan_skala) {
    const vals = rows.map((r) => r.scale[id]).filter((v): v is number => Number.isInteger(v)).sort((a, b) => a - b);
    const counts = Array.from({ length: config.pilot.skala_maks }, (_, k) => vals.filter((v) => v === k + 1).length);
    scale[id] = { n: vals.length, mean: vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null, median: median(vals), counts };
  }
  const openAnswers: Record<string, number> = {};
  for (const id of config.pilot.soalan_terbuka) openAnswers[id] = rows.filter((r) => (r.open[id] ?? "").length > 0).length;
  return {
    invites: n("select count(*) as n from invite_codes where pilot = 1"),
    joined: n(`select count(*) as n ${WORKER_JOIN} where i.pilot = 1 and ${HUMAN}`),
    consented: n(`select count(*) as n ${WORKER_JOIN} where i.pilot = 1 and w.consent_at is not null and ${HUMAN}`),
    surveys: rows.length,
    scale,
    openAnswers,
  };
}

export function computeMetrics(db: Db, config: Pick<SesenConfig, "pilot">, at = Date.now()): Metrics {
  const cohorts = Object.fromEntries(COHORTS.map((c) => [c, cohortMetrics(db, c)])) as Record<Cohort, CohortMetrics>;
  return { generatedAt: at, cohorts, pilot: pilotSummary(db, config) };
}

/** Open survey answers for docs/research/PILOT.md, without pseudonyms (quotes stay anonymous, PRD 8.1). */
export function openSurveyAnswers(db: Db): { at: number; open: Record<string, string> }[] {
  return (db.prepare(`select s.answers, s.created_at from survey_responses s join workers w on w.id = s.worker_id where ${HUMAN} order by s.created_at`).all() as { answers: string; created_at: number }[]).map((r) => ({
    at: r.created_at,
    open: (JSON.parse(r.answers) as { open: Record<string, string> }).open,
  }));
}
