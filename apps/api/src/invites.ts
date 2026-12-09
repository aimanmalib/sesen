import { randomBytes } from "node:crypto";
import type { Db } from "./db.js";

/** Invite codes (K-16): six letters and digits, a use count and a label for whom they were given to. */
export const INVITE_USES_MAX = 1000;

export interface InviteRow {
  code: string;
  label: string;
  uses_left: number;
  created_at: number;
}

export function createInvite(db: Db, uses: number, label: string, at: number): string {
  if (!Number.isInteger(uses) || uses < 1 || uses > INVITE_USES_MAX) throw new RangeError(`uses must be 1..${INVITE_USES_MAX}`);
  const code = randomBytes(6).toString("base64url").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6).padEnd(6, "7");
  db.prepare("insert into invite_codes (code, label, uses_left, created_at) values (?, ?, ?, ?)").run(code, label, uses, at);
  return code;
}

export function listInvites(db: Db): InviteRow[] {
  return db.prepare("select code, label, uses_left, created_at from invite_codes order by created_at desc").all() as InviteRow[];
}
