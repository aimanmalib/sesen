import { randomBytes } from "node:crypto";
import type { Db } from "./db.js";

/** Invite codes (K-16): six letters and digits, a use count and a label for whom they were given to. */
export const INVITE_USES_MAX = 1000;

export interface InviteRow {
  code: string;
  label: string;
  uses_left: number;
  pilot: number;
  created_at: number;
}

/** A pilot code (PRD 8.1) shows the consent screen first and puts its workers in the pilot cohort and survey. */
export function createInvite(db: Db, uses: number, label: string, at: number, pilot = false): string {
  if (!Number.isInteger(uses) || uses < 1 || uses > INVITE_USES_MAX) throw new RangeError(`uses must be 1..${INVITE_USES_MAX}`);
  const code = randomBytes(6).toString("base64url").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6).padEnd(6, "7");
  db.prepare("insert into invite_codes (code, label, uses_left, created_at, pilot) values (?, ?, ?, ?, ?)").run(code, label, uses, at, pilot ? 1 : 0);
  return code;
}

export function listInvites(db: Db): InviteRow[] {
  return db.prepare("select code, label, uses_left, pilot, created_at from invite_codes order by created_at desc").all() as InviteRow[];
}

/** Adds uses to an existing code (a pilot group grew); the total stays within INVITE_USES_MAX. Returns the new count, or null when unknown. */
export function addInviteUses(db: Db, code: string, uses: number): number | null {
  if (!Number.isInteger(uses) || uses < 1 || uses > INVITE_USES_MAX) throw new RangeError(`uses must be 1..${INVITE_USES_MAX}`);
  const r = db.prepare("update invite_codes set uses_left = min(uses_left + ?, ?) where code = ?").run(uses, INVITE_USES_MAX, code);
  if (r.changes !== 1) return null;
  return (db.prepare("select uses_left from invite_codes where code = ?").get(code) as { uses_left: number }).uses_left;
}
