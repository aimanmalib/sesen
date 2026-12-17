import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beginTask, leaveTask, releaseTask, resumeTask, type TaskView } from "../apps/web/src/lib/task";
import type { WorkerNode } from "../apps/web/src/node/types";

// The browser side of one task (PRD 5.3) over a stand-in node and a stubbed fetch: what the node is told to do and
// which API calls follow. Frozen fixtures only.
const HASH = "0x" + "ab".repeat(32);
const C = { pollMs: 1, patienceMs: 200, expirySeconds: 300 };

function view(over: Partial<TaskView>): TaskView {
  return {
    id: 7, template: "t2", kind: "T2", status: "locked", held: true, paymentHash: HASH, amount: 2e8, expiresAt: 0,
    lockedAt: 1, decidedAt: null, paidAt: null, refundedAt: null, reason: null, items: [], ...over,
  };
}

function node(status: string | null) {
  const calls: string[] = [];
  let s = status;
  const n: WorkerNode = {
    start: vi.fn(), connect: vi.fn(), hasPeer: vi.fn(), channelWith: vi.fn(), openChannel: vi.fn(), holdInvoice: vi.fn(),
    invoiceStatus: async () => s,
    settle: async (_h, pre) => void (calls.push(`settle ${pre.slice(0, 6)}`), (s = "Paid")),
    cancel: async () => void (calls.push("cancel"), (s = "Cancelled")),
    balance: vi.fn(), withdraw: vi.fn(), openFunded: vi.fn(), submitFunding: vi.fn(), abandon: vi.fn(),
  };
  return { n, calls };
}

let api: { method: string; path: string }[] = [];
let reply: (path: string) => unknown;
beforeEach(() => {
  api = [];
  vi.stubGlobal("localStorage", { getItem: () => "tok", setItem: () => undefined, removeItem: () => undefined });
  vi.stubGlobal("fetch", async (path: string, init: { method: string }) => {
    api.push({ method: init.method, path });
    return { ok: true, status: 200, json: async () => reply(path) };
  });
});
afterEach(() => vi.unstubAllGlobals());
const signal = new AbortController().signal;

describe("releasing a decided task on the worker's node", () => {
  it("a pass settles with the preimage, then confirms until the platform shows it paid", async () => {
    const { n, calls } = node("Received");
    let confirms = 0;
    reply = () => (++confirms < 2 ? view({ status: "passed", held: true }) : view({ status: "passed", held: false, paidAt: 9, decidedAt: 5 }));
    const v = await releaseTask(n, C, view({ status: "passed", preimage: "0xcdcdcd" }), signal);
    expect(calls).toEqual(["settle 0xcdcd"]);
    expect(confirms).toBe(2);
    expect(v.paidAt).toBe(9);
  });

  it("dials Sesen's node again when it restarted between the settle and the payment (node kill test, ADR 0036)", async () => {
    // The settle is accepted on this node, but the invoice turns Paid only once the link to Sesen is back.
    let linked = false;
    let s = "Received";
    const order: string[] = [];
    const n = {
      invoiceStatus: async () => (s === "Settled" && linked ? "Paid" : s === "Settled" ? "Received" : s),
      settle: async () => void (order.push("settle"), (s = "Settled")),
      hasPeer: async () => linked,
      connect: async () => void (order.push("connect"), (linked = true)),
    } as unknown as WorkerNode;
    reply = () => view({ status: "passed", held: false, paidAt: 9 });
    const v = await releaseTask(n, { ...C, peer: { pubkey: "02aa", address: "/dns4/x" } }, view({ status: "passed", preimage: "0xcdcdcd" }), signal);
    expect(order).toEqual(["settle", "connect"]);
    expect(v.paidAt).toBe(9);
  });

  it("a failure cancels the invoice and never settles", async () => {
    const { n, calls } = node("Received");
    reply = () => view({ status: "failed", held: false, refundedAt: 3 });
    const v = await releaseTask(n, C, view({ status: "failed", reason: "gold_wrong" }), signal);
    expect(calls).toEqual(["cancel"]);
    expect(v.refundedAt).toBe(3);
  });

  it("a pass view that carries no preimage is never settled; the invoice is cancelled", async () => {
    const { n, calls } = node("Received");
    reply = () => view({ status: "passed", held: false });
    await expect(releaseTask(n, C, view({ status: "passed" }), signal)).resolves.toBeTruthy();
    expect(calls).toEqual(["cancel"]);
  });
});

describe("leaving and coming back", () => {
  it("leaving a locked task tells the platform, cancels, and confirms the refund", async () => {
    const { n, calls } = node("Received");
    reply = (p) => (p.endsWith("/abandon") ? view({ status: "abandoned", reason: "left" }) : view({ status: "abandoned", held: false }));
    await leaveTask(n, C, view({}), signal);
    expect(api.map((a) => a.path)).toEqual(["/api/tasks/7/abandon", "/api/tasks/7/confirm"]);
    expect(calls).toEqual(["cancel"]);
  });

  it("a task whose time ran out is given back the same way: the platform records the timeout, the invoice is cancelled", async () => {
    const { n, calls } = node("Received");
    reply = (p) => (p.endsWith("/abandon") ? view({ status: "expired", reason: "timeout" }) : view({ status: "expired", reason: "timeout", held: false }));
    const out = await leaveTask(n, C, view({}), signal);
    expect(api.map((a) => a.path)).toEqual(["/api/tasks/7/abandon", "/api/tasks/7/confirm"]);
    expect(calls).toEqual(["cancel"]);
    expect([out.status, out.reason]).toEqual(["expired", "timeout"]);
  });

  it("a reloaded page with nothing open does nothing", async () => {
    const { n, calls } = node(null);
    reply = () => ({ task: null });
    expect(await resumeTask(n, C, signal)).toBeNull();
    expect(calls).toEqual([]);
  });

  it("a reloaded page finishes a pass the tab closed before settling", async () => {
    const { n, calls } = node("Received");
    reply = (p) => (p === "/api/tasks/current" ? { task: view({ status: "passed", preimage: "0xcdcdcd" }) } : view({ status: "passed", held: false, paidAt: 2 }));
    const v = await resumeTask(n, C, signal);
    expect(calls).toEqual(["settle 0xcdcd"]);
    expect(v?.paidAt).toBe(2);
  });
});

describe("the link to Sesen's node before a task (ADR 0028)", () => {
  it("connects again when the link dropped, before asking for a task", async () => {
    const order: string[] = [];
    let linked = false;
    const n = {
      hasPeer: async () => linked,
      connect: async () => void (order.push("connect"), (linked = true)),
      holdInvoice: async () => (order.push("invoice"), "fibt1"),
      invoiceStatus: async () => "Received",
    } as unknown as WorkerNode;
    reply = (path) => (order.push(`api ${path}`), view({ status: path.endsWith("/invoice") ? "locked" : "requested" }));
    await beginTask(n, { ...C, peer: { pubkey: "02aa", address: "/dns4/x" } }, signal);
    expect(order.slice(0, 3)).toEqual(["connect", "api /api/tasks", "invoice"]);
  });

  it("asks for no task when the link cannot come back", async () => {
    const n = { hasPeer: async () => false, connect: async () => undefined } as unknown as WorkerNode;
    await expect(beginTask(n, { ...C, patienceMs: 5, peer: { pubkey: "02aa", address: "/dns4/x" } }, signal)).rejects.toThrow("peer_timeout");
    expect(api).toEqual([]);
  });

  it("dials again and sends the same invoice when Sesen finds no route, though the node still lists the peer", async () => {
    const order: string[] = [];
    const n = {
      hasPeer: async () => true,
      connect: async () => void order.push("connect"),
      holdInvoice: async () => "fibt1",
      invoiceStatus: async () => "Received",
    } as unknown as WorkerNode;
    let invoices = 0;
    vi.stubGlobal("fetch", async (path: string, init: { method: string }) => {
      api.push({ method: init.method, path });
      if (path.endsWith("/invoice") && ++invoices === 1) return { ok: false, status: 503, json: async () => ({ error: "worker_unreachable" }) };
      return { ok: true, status: 200, json: async () => view({ status: path.endsWith("/invoice") ? "locked" : "requested" }) };
    });
    const v = await beginTask(n, { ...C, peer: { pubkey: "02aa", address: "/dns4/x" } }, signal);
    expect(v.status).toBe("locked");
    expect(order).toEqual(["connect"]);
    expect(api.filter((a) => a.path.endsWith("/invoice"))).toHaveLength(2);
  });
});
