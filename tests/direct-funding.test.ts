import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialProgress, runOnboarding, type OnboardConfig, type Progress } from "../apps/web/src/lib/onboard";
import type { NodeChannel, WorkerNode } from "../apps/web/src/node/types";

// Worker onboarding in the browser with direct channel funding (PRD 3.4 S2, ADR 0015), over a stand-in node and a
// stubbed fetch: which node calls and API calls happen, and when the flow falls back to the separate seed.
const FUNDING_TX = "0x" + "fd".repeat(32);
const SEED_TX = "0x" + "5e".repeat(32);
const LOCK = { code_hash: "0x" + "9b".repeat(32), hash_type: "type", args: "0x" + "5e".repeat(20) };
const C: OnboardConfig = { ckbRpcUrl: "https://x", nodePubkey: "02aa", nodeAddress: "/dns4/x", channelShannons: 101n * 10n ** 8n, pollMs: 1, patienceMs: 500, nodePatienceMs: 500, direct: true };

function stubNode(opts: { failOpen?: boolean; failSubmit?: boolean } = {}) {
  const calls: string[] = [];
  let channel: NodeChannel | null = null;
  const n: WorkerNode = {
    start: async () => ({ pubkey: "03bb", fundingLock: { codeHash: "0x" + "9b".repeat(32), hashType: "type", args: "0x" + "c7".repeat(20) } }),
    connect: async () => void calls.push("connect"),
    hasPeer: async () => calls.includes("connect"),
    channelWith: async () => (channel && channel.state !== "ChannelReady" ? (channel = { ...channel, state: "ChannelReady" }) : channel),
    openChannel: async () => {
      calls.push("openChannel");
      channel = { channelId: "0xc4", state: "AwaitingChannelReady", fundingTxHash: "0x" + "cc".repeat(32) };
    },
    openFunded: async (_p, shannons, lock) => {
      calls.push(`openFunded ${shannons} ${lock.args.slice(0, 6)}`);
      if (opts.failOpen) throw new Error("peer refused");
      return { channelId: "0xc4", unsignedTx: { inputs: [] } };
    },
    submitFunding: async (_id, tx) => {
      calls.push(`submit ${JSON.stringify(tx)}`);
      if (opts.failSubmit) throw new Error("rpc down");
      channel = { channelId: "0xc4", state: "AwaitingChannelReady", fundingTxHash: FUNDING_TX };
    },
    abandon: async () => void (calls.push("abandon"), (channel = null)),
    holdInvoice: vi.fn(), invoiceStatus: vi.fn(), settle: vi.fn(), cancel: vi.fn(), balance: vi.fn(), withdraw: vi.fn(),
  };
  return { n, calls };
}

let api: string[] = [];
let offer: { status: number; body: unknown };
beforeEach(() => {
  api = [];
  offer = { status: 200, body: { mode: "direct", fundingLock: LOCK, fundingCkb: 101 } };
  vi.stubGlobal("localStorage", { getItem: () => "tok", setItem: () => undefined, removeItem: () => undefined });
  vi.stubGlobal("fetch", async (path: string, init: { method: string }) => {
    api.push(`${init.method} ${path}`);
    const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
    if (path === "/api/workers/me/funding") return reply(offer.status, offer.body);
    if (path === "/api/workers/me/funding/sign") return reply(200, { txHash: FUNDING_TX, signedTx: { inputs: [], witnesses: ["0x01"] } });
    if (path === "/api/workers/me/funding/abandon") return reply(200, { status: "failed" });
    if (path === "/api/workers/me/seed") return reply(200, { status: "confirmed", txHash: SEED_TX });
    if (path === "/api/workers/me/channel") return reply(200, { ready: true, fundingTxHash: FUNDING_TX });
    return reply(404, { error: "not_found" });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function run(n: WorkerNode, c = C): Promise<Progress> {
  let last = initialProgress();
  await runOnboarding(n, c, null, (p) => (last = p), new AbortController().signal);
  return last;
}

describe("direct channel funding in the browser (S2)", () => {
  it("opens the channel from the seed wallet's lock, submits the signed transaction and shows one transaction for both steps", async () => {
    const { n, calls } = stubNode();
    const p = await run(n);
    expect(p.error).toBeNull();
    expect(p).toMatchObject({ mode: "direct", seedTx: FUNDING_TX, fundingTx: FUNDING_TX });
    expect(p.steps).toEqual({ node: "done", seed: "done", channel: "done", ready: "done" });
    expect(calls).toEqual(["connect", `openFunded ${C.channelShannons} 0x5e5e`, 'submit {"inputs":[],"witnesses":["0x01"]}']);
    expect(api).not.toContain("POST /api/workers/me/seed");
  });

  it("uses the separate seed when the platform gives the turn to someone else", async () => {
    offer.body = { mode: "seed", reason: "busy" };
    const { n, calls } = stubNode();
    const p = await run(n);
    expect(p).toMatchObject({ mode: "seed", seedTx: SEED_TX, error: null });
    expect(calls).toEqual(["connect", "openChannel"]);
  });

  it("falls back to the separate seed after the node fails to open, dropping the half-open channel", async () => {
    const { n, calls } = stubNode({ failOpen: true });
    const p = await run(n);
    expect(p).toMatchObject({ mode: "seed", error: null });
    expect(calls.slice(1)).toEqual([`openFunded ${C.channelShannons} 0x5e5e`, "abandon", "openChannel"]);
    expect(api).not.toContain("POST /api/workers/me/funding/abandon");
  });

  it("gives a signed transaction back when the node cannot broadcast it, then uses the separate seed", async () => {
    const { n, calls } = stubNode({ failSubmit: true });
    const p = await run(n);
    expect(p).toMatchObject({ mode: "seed", error: null });
    expect(calls).toContain("abandon");
    expect(api).toContain("POST /api/workers/me/funding/abandon");
    expect(api.indexOf("POST /api/workers/me/funding/abandon")).toBeLessThan(api.indexOf("POST /api/workers/me/seed"));
  });

  it("shows a pause instead of falling back, and never asks when dana_luar is off", async () => {
    offer = { status: 503, body: { error: "paused" } };
    const paused = await run(stubNode().n);
    expect(paused.error).toBe("paused");
    expect(api).not.toContain("POST /api/workers/me/seed");

    api = [];
    const off = await run(stubNode().n, { ...C, direct: false });
    expect(off).toMatchObject({ mode: "seed", error: null });
    expect(api).not.toContain("POST /api/workers/me/funding");
  });
});
