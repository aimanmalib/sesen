import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseConfig } from "../apps/api/src/config";
import { initialProgress, type Progress } from "../apps/web/src/lib/onboard";
import { duration, estimate, retryable } from "../apps/web/src/lib/setup-time";

// The setup clock (ADR 0023): which step runs, the time left from typical step times, and which failures are retried
// by themselves. Step times here are a frozen fixture, not the values in config/sesen.json.
const TYPICAL = { node: 10, seed: 20, channel: 60, ready: 2 };
const T0 = 1_000_000;

function at(steps: Partial<Progress["steps"]>, stepAt: number | null = T0): Progress {
  const p = initialProgress();
  return { ...p, steps: { ...p.steps, ...steps }, stepAt };
}

describe("setup time left", () => {
  it("counts the running step's remaining typical time plus every step after it", () => {
    const e = estimate(at({ node: "done", seed: "working" }), T0 + 5_000, TYPICAL);
    expect(e).toEqual({ step: 2, of: 4, left: 15 + 60 + 2, elapsed: 5 });
  });

  it("says nothing is left to estimate once a step runs past its typical time", () => {
    const e = estimate(at({ node: "done", seed: "done", channel: "working" }), T0 + 75_000, TYPICAL);
    expect(e).toEqual({ step: 3, of: 4, left: null, elapsed: 75 });
  });

  it("shows nothing when no step runs or the start time is unknown", () => {
    expect(estimate(at({}), T0, TYPICAL)).toBeNull();
    expect(estimate(at({ node: "working" }, null), T0, TYPICAL)).toBeNull();
  });

  it("retries timeouts and server-side failures by itself, never form or limit errors", () => {
    for (const c of ["seed_timeout", "peer_timeout", "channel_timeout", "confirm_timeout", "seed_failed", "something_new"]) expect(retryable(c)).toBe(true);
    for (const c of ["invite_invalid", "consent_required", "paused", "seed_limit_day", "seed_limit_ip", "node_unsupported", "no_session"]) expect(retryable(c)).toBe(false);
    expect(retryable(null)).toBe(false);
  });

  it("writes minutes and seconds with the words from the language file", () => {
    const t = (k: string, v?: Record<string, string | number>) => `${k}:${JSON.stringify(v)}`;
    expect(duration(45, t)).toBe('setup.time.sec:{"s":45}');
    expect(duration(125, t)).toBe('setup.time.min:{"m":2,"s":5}');
  });
});

describe("setup timing config", () => {
  const raw = () => JSON.parse(readFileSync(new URL("../config/sesen.json", import.meta.url), "utf8")) as { onboarding: Record<string, unknown> };

  it("loads typical step times, the stall limit and the retry limit for every step", () => {
    const c = parseConfig(raw());
    expect(Object.keys(c.onboarding.langkah_s).sort()).toEqual(["channel", "node", "ready", "seed"]);
    expect(c.onboarding.macet_s).toBeGreaterThan(Math.max(...Object.values(c.onboarding.langkah_s)));
    expect(Number.isInteger(c.onboarding.cuba_semula_maks)).toBe(true);
  });

  it("refuses a config without a step's typical time", () => {
    const r = raw();
    const steps = { ...(r.onboarding.langkah_s as Record<string, number>) };
    delete steps.channel;
    r.onboarding.langkah_s = steps;
    expect(() => parseConfig(r)).toThrow(/langkah_s\.channel/);
  });
});
