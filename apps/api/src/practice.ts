import { canonicalAnswer } from "./check.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import { practiceItems, practiceTemplate, type Template } from "./templates.js";

/**
 * Practice quiz per task kind (PRD 7: four items per kind, pass mark from config kuiz.ambang_lulus). It runs once
 * before a worker's first task of that kind; the answers stay on the server until the worker has sent theirs.
 */
export class PracticeError extends Error {
  override name = "PracticeError";
  constructor(readonly code: "unknown_kind" | "bad_answers") {
    super(code);
  }
}

export function practiceView(templates: ReadonlyMap<string, Template>, kind: string) {
  const t = practiceTemplate(templates, kind);
  if (!t) throw new PracticeError("unknown_kind");
  return { kind, items: practiceItems(t).map((r, id) => ({ id, content: r.content })) };
}

export interface PracticeResult {
  kind: string;
  score: number;
  total: number;
  passed: boolean;
  /** Per item, whether the answer was right, so the worker can see which ones to look at again. */
  right: boolean[];
}

/** Grades one attempt; a pass is recorded once and stays. `answers[i]` answers practice item i. */
export function gradePractice(db: Db, config: SesenConfig, templates: ReadonlyMap<string, Template>, workerId: number, kind: string, answers: readonly unknown[], at: number): PracticeResult {
  const t = practiceTemplate(templates, kind);
  if (!t) throw new PracticeError("unknown_kind");
  const items = practiceItems(t);
  if (answers.length !== items.length) throw new PracticeError("bad_answers");
  const right = items.map((it, i) => canonicalAnswer(JSON.stringify(answers[i] ?? null)) === canonicalAnswer(it.goldAnswer as string));
  const score = right.filter(Boolean).length;
  const passed = score >= config.kuiz.ambang_lulus;
  if (passed) {
    const added = db.prepare("insert or ignore into worker_skills (worker_id, kind, passed_at) values (?, ?, ?)").run(workerId, kind, at).changes;
    if (added) logEvent(db, "practice.passed", `worker:${workerId}`, at, { kind, score });
  }
  return { kind, score, total: items.length, passed, right };
}

export const skillsOf = (db: Db, workerId: number): string[] =>
  (db.prepare("select kind from worker_skills where worker_id = ? order by kind").all(workerId) as { kind: string }[]).map((r) => r.kind);
