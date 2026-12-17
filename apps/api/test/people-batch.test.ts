import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { openDb } from "../src/db.js";
import { createPeopleBatch, fundTeam, loadTeamBatch, setTeamBatchStatus } from "../src/team-batch.js";
import type { Template } from "../src/templates.js";
import { MockFiber } from "./support/mock-fiber.js";
import { Clock, newWorker, TEST_CONFIG, TEST_QUIZ, type TaskJson } from "./support/fixture.js";

// A frozen template: the shipped sentences change without touching this test.
const FROZEN: Template = {
  id: "t2-people",
  jenis: "T2",
  kelompok: "Test batch",
  peminta: "Test team",
  sumber: "test",
  kuiz: ["a b", "c d", "e f", "g h"].map((teks) => ({ teks, inggeris: [] })),
  emas: [{ teks: "esok ada meeting lagi", inggeris: ["meeting"] }],
  butir: ["satu a", "dua b", "tiga c", "empat d", "lima e", "enam f", "tujuh g", "lapan h", "sembilan i", "sepuluh j"],
};

/** A running team batch (lower id) and, after it, a launched batch of 8 sample sentences × 3 answers kept for people. */
async function setup() {
  const db = openDb(":memory:");
  const clock = new Clock();
  const app = await buildApp({ config: TEST_CONFIG, db, fiber: new MockFiber(), quiz: TEST_QUIZ, now: clock.now, webDist: "/nonexistent" });
  const team = loadTeamBatch(db, TEST_CONFIG, FROZEN, clock.now());
  fundTeam(db, team.requesterId, 100, clock.now());
  const people = createPeopleBatch(db, TEST_CONFIG, team.requesterId, FROZEN, "People check", 8, 3, clock.now());
  const take = async (pseudonym?: string) => {
    const w = await newWorker(app, undefined, true, pseudonym ? { pseudonym } : {});
    const res = await app.inject({ method: "POST", url: "/api/tasks", headers: w.auth });
    return res.statusCode === 200 || res.statusCode === 201 ? (res.json() as TaskJson & { batchId?: number }) : null;
  };
  const batchOf = (taskId: number) => (db.prepare("select batch_id from tasks where id = ?").get(taskId) as { batch_id: number }).batch_id;
  return { db, team, people, take, batchOf };
}

describe("a batch kept for people (ADR 0032)", () => {
  it("is created launched with the first 8 sample sentences plus the gold item, marked people-only", async () => {
    const { db, people } = await setup();
    const b = db.prepare("select status, redundancy, people_only, pay from batches where id = ?").get(people) as Record<string, number | string>;
    expect(b).toEqual({ status: "running", redundancy: 3, people_only: 1, pay: TEST_CONFIG.bayaran_tugasan_ckb * 1e8 });
    const items = db.prepare("select content from items where batch_id = ? and gold_answer is null order by id").all(people) as { content: string }[];
    expect(items.map((i) => (JSON.parse(i.content) as { tokens: string[] }).tokens.join(" "))).toEqual(FROZEN.butir.slice(0, 8));
  });

  it("is served to people before an older running batch, for 8 × 3 / 4 = 6 tasks, then the older batch again", async () => {
    const { team, people, take, batchOf } = await setup();
    const served: number[] = [];
    for (let i = 0; i < 7; i++) {
      const t = await take();
      expect(t).not.toBeNull();
      served.push(batchOf((t as TaskJson).id));
    }
    expect(served).toEqual([people, people, people, people, people, people, team.batchId]);
  });

  it("is never served to a scripted worker (smoke-…); with the team batch paused such a worker gets no task", async () => {
    const { db, team, people, take, batchOf } = await setup();
    const scripted = await take("smoke-people-1");
    expect(batchOf((scripted as TaskJson).id)).toBe(team.batchId);
    expect(setTeamBatchStatus(db, TEST_CONFIG, team.batchId, "pause", 2)).toBe("paused");
    expect(await take("smoke-people-2")).toBeNull();
    const person = await take("person-1");
    expect(batchOf((person as TaskJson).id)).toBe(people);
    expect(setTeamBatchStatus(db, TEST_CONFIG, team.batchId, "launch", 3)).toBe("running");
    expect(() => setTeamBatchStatus(db, TEST_CONFIG, 999, "pause", 4)).toThrow(/no batch/);
  });
  it("can be built from given lines instead of the sample sentences (batch-cli people-lines, ADR 0035)", () => {
    const db = openDb(":memory:");
    const team = loadTeamBatch(db, TEST_CONFIG, FROZEN, 0);
    fundTeam(db, team.requesterId, 100, 0);
    const lines = ["kami nak order lunch", "dia dah reply email tadi", "jom check jadual esok"];
    const id = createPeopleBatch(db, TEST_CONFIG, team.requesterId, FROZEN, "From lines", lines.length, 2, 0, lines);
    const b = db.prepare("select status, redundancy, people_only from batches where id = ?").get(id);
    expect(b).toEqual({ status: "running", redundancy: 2, people_only: 1 });
    const items = db.prepare("select content from items where batch_id = ? and gold_answer is null order by id").all(id) as { content: string }[];
    expect(items.map((i) => (JSON.parse(i.content) as { tokens: string[] }).tokens.join(" "))).toEqual(lines);
  });

  it("refuses lines that do not give the stated number of clean sentences, and creates nothing", () => {
    const db = openDb(":memory:");
    const team = loadTeamBatch(db, TEST_CONFIG, FROZEN, 0);
    fundTeam(db, team.requesterId, 100, 0);
    const before = (db.prepare("select count(*) n from batches").get() as { n: number }).n;
    expect(() => createPeopleBatch(db, TEST_CONFIG, team.requesterId, FROZEN, "Bad", 3, 2, 0, ["satu a", "dua b"])).toThrow(/not 3 clean/);
    expect((db.prepare("select count(*) n from batches").get() as { n: number }).n).toBe(before);
  });
});
