import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { REPO_ROOT } from "./config.js";

export type Db = Database.Database;

/** Opens the SQLite store in WAL mode. ":memory:" is accepted for tests. Schema arrives with the API core slice. */
export function openDb(path = process.env.SESEN_DB ?? resolve(REPO_ROOT, "state", "sesen.db")): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  return db;
}

export function dbHealthy(db: Db): boolean {
  try {
    return (db.prepare("select 1 as ok").get() as { ok: number } | undefined)?.ok === 1;
  } catch {
    return false;
  }
}
