import { randomBytes } from "node:crypto";
import { openDb } from "./db.js";

/**
 * Invite codes (K-16) until the admin screen exists. Run inside the app container:
 *   node apps/api/dist/invite-cli.js create <uses> [label]   prints a new code
 *   node apps/api/dist/invite-cli.js list                     code prefix, label, uses left
 */
const [cmd, a, b] = process.argv.slice(2);
const db = openDb();
if (cmd === "create") {
  const uses = Number(a);
  if (!Number.isInteger(uses) || uses < 1 || uses > 1000) {
    console.error("usage: create <uses 1..1000> [label]");
    process.exit(2);
  }
  const code = randomBytes(6).toString("base64url").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6).padEnd(6, "7");
  db.prepare("insert into invite_codes (code, label, uses_left, created_at) values (?, ?, ?, ?)").run(code, b ?? "", uses, Date.now());
  console.log(code);
} else if (cmd === "list") {
  for (const r of db.prepare("select code, label, uses_left from invite_codes order by created_at").all() as { code: string; label: string; uses_left: number }[]) {
    console.log(`${r.code.slice(0, 2)}****  ${r.uses_left} left  ${r.label}`);
  }
} else {
  console.error("usage: node apps/api/dist/invite-cli.js create <uses> [label] | list");
  process.exit(2);
}
db.close();
