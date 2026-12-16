import { errorKey, STEP_IDS, type Progress, type StepId } from "./onboard";

/**
 * Setup timing for the worker (ADR 0025): which step runs, roughly how long is left, and which failures Sesen
 * retries by itself. Typical step times come from config `onboarding.langkah_s` (measured on testnet), not an animation.
 */
export type StepSeconds = Record<StepId, number>;

/** Failures that a fresh run of the same setup can get past; finished steps are kept by the node and the server. */
export const RETRYABLE: ReadonlySet<string> = new Set([
  "node_failed",
  "seed_failed",
  "seed_wallet_unavailable",
  "fiber_unavailable",
  "seed_timeout",
  "peer_timeout",
  "channel_timeout",
  "confirm_timeout",
  "unknown",
]);
export const retryable = (code: string | null): boolean => code !== null && RETRYABLE.has(errorKey(code));

export function workingStep(p: Progress): StepId | null {
  return STEP_IDS.find((id) => p.steps[id] === "working") ?? null;
}

export interface Estimate {
  /** 1-based position of the running step, and how many steps there are. */
  step: number;
  of: number;
  /** Seconds left over all unfinished steps; null once the running step is past its typical time. */
  left: number | null;
  /** Seconds the running step has taken so far. */
  elapsed: number;
}

/** The running step's place and the time left: what remains of its typical time plus the typical time of the steps after it. */
export function estimate(p: Progress, now: number, typical: StepSeconds): Estimate | null {
  const id = workingStep(p);
  if (!id || p.stepAt === null) return null;
  const since = p.stepAt;
  const i = STEP_IDS.indexOf(id);
  const elapsed = Math.max(0, (now - since) / 1000);
  const later = STEP_IDS.slice(i + 1)
    .filter((s) => p.steps[s] !== "done")
    .reduce((sum, s) => sum + typical[s], 0);
  const own = typical[id] - elapsed;
  return { step: i + 1, of: STEP_IDS.length, left: own < 0 ? null : Math.ceil(own + later), elapsed: Math.floor(elapsed) };
}

/** "45 s" or "2 min 5 s", words from the language files (setup.time.*). */
export function duration(seconds: number, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const m = Math.floor(seconds / 60);
  const s = Math.max(0, Math.round(seconds - m * 60));
  return m > 0 ? t("setup.time.min", { m, s }) : t("setup.time.sec", { s });
}
