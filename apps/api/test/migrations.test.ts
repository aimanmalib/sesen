import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { DOWN, downgrade, migrate, MIGRATIONS } from "../src/migrations.js";

// Rollback support: an older build refuses a newer schema, so deploy.sh --rollback steps the schema down first.
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const columns = (db: Database.Database, table: string) => (db.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

describe("schema down steps", () => {
  it("undoes migration 6 and keeps the rows that older builds know, then migrates up again", () => {
    const db = new Database(":memory:");
    migrate(db);
    db.prepare("insert into invite_codes (code, label, uses_left, created_at, pilot) values ('ABC123', 'p', 3, 1, 1)").run();
    db.prepare("insert into workers (pseudonym, node_pubkey, token_hash, created_at, invite_code, consent_at) values ('w', '02aa', 'h', 1, 'ABC123', 5)").run();
    db.prepare("insert into survey_responses (worker_id, answers, created_at) values (1, '{}', 6)").run();
    expect(downgrade(db, 5)).toBe(5);
    expect(db.pragma("user_version", { simple: true })).toBe(5);
    expect(columns(db, "workers")).not.toContain("consent_at");
    expect(columns(db, "invite_codes")).not.toContain("pilot");
    expect(db.prepare("select count(*) as n from sqlite_master where name = 'survey_responses'").get()).toEqual({ n: 0 });
    expect(db.prepare("select pseudonym, invite_code from workers").get()).toEqual({ pseudonym: "w", invite_code: "ABC123" });
    expect(db.prepare("select uses_left from invite_codes").get()).toEqual({ uses_left: 3 });
    expect(migrate(db)).toBe(MIGRATIONS.length);
    expect(columns(db, "workers")).toContain("consent_at");
  });

  it("refuses to step below a migration that has no down step, and changes nothing", () => {
    const db = new Database(":memory:");
    migrate(db);
    const lowest = Math.min(...Object.keys(DOWN).map(Number));
    expect(() => downgrade(db, lowest - 2)).toThrow(/no down step/);
    expect(db.pragma("user_version", { simple: true })).toBe(MIGRATIONS.length);
  });

  it("every migration from 6 on has a down step", () => {
    for (let v = 6; v <= MIGRATIONS.length; v++) expect(DOWN[v], `migration ${v}`).toBeTypeOf("string");
  });

  it("an older build still refuses a newer schema", () => {
    const d = mkdtempSync(join(tmpdir(), "sesen-mig-"));
    dirs.push(d);
    const db = new Database(join(d, "x.db"));
    migrate(db);
    db.pragma(`user_version = ${MIGRATIONS.length + 1}`);
    expect(() => migrate(db)).toThrow(/newer than this build/);
  });
});
