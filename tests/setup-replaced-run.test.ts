import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fundDirect } from "../apps/web/src/lib/direct-funding";
import { pause, runOnboarding, type OnboardConfig } from "../apps/web/src/lib/onboard";
import type { NodeChannel, WorkerNode } from "../apps/web/src/node/types";

// An automatic retry (ADR 0025) replaces a setup run that stalls, on the same node in the same page. The replaced run
// can still be inside a node call; when that call finishes late, it must not touch the new run's channel, the
// server's funding turn or the setup panel. Stand-in node and stubbed fetch, as in direct-funding.test.ts.
const FUNDING_TX = "0x" + "fd".repeat(32);
const LOCK = { code_hash: "0x" + "9b".repeat(32), hash_type: "type", args: "0x" + "5e".repeat(20) };
const C: OnboardConfig = { ckbRpcUrl: "https://x", nodePubkey: "02aa", nodeAddress: "/dns4/x", channelShannons: 101n * 10n ** 8n, pollMs: 1, patienceMs: 500, nodePatienceMs: 500, direct: true };

/** The first openFunded hangs until the second run hands its own transaction to the node, then ends as `late`. */
function sharedNode(late: "fails" | "succeeds") {
  const calls: string[] = [];
  const channels = new Map<string, NodeChannel>();
  const polls = new Map<string, number>();
  let opens = 0;
  let finishFirst: (() => void) | null = null;
  const n: WorkerNode = {
    start: async () => ({ pubkey: "03bb", fundingLock: { codeHash: "0x" + "9b".repeat(32), hashType: "type", args: "0x" + "c7".repeat(20) } }),
    connect: async () => undefined,
    hasPeer: async () => true,
    channelWith: async () => {
      const list = [...channels.values()];
      for (const ch of list) {
        // A submitted channel becomes ready on the second look, so the late first run acts while it is still unready.
        const seen = (polls.get(ch.channelId) ?? 0) + 1;
        polls.set(ch.channelId, seen);
        if (ch.state === "AwaitingChannelReady" && seen >= 2) channels.set(ch.channelId, { ...ch, state: "ChannelReady" });
      }
      const now = [...channels.values()];
      return now.find((x) => x.state === "ChannelReady") ?? now[0] ?? null;
    },
    openChannel: async () => void calls.push("openChannel"),
    openFunded: async () => {
      opens += 1;
      const id = `0xc${opens}`;
      calls.push(`openFunded ${id}`);
      const made = () => channels.set(id, { channelId: id, state: "NegotiatingFunding", fundingTxHash: null });
      if (opens > 1) {
        made();
        return { channelId: id, unsignedTx: { id } };
      }
      return new Promise((resolve, reject) => {
        finishFirst = () => (late === "fails" ? reject(new Error("peer timed out")) : (made(), resolve({ channelId: id, unsignedTx: { id } })));
      });
    },
    submitFunding: async (id) => {
      calls.push(`submit ${id}`);
      channels.set(id, { channelId: id, state: "AwaitingChannelReady", fundingTxHash: FUNDING_TX });
      finishFirst?.();
      finishFirst = null;
    },
    abandon: async (_pubkey, id) => {
      calls.push(`abandon ${id ?? "first unready"}`);
      const drop = id ?? [...channels.values()].find((x) => x.state !== "ChannelReady")?.channelId;
      if (drop && channels.get(drop)?.state !== "ChannelReady") channels.delete(drop);
    },
    holdInvoice: vi.fn(), invoiceStatus: vi.fn(), settle: vi.fn(), cancel: vi.fn(), balance: vi.fn(), withdraw: vi.fn(),
  };
  return { n, calls, channels };
}

let api: string[] = [];
let onSign: (() => void) | null = null;
beforeEach(() => {
  api = [];
  onSign = null;
  vi.stubGlobal("localStorage", { getItem: () => "tok", setItem: () => undefined, removeItem: () => undefined });
  vi.stubGlobal("fetch", async (path: string, init: { method: string; body?: string }) => {
    api.push(`${init.method} ${path}`);
    const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
    if (path === "/api/workers/me/funding") return reply(200, { mode: "direct", fundingLock: LOCK, fundingCkb: 101 });
    if (path === "/api/workers/me/funding/sign") onSign?.();
    if (path === "/api/workers/me/funding/sign") return reply(200, { txHash: FUNDING_TX, signedTx: JSON.parse(init.body ?? "{}").tx });
    if (path === "/api/workers/me/funding/abandon") return reply(200, { status: "failed" });
    if (path === "/api/workers/me/seed") return reply(200, { status: "confirmed", txHash: FUNDING_TX });
    if (path === "/api/workers/me/channel") return reply(200, { ready: true, fundingTxHash: FUNDING_TX });
    return reply(404, { error: "not_found" });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function replacedThenNew(late: "fails" | "succeeds") {
  const node = sharedNode(late);
  const first = new AbortController();
  let afterAbort = 0;
  const firstRun = runOnboarding(node.n, C, null, () => (first.signal.aborted ? (afterAbort += 1) : 0), first.signal);
  await vi.waitFor(() => expect(node.calls).toContain("openFunded 0xc1"));
  first.abort(); // what the automatic retry does before it starts again
  let last: { error: string | null; steps: Record<string, string> } | null = null;
  await runOnboarding(node.n, C, null, (p) => (last = p), new AbortController().signal);
  await firstRun;
  await new Promise((r) => setTimeout(r, 20)); // anything the first run still does would happen here
  return { ...node, last: last as unknown as { error: string | null; steps: Record<string, string> }, afterAbort };
}

describe("a setup run replaced by the automatic retry", () => {
  it("fails late without dropping the new run's channel, asking for a seed or sending updates", async () => {
    const r = await replacedThenNew("fails");
    expect(r.last.error).toBeNull();
    expect(r.last.steps.ready).toBe("done");
    expect(r.channels.get("0xc2")?.state).toBe("ChannelReady");
    expect(r.calls.filter((c) => c.startsWith("abandon"))).toEqual([]);
    expect(api).not.toContain("POST /api/workers/me/funding/abandon");
    expect(api).not.toContain("POST /api/workers/me/seed");
    expect(r.afterAbort).toBe(0);
  });

  it("succeeds late and drops only the channel it opened itself, without asking for a signature", async () => {
    const r = await replacedThenNew("succeeds");
    expect(r.last.error).toBeNull();
    expect(r.last.steps.ready).toBe("done");
    expect(r.channels.get("0xc2")?.state).toBe("ChannelReady");
    expect(r.calls.filter((c) => c.startsWith("abandon"))).toEqual(["abandon 0xc1"]);
    expect(r.channels.has("0xc1")).toBe(false);
    expect(r.calls).not.toContain("submit 0xc1");
    expect(api.filter((a) => a === "POST /api/workers/me/funding/sign")).toHaveLength(1);
    expect(api).not.toContain("POST /api/workers/me/funding/abandon");
    expect(r.afterAbort).toBe(0);
  });

  it("replaced while the seed wallet signs: hands the signed transaction to the node and drops nothing", async () => {
    const node = sharedNode("fails");
    node.n.openFunded(C.nodePubkey, C.channelShannons, { codeHash: "0x", hashType: "type", args: "0x" }).catch(() => undefined); // the hanging one
    const ctl = new AbortController();
    onSign = () => ctl.abort();
    await expect(fundDirect(node.n, C, ctl.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(node.calls).toEqual(["openFunded 0xc1", "openFunded 0xc2", "submit 0xc2"]);
    expect(node.channels.get("0xc2")?.state).toBe("AwaitingChannelReady");
    expect(api).not.toContain("POST /api/workers/me/funding/abandon");
  });

  it("does not wait at all once the run is already replaced", async () => {
    const ctl = new AbortController();
    ctl.abort();
    const t = Date.now();
    await expect(pause(60_000, ctl.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(Date.now() - t).toBeLessThan(1000);
  });
});
