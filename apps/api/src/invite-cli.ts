import { openDb } from "./db.js";
import { createInvite, INVITE_USES_MAX, listInvites } from "./invites.js";

/**
 * Invite codes (K-16) from a shell; the admin screen /admin does the same. Run inside the app container:
 *   node apps/api/dist/invite-cli.js create <uses> [label]   prints a new code
 *   node apps/api/dist/invite-cli.js pilot <uses> [label]    prints a new pilot code (consent screen + survey, PRD 8.1)
 *   node apps/api/dist/invite-cli.js list                     code prefix, label, uses left
 */
const [cmd, a, b] = process.argv.slice(2);
const db = openDb();
if (cmd === "create" || cmd === "pilot") {
  const uses = Number(a);
  if (!Number.isInteger(uses) || uses < 1 || uses > INVITE_USES_MAX) {
    console.error(`usage: create <uses 1..${INVITE_USES_MAX}> [label]`);
    process.exit(2);
  }
  console.log(createInvite(db, uses, b ?? "", Date.now(), cmd === "pilot"));
} else if (cmd === "list") {
  for (const r of listInvites(db).reverse()) console.log(`${r.code.slice(0, 2)}****  ${r.uses_left} left  ${r.pilot ? "pilot  " : ""}${r.label}`);
} else {
  console.error("usage: node apps/api/dist/invite-cli.js create|pilot <uses> [label] | list");
  process.exit(2);
}
db.close();
