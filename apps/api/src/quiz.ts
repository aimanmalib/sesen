import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REPO_ROOT } from "./config.js";

/** Worker eligibility quiz (PRD 3.1 step 2). Content lives in config/kuiz-kelayakan.json; the answers never leave the API. */
export interface QuizText {
  ms: string;
  en: string;
}
export interface QuizQuestion extends QuizText {
  id: string;
  pilihan: QuizText[];
  jawapan: number;
}
export interface Quiz {
  soalan: QuizQuestion[];
}

export const DEFAULT_QUIZ_PATH = resolve(REPO_ROOT, "config", "kuiz-kelayakan.json");

function isText(v: unknown): v is QuizText {
  const t = v as QuizText;
  return typeof t === "object" && t !== null && typeof t.ms === "string" && t.ms.length > 0 && typeof t.en === "string" && t.en.length > 0;
}

/** Reads and checks the quiz file; throws with the first problem found. */
export function loadQuiz(path = DEFAULT_QUIZ_PATH, expectedCount?: number): Quiz {
  const raw = JSON.parse(readFileSync(path, "utf8")) as { soalan?: unknown };
  if (!Array.isArray(raw.soalan) || raw.soalan.length === 0) throw new Error(`${path}: soalan must be a non-empty list`);
  const ids = new Set<string>();
  raw.soalan.forEach((q: QuizQuestion, i) => {
    const where = `${path}: soalan[${i}]`;
    if (typeof q.id !== "string" || !q.id || ids.has(q.id)) throw new Error(`${where}: id missing or repeated`);
    ids.add(q.id);
    if (!isText(q)) throw new Error(`${where}: ms and en text are required`);
    if (!Array.isArray(q.pilihan) || q.pilihan.length < 2 || !q.pilihan.every(isText)) throw new Error(`${where}: at least two options with ms and en`);
    if (!Number.isInteger(q.jawapan) || q.jawapan < 0 || q.jawapan >= q.pilihan.length) throw new Error(`${where}: jawapan is not an option index`);
  });
  if (expectedCount !== undefined && raw.soalan.length !== expectedCount) {
    throw new Error(`${path}: has ${raw.soalan.length} questions, config kuiz.soalan says ${expectedCount}`);
  }
  return raw as Quiz;
}

/** What the browser sees: questions and options, no answers. */
export function publicQuiz(quiz: Quiz) {
  return { soalan: quiz.soalan.map(({ id, ms, en, pilihan }) => ({ id, ms, en, pilihan })) };
}

export function gradeQuiz(quiz: Quiz, answers: Record<string, number>): number {
  return quiz.soalan.filter((q) => answers[q.id] === q.jawapan).length;
}
