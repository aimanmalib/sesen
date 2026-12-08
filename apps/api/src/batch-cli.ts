import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { account, balance } from "./ledger.js";
import { fundTeam, loadTeamBatch } from "./team-batch.js";
import { loadTemplates } from "./templates.js";

/**
 * Team batches (PRD 7) until the requester and admin screens exist. Run inside the app container:
 *   node apps/api/dist/batch-cli.js load <template-id>     creates the running batch from config/tugasan (idempotent)
 *   node apps/api/dist/batch-cli.js fund <requester-id> <ckb>   adds team money to that requester's balance
 *   node apps/api/dist/batch-cli.js list                   batches, items, requester balance
 */
const [cmd, a, b] = process.argv.slice(2);
const usage = () => {
  console.error("usage: batch-cli.js load <template-id> | fund <requester-id> <ckb> | list");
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
} else if (cmd === "list") {
  const rows = db
    .prepare("select b.id, b.template, b.status, b.requester_id, (select count(*) from items i where i.batch_id = b.id) as items from batches b order by b.id")
    .all() as { id: number; template: string; status: string; requester_id: number; items: number }[];
  for (const r of rows) {
    console.log(`batch ${r.id}  ${r.template}  ${r.status}  items ${r.items}  requester ${r.requester_id} balance ${ckb(balance(db, account.requester(r.requester_id)))} CKB`);
  }
} else usage();
db.close();
