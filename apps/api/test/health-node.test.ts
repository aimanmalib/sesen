import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { openDb } from "../src/db.js";
import type { NodeSummary } from "../src/fiber.js";
import { cachedNodeStatus } from "../src/node-status.js";
import { Clock, TEST_CONFIG } from "./support/fixture.js";
import { MockFiber } from "./support/mock-fiber.js";

/** A stand-in node that answers node_info with `info`, or throws when `info` is null (killed, not started yet). */
class NodeStub extends MockFiber {
  calls = 0;
  constructor(public info: NodeSummary | null) {
    super();
  }
  async nodeInfo(): Promise<NodeSummary> {
    this.calls++;
    if (!this.info) throw new Error("connect ECONNREFUSED");
    return this.info;
  }
}

const UP: NodeSummary = { version: "0.10.1", channelCount: 104, peersCount: 3 };
const health = async (fiber: MockFiber | undefined, now?: () => number) => {
  const app = await buildApp({ config: TEST_CONFIG, db: openDb(":memory:"), webDist: "/nonexistent", fiber, ...(now ? { now } : {}) });
  const res = await app.inject({ url: "/api/health" });
  await app.close();
  return res;
};

describe("GET /api/health node status", () => {
  it("reports a running node: reachable, version, channel and peer counts, time of the reading", async () => {
    const res = await health(new NodeStub(UP));
    expect(res.statusCode).toBe(200);
    const body = res.json() as { ok: boolean; node: Record<string, unknown> };
    expect(body.ok).toBe(true);
    expect(body.node).toMatchObject({ reachable: true, version: "0.10.1", channels: 104, peers: 3 });
    expect(Date.parse(String(body.node.checkedAt))).not.toBeNaN();
    // Public: nothing but these five fields (no balance, address or key).
    expect(Object.keys(body.node).sort()).toEqual(["channels", "checkedAt", "peers", "reachable", "version"]);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("keeps the app healthy when the node is down and says the node is not reachable", async () => {
    for (const fiber of [new NodeStub(null), undefined]) {
      const res = await health(fiber);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ ok: true, node: { reachable: false, version: null, channels: null, peers: null } });
    }
  });

  it("asks the node at most once per pantau.nod_status_cache_s and shares one request between callers", async () => {
    const clock = new Clock();
    const stub = new NodeStub(UP);
    const read = cachedNodeStatus(stub, TEST_CONFIG.pantau.nod_status_cache_s, clock.now);
    await Promise.all([read(), read(), read()]);
    expect(stub.calls).toBe(1);
    stub.info = null;
    clock.advance(TEST_CONFIG.pantau.nod_status_cache_s - 0.001);
    expect((await read()).reachable).toBe(true);
    expect(stub.calls).toBe(1);
    clock.advance(0.001);
    expect((await read()).reachable).toBe(false);
    expect(stub.calls).toBe(2);
  });
});
