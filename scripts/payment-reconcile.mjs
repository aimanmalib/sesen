// H3 check (PRD 2): the server ledger against the platform node's own record of each task payment.
// Runs inside the app container (the fnn RPC is on the private docker network only); read only.
//   bash scripts/payment-reconcile.sh [--since <ISO time>]
// For every decided task it compares: tasks row (paid_at / refunded_at), the lock account in the ledger (must be back
// to zero) and fnn `get_payment` (Success for a pass, Failed or never sent otherwise). Prints a markdown table per
// cohort and every mismatch by task id; exit 1 when any mismatch is found.
import Database from "better-sqlite3";
import { FnnAdapter } from "/app/apps/api/dist/fnn.js";

const sinceArg = process.env.RECONCILE_SINCE ?? "";
const since = sinceArg ? Date.parse(sinceArg) : 0;
if (Number.isNaN(since)) throw new Error(`bad --since ${sinceArg}`);
const db = new Database(process.env.SESEN_DB ?? "/data/sesen.db", { readonly: true, fileMustExist: true });
const fnn = new FnnAdapter(process.env.SESEN_FNN_RPC);
const tasks = db
  .prepare(
    `select t.id, t.status, t.payment_hash as hash, t.paid_at, t.refunded_at, t.invoice is not null as sent,
            case when w.pseudonym like 'smoke-%' then 'automated' when coalesce(i.pilot, 0) = 1 then 'pilot' else 'other' end as cohort,
            (select coalesce(sum(e.amount), 0) from ledger_entries e where e.account = 'lock:task:' || t.id) as lock_left
     from tasks t join workers w on w.id = t.worker_id left join invite_codes i on i.code = w.invite_code
     where t.status in ('passed', 'failed', 'abandoned', 'expired') and t.requested_at >= ?
     order by t.id`,
  )
  .all(since);
const rows = new Map();
const bad = [];
for (const t of tasks) {
  const r = rows.get(t.cohort) ?? { passed: 0, paidFirst: 0, notPassed: 0, returned: 0, nodeSuccess: 0, nodeFailed: 0, notSent: 0 };
  rows.set(t.cohort, r);
  const p = t.sent ? await fnn.getPayment(t.hash) : null;
  const node = p?.status ?? "not sent";
  if (node === "Success") r.nodeSuccess++;
  else if (node === "Failed") r.nodeFailed++;
  else if (node === "not sent") r.notSent++;
  const problems = [];
  if (t.lock_left !== 0) problems.push(`lock account holds ${t.lock_left}`);
  if (t.status === "passed") {
    r.passed++;
    if (t.paid_at !== null && node === "Success") r.paidFirst++;
    else problems.push(`passed but paid_at=${t.paid_at} node=${node}`);
  } else {
    r.notPassed++;
    if (t.paid_at === null && (node === "Failed" || node === "not sent") && (t.refunded_at !== null || !t.sent)) r.returned++;
    else problems.push(`${t.status} but paid_at=${t.paid_at} refunded_at=${t.refunded_at} node=${node}`);
  }
  if (problems.length) bad.push(`task ${t.id} (${t.hash.slice(0, 10)}…): ${problems.join("; ")}`);
}
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)} %` : "none");
console.log(`Reconciled ${tasks.length} decided task(s) at ${new Date().toISOString()}${since ? ` (requested since ${new Date(since).toISOString()})` : ""}.\n`);
console.log("| Cohort | Passed | Paid on first send, node Success | Share | Not passed | Lock returned, node Failed or not sent | Share | Node Success | Node Failed | Not sent |");
console.log("|---|---|---|---|---|---|---|---|---|---|");
for (const [c, r] of rows) {
  console.log(`| ${c} | ${r.passed} | ${r.paidFirst} | ${pct(r.paidFirst, r.passed)} | ${r.notPassed} | ${r.returned} | ${pct(r.returned, r.notPassed)} | ${r.nodeSuccess} | ${r.nodeFailed} | ${r.notSent} |`);
}
console.log(bad.length ? `\nMismatches (${bad.length}):\n${bad.join("\n")}` : "\nMismatches: none");
db.close();
process.exit(bad.length ? 1 : 0);
