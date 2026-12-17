import { canonicalAnswer } from "./check.js";
import type { Db } from "./db.js";

/**
 * The requester's board and export (PRD 3.2): progress, spend, pass rate and agreement per batch, and the labels.
 * Only judgments from passed tasks count (a failed task's answers were not checked as good), gold items are the
 * platform's own and stay out, and workers named `smoke-…` are the scripted live check, not people (ADR 0008).
 */
const HUMAN = "w.pseudonym not like 'smoke-%'";

export interface BatchBoard {
  id: number;
  name: string;
  template: string;
  kind: string;
  status: string;
  pay: number;
  redundancy: number;
  items: number;
  /** Judgments asked for (items × redundancy) and judgments done in passed tasks. */
  wanted: number;
  done: number;
  passed: number;
  failed: number;
  /** passed / (passed + failed); null before the first decision. */
  passRate: number | null;
  /** Paid out (pay + fee of passed tasks) and still locked in hold invoices, in shannons. */
  spent: number;
  locked: number;
  /** Mean share of votes for the majority label, over items with two or more votes; null when there are none. */
  agreement: number | null;
  createdAt: number;
}

export interface ItemResult {
  itemId: number;
  content: unknown;
  /**
   * Each vote's answer (JSON value as the worker sent it) and a per-batch worker number, never a name. `scripted`
   * (on-screen table only) marks a vote from the scripted live check; the export never holds those votes.
   */
  votes: { worker: number; value: unknown; scripted?: boolean }[];
  /** The label most votes gave; null with no votes or a tie at the top. */
  majority: unknown;
  /** Votes for the majority label / all votes; null with no votes. */
  agreement: number | null;
}

/**
 * Votes on the requester's items in one batch, grouped per item. Majority and agreement count people only. With
 * `scripted` the votes of the scripted live check are listed too, marked, for the workspace's on-screen table.
 */
export function itemResults(db: Db, batchId: number, opts: { scripted?: boolean } = {}): ItemResult[] {
  const items = db.prepare("select id, content from items where batch_id = ? and gold_answer is null order by id").all(batchId) as { id: number; content: string }[];
  const votes = db
    .prepare(
      `select a.item_id, a.value, t.worker_id, (w.pseudonym like 'smoke-%') as scripted from answers a
       join tasks t on t.id = a.task_id join workers w on w.id = t.worker_id
       where t.batch_id = ? and t.status = 'passed' and (${HUMAN} or ?)
       order by a.item_id, t.decided_at, t.id`,
    )
    .all(batchId, opts.scripted ? 1 : 0) as { item_id: number; value: string; worker_id: number; scripted: number }[];
  const workerNo = new Map<number, number>();
  const byItem = new Map<number, { worker: number; value: string; scripted: boolean }[]>();
  for (const v of votes) {
    if (!workerNo.has(v.worker_id)) workerNo.set(v.worker_id, workerNo.size + 1);
    const list = byItem.get(v.item_id) ?? [];
    list.push({ worker: workerNo.get(v.worker_id) as number, value: v.value, scripted: v.scripted === 1 });
    byItem.set(v.item_id, list);
  }
  return items.map((it) => {
    const list = byItem.get(it.id) ?? [];
    const people = list.filter((v) => !v.scripted);
    const counts = new Map<string, { n: number; value: string }>();
    for (const v of people) {
      const key = canonicalAnswer(v.value);
      const c = counts.get(key) ?? { n: 0, value: v.value };
      c.n++;
      counts.set(key, c);
    }
    const ranked = [...counts.values()].sort((a, b) => b.n - a.n);
    const top = ranked[0];
    const tie = !!top && ranked.length > 1 && ranked[1]?.n === top.n;
    return {
      itemId: it.id,
      content: JSON.parse(it.content) as unknown,
      votes: list.map((v) => ({ worker: v.worker, value: JSON.parse(v.value) as unknown, ...(opts.scripted ? { scripted: v.scripted } : {}) })),
      majority: top && !tie ? (JSON.parse(top.value) as unknown) : null,
      agreement: top ? top.n / people.length : null,
    };
  });
}

export function batchBoards(db: Db, requesterId: number): BatchBoard[] {
  const batches = db
    .prepare("select id, name, template, kind, status, pay, redundancy, created_at from batches where requester_id = ? order by id desc")
    .all(requesterId) as { id: number; name: string; template: string; kind: string; status: string; pay: number; redundancy: number; created_at: number }[];
  const counts = db.prepare(
    `select
       (select count(*) from items where batch_id = $b and gold_answer is null) as items,
       (select count(*) from task_items ti join tasks t on t.id = ti.task_id join items i on i.id = ti.item_id
         where t.batch_id = $b and t.status = 'passed' and i.gold_answer is null) as done,
       (select count(*) from tasks where batch_id = $b and status = 'passed') as passed,
       (select count(*) from tasks where batch_id = $b and status = 'failed') as failed,
       (select coalesce(sum(amount + fee), 0) from tasks where batch_id = $b and status = 'passed') as spent,
       (select coalesce(sum(amount + fee), 0) from tasks where batch_id = $b and status in ('locked', 'submitted')) as locked`,
  );
  return batches.map((b) => {
    const c = counts.get({ b: b.id }) as { items: number; done: number; passed: number; failed: number; spent: number; locked: number };
    const scored = itemResults(db, b.id).filter((r) => r.votes.length >= 2);
    const decided = c.passed + c.failed;
    return {
      id: b.id,
      name: b.name || b.template,
      template: b.template,
      kind: b.kind,
      status: b.status,
      pay: b.pay,
      redundancy: b.redundancy,
      items: c.items,
      wanted: c.items * b.redundancy,
      done: c.done,
      passed: c.passed,
      failed: c.failed,
      passRate: decided ? c.passed / decided : null,
      spent: c.spent,
      locked: c.locked,
      agreement: scored.length ? scored.reduce((s, r) => s + (r.agreement ?? 0), 0) / scored.length : null,
      createdAt: b.created_at,
    };
  });
}

/** One JSON object per line, one line per item. */
export function exportJsonl(results: readonly ItemResult[]): string {
  return results.map((r) => JSON.stringify({ item_id: r.itemId, content: r.content, votes: r.votes, majority: r.majority, agreement: r.agreement })).join("\n") + (results.length ? "\n" : "");
}

const cell = (v: unknown): string => {
  const s = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
  // Quote every field that needs it; a leading = + - @ is prefixed so a spreadsheet does not run it as a formula.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV with a header: item, content (JSON), votes (JSON list of answers), vote count, majority label, agreement. */
export function exportCsv(results: readonly ItemResult[]): string {
  const head = "item_id,content,votes,n_votes,majority,agreement";
  const rows = results.map((r) =>
    [r.itemId, r.content, r.votes.map((v) => v.value), r.votes.length, r.majority, r.agreement === null ? "" : r.agreement.toFixed(3)].map(cell).join(","),
  );
  return [head, ...rows].join("\r\n") + "\r\n";
}
