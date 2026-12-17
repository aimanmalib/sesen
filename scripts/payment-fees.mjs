// Fiber fee per paid task, as recorded by the platform node (docs/MARKET.md «Payout fees compared»).
// Runs inside the app container (the fnn RPC is on the private docker network only); read only.
//   bash scripts/payment-fees.sh
// For every task with status 'passed' it asks fnn `get_payment` for the payment and reads its `fee` (hex shannons).
// Prints n, median, p95, max and the task amount, per cohort (automated smoke runs vs people), as JSON.
import Database from "better-sqlite3";
import { FnnAdapter } from "/app/apps/api/dist/fnn.js";

const db = new Database(process.env.SESEN_DB ?? "/data/sesen.db", { readonly: true, fileMustExist: true });
const fnn = new FnnAdapter(process.env.SESEN_FNN_RPC);
const tasks = db
  .prepare(
    `select t.id, t.payment_hash as hash, t.paid_at,
            case when w.pseudonym like 'smoke-%' then 'automated' else 'people' end as cohort
     from tasks t join workers w on w.id = t.worker_id
     where t.status = 'passed' and t.paid_at is not null order by t.id`,
  )
  .all();
const SHANNONS = 100_000_000;
const groups = new Map();
let missing = 0;
let first = null;
let last = null;
for (const t of tasks) {
  let p;
  try {
    p = await fnn.call("get_payment", [{ payment_hash: t.hash }]);
  } catch {
    missing++;
    continue;
  }
  if (p?.status !== "Success" || typeof p.fee !== "string") {
    missing++;
    continue;
  }
  const g = groups.get(t.cohort) ?? [];
  g.push(Number(BigInt(p.fee)));
  groups.set(t.cohort, g);
  first = first === null ? t.paid_at : Math.min(first, t.paid_at);
  last = last === null ? t.paid_at : Math.max(last, t.paid_at);
}
const q = (s, f) => s[Math.min(s.length - 1, Math.floor(f * s.length))];
const out = { measured_at: new Date().toISOString(), paid_tasks: tasks.length, not_found_on_node: missing, cohorts: {} };
if (first !== null) out.paid_between = [new Date(first).toISOString(), new Date(last).toISOString()];
for (const [c, fees] of groups) {
  const s = [...fees].sort((a, b) => a - b);
  const mid = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  out.cohorts[c] = {
    n: s.length,
    fee_shannons: { min: s[0], median: mid, p95: q(s, 0.95), max: s[s.length - 1] },
    fee_ckb_median: mid / SHANNONS,
    zero_fee: s.filter((x) => x === 0).length,
  };
}
console.log(JSON.stringify(out, null, 2));
db.close();
