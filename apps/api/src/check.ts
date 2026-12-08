/**
 * Automatic check for one task (K-8): every item answered, the hidden gold item answered correctly, and the worker
 * spent at least the minimum time from config. No human review sits in the payment path. Rules run in a fixed order
 * and the first failing rule names the reason shown to the worker.
 */
export interface CheckItem {
  itemId: number;
  /** JSON of the expected answer for the gold item; null for ordinary items. */
  goldAnswer: string | null;
}

export interface CheckAnswer {
  itemId: number;
  /** JSON of the worker's answer. */
  value: string;
}

export interface CheckInput {
  items: readonly CheckItem[];
  answers: readonly CheckAnswer[];
  lockedAt: number;
  submittedAt: number;
  minSeconds: number;
}

export type CheckReason = "incomplete" | "too_fast" | "gold_wrong";
export type CheckResult = { pass: true } | { pass: false; reason: CheckReason };

/**
 * Canonical form of an answer: object keys sorted, arrays sorted (answers such as the English words tapped in a
 * code-switched sentence are sets, so order does not matter). Strings are trimmed and lower-cased.
 */
export function canonicalAnswer(json: string): string {
  const norm = (v: unknown): unknown => {
    if (typeof v === "string") return v.trim().toLowerCase();
    if (Array.isArray(v)) return v.map(norm).map((x) => JSON.stringify(x)).sort();
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, norm(x)]));
    }
    return v;
  };
  try {
    return JSON.stringify(norm(JSON.parse(json)));
  } catch {
    return "\u0000invalid";
  }
}

export function isEmptyAnswer(json: string): boolean {
  try {
    const v: unknown = JSON.parse(json);
    return v === null || v === "" || (typeof v === "string" && v.trim() === "");
  } catch {
    return true;
  }
}

export function checkTask(input: CheckInput): CheckResult {
  const byItem = new Map(input.answers.map((a) => [a.itemId, a.value]));
  const complete = input.items.every((it) => {
    const v = byItem.get(it.itemId);
    return v !== undefined && !isEmptyAnswer(v);
  });
  if (!complete) return { pass: false, reason: "incomplete" };

  if (input.submittedAt - input.lockedAt < input.minSeconds * 1000) return { pass: false, reason: "too_fast" };

  for (const it of input.items) {
    if (it.goldAnswer === null) continue;
    if (canonicalAnswer(byItem.get(it.itemId) as string) !== canonicalAnswer(it.goldAnswer)) {
      return { pass: false, reason: "gold_wrong" };
    }
  }
  return { pass: true };
}
