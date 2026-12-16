import { useCallback, useEffect, useState } from "react";
import type { PublicConfig } from "./config";
import type { Progress } from "./onboard";
import { retryable, workingStep } from "./setup-time";

export interface SetupWatch {
  /** The clock, ticking once a second while setup runs. */
  now: number;
  /** Automatic retries used so far and the limit (config onboarding.cuba_semula_maks). */
  attempt: number;
  max: number;
  /** Seconds until the next automatic retry, or null when none is shown. */
  retryIn: number | null;
  /** Why the shown retry runs: the step went past onboarding.macet_s, or it failed. */
  reason: "stalled" | "failed" | null;
  retryNow: () => void;
  /** The worker pressed the button after the automatic retries ran out: a fresh set of retries. */
  retryByHand: () => void;
}

/**
 * Watches setup and starts it again by itself (ADR 0025) instead of asking the worker to reload: after a failure a
 * fresh run can get past, or when one step runs longer than `macet_s`. Every retry is shown with its count.
 */
export function useSetupRetry(progress: Progress, c: PublicConfig["onboarding"], restart: () => void): SetupWatch {
  const max = c.cuba_semula_maks ?? 0;
  const gapMs = (c.cuba_semula_s ?? 0) * 1000;
  const stallMs = c.macet_s !== undefined ? c.macet_s * 1000 : null;
  const done = progress.steps.ready === "done";
  const [now, setNow] = useState(Date.now);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [done]);

  // When the next retry runs, if one is due: a gap after a failure, or a gap after the running step passed macet_s.
  const at = progress.stepAt;
  let plan: { at: number; shownFrom: number; reason: "stalled" | "failed" } | null = null;
  if (!done && attempt < max && at !== null) {
    if (retryable(progress.error)) plan = { at: at + gapMs, shownFrom: at, reason: "failed" };
    else if (!progress.error && workingStep(progress) && stallMs !== null) plan = { at: at + stallMs + gapMs, shownFrom: at + stallMs, reason: "stalled" };
  }
  const planAt = plan?.at ?? null;

  // The one-second ticks fall anywhere within the second, so a stalled step also wakes the clock at the moment its line
  // is due: the worker sees the count and the button for the whole gap, not what is left of it after the next tick.
  const shownFrom = plan?.shownFrom ?? null;
  useEffect(() => {
    if (shownFrom === null) return;
    const t = setTimeout(() => setNow(Math.max(Date.now(), shownFrom)), Math.max(0, shownFrom - Date.now()));
    return () => clearTimeout(t);
  }, [shownFrom]);

  const retryNow = useCallback(() => {
    setAttempt((a) => a + 1);
    restart();
  }, [restart]);

  useEffect(() => {
    if (planAt === null) return;
    const t = setTimeout(retryNow, Math.max(0, planAt - Date.now()));
    return () => clearTimeout(t);
  }, [planAt, retryNow]);

  const retryByHand = useCallback(() => {
    setAttempt(0);
    restart();
  }, [restart]);

  // A failure shows its retry at once; a stall only once the step is past macet_s.
  const shown = plan !== null && (plan.reason === "failed" || now >= plan.shownFrom);
  return {
    now,
    attempt,
    max,
    retryIn: shown ? Math.min(Math.ceil(gapMs / 1000), Math.max(0, Math.ceil((plan!.at - now) / 1000))) : null,
    reason: shown ? plan!.reason : null,
    retryNow,
    retryByHand,
  };
}
