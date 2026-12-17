import { readFileSync } from "node:fs";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { account, balance } from "./ledger.js";
import { createPeopleBatch, fundTeam, loadTeamBatch, setTeamBatchStatus } from "./team-batch.js";
import { loadTemplates } from "./templates.js";

/**
 * Team batches (PRD 7) until the requester and admin screens exist. Run inside the app container:
 *   node apps/api/dist/batch-cli.js load <template-id>     creates the running batch from config/tugasan (idempotent)
 *   node apps/api/dist/batch-cli.js fund <requester-id> <ckb>   adds team money to that requester's balance
 *   node apps/api/dist/batch-cli.js people <requester-id> <template-id> <sentences> <answers-each> <name>
 *                                                          a launched batch of sample sentences kept for people (ADR 0032)
 *   node apps/api/dist/batch-cli.js people-lines <requester-id> <template-id> <answers-each> <name>  < sentences.txt
 *                                                          the same, from one sentence per line on stdin (ADR 0035)
 *   node apps/api/dist/batch-cli.js pause|resume|end <batch-id>   status of any batch (work already locked finishes)
 *   node apps/api/dist/batch-cli.js list                   batches, items, requester balance
 */
const [cmd, a, b, c, d, ...rest] = process.argv.slice(2);
const ACTIONS = { pause: "pause", resume: "launch", end: "end" } as const;
const whole = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : NaN);
const usage = () => {
  console.error("usage: batch-cli.js load <template-id> | fund <requester-id> <ckb> | people <requester-id> <template-id> <sentences> <answers-each> <name> | people-lines <requester-id> <template-id> <answers-each> <name> < lines | pause|resume|end <batch-id> | list");
  process.exit(2);
};
const db = openDb();
const ckb = (shannons: number) => (shannons / 1e8).toString();
if (cmd === "load" && a) {
  const t = loadTemplates().get(a);
  if (!t) usage();
  else console.log(JSON.stringify(loadTeamBatch(db, loadConfig(), t, Date.now())));
} else if (cmd === "fund" && a && b) {
  const ckbAmount = Number(b);
  if (!Number.isFinite(ckbAmount) || ckbAmount <= 0 || ckbAmount > 100_000) usage();
  console.log(JSON.stringify({ requesterId: Number(a), balanceCkb: ckb(fundTeam(db, Number(a), ckbAmount, Date.now())) }));
} else if (cmd === "people" && b && rest.length) {
  const t = loadTemplates().get(b);
  const [requester, items, redundancy] = [whole(a), whole(c), whole(d)];
  if (!t || !(requester > 0 && items > 0 && redundancy > 0)) usage();
  else console.log(JSON.stringify({ batchId: createPeopleBatch(db, loadConfig(), requester, t, rest.join(" "), items, redundancy, Date.now()) }));
} else if (cmd === "people-lines" && b && d) {
  const t = loadTemplates().get(b);
  const [requester, redundancy] = [whole(a), whole(c)];
  const lines = readFileSync(0, "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  if (!t || !(requester > 0 && redundancy > 0 && lines.length > 0)) usage();
  else console.log(JSON.stringify({ batchId: createPeopleBatch(db, loadConfig(), requester, t, [d, ...rest].join(" "), lines.length, redundancy, Date.now(), lines), items: lines.length }));
} else if ((cmd === "pause" || cmd === "resume" || cmd === "end") && whole(a) > 0) {
  console.log(JSON.stringify({ batchId: whole(a), status: setTeamBatchStatus(db, loadConfig(), whole(a), ACTIONS[cmd], Date.now()) }));
} else if (cmd === "list") {
  const rows = db
    .prepare("select b.id, b.template, b.status, b.people_only, b.requester_id, (select count(*) from items i where i.batch_id = b.id) as items from batches b order by b.id")
    .all() as { id: number; template: string; status: string; people_only: number; requester_id: number; items: number }[];
  for (const r of rows) {
    console.log(`batch ${r.id}  ${r.template}  ${r.status}${r.people_only ? " people-only" : ""}  items ${r.items}  requester ${r.requester_id} balance ${ckb(balance(db, account.requester(r.requester_id)))} CKB`);
  }
} else usage();
db.close();
