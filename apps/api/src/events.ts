import type { Db } from "./db.js";

/** Append-only audit log. `data` must never carry a preimage, key or token. */
export function logEvent(db: Db, kind: string, ref: string, at: number, data: Record<string, unknown> = {}): void {
  db.prepare("insert into events (at, kind, ref, data) values (?, ?, ?, ?)").run(at, kind, ref, JSON.stringify(data));
}
