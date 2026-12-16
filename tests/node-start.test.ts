import { describe, expect, it } from "vitest";
import { runOnboarding, type OnboardConfig, type Progress } from "../apps/web/src/lib/onboard";
import { retryable } from "../apps/web/src/lib/setup-time";
import type { WorkerNode } from "../apps/web/src/node/types";

// ADR 0027: a node that cannot load or start must say so and be retried, never leave every step on «Waiting».
const C: OnboardConfig = { ckbRpcUrl: "https://x", nodePubkey: "02aa", nodeAddress: "/dns4/x", channelShannons: 1n, pollMs: 1, patienceMs: 50, nodePatienceMs: 50, direct: true };

async function run(load: () => Promise<WorkerNode>): Promise<Progress[]> {
  const seen: Progress[] = [];
  await runOnboarding(load, C, { pseudonym: "a", inviteCode: "" }, (p) => seen.push(p), new AbortController().signal);
  return seen;
}

describe("a node that does not start", () => {
  it("shows step 1 as working while the node downloads, then the browser's reason", async () => {
    const seen = await run(() => Promise.reject(new RangeError("Out of memory")));
    expect(seen[0]?.steps.node).toBe("working");
    expect(seen.at(-1)).toMatchObject({ error: "node_failed", detail: "RangeError: Out of memory" });
    expect(retryable("node_failed")).toBe(true);
  });

  it("reports a start that fails the same way, and passes the time limit to the node", async () => {
    let limit = 0;
    const node = { start: async (_url: string, ms: number) => ((limit = ms), Promise.reject(new Error("node_timeout"))) } as unknown as WorkerNode;
    const seen = await run(async () => node);
    expect(limit).toBe(50);
    expect(seen.at(-1)).toMatchObject({ error: "node_failed", detail: "Error: node_timeout" });
  });
});
