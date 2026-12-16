import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const state = mkdtempSync(join(tmpdir(), "node-watch-"));
afterAll(() => rmSync(state, { recursive: true, force: true }));

/** scripts/node-watch.sh with readings given, so no Docker and nothing restarted (NODE_WATCH_DRY). */
function run(env: Record<string, string>): { out: string; code: number } {
  try {
    const out = execFileSync("bash", ["scripts/node-watch.sh"], { env: { ...process.env, NODE_WATCH_DRY: "1", NODE_WATCH_STATE: state, ...env }, encoding: "utf8" });
    return { out: out.trim(), code: 0 };
  } catch (e) {
    const err = e as { stdout: string; status: number };
    return { out: err.stdout.trim(), code: err.status };
  }
}

describe("node watch (config pantau.nod_*)", () => {
  it("says OK under the alert level", () => {
    expect(run({ NODE_WATCH_MEM_PCT: "40", NODE_WATCH_RPC: "ok peers=5" })).toEqual({ out: "OK memory 40% of limit, rpc ok peers=5", code: 0 });
  });
  it("alerts between the alert and restart levels, without a restart", () => {
    const r = run({ NODE_WATCH_MEM_PCT: "85", NODE_WATCH_RPC: "ok peers=5" });
    expect([r.out.startsWith("ALERT"), r.code]).toEqual([true, 1]);
  });
  it("restarts when memory reaches the restart level", () => {
    const r = run({ NODE_WATCH_MEM_PCT: "95", NODE_WATCH_RPC: "ok peers=3" });
    expect(r.out).toMatch(/^RESTARTED \(dry\) .*memory at 95%/);
    expect(r.code).toBe(1);
  });
  it("restarts when the node does not answer, whatever its memory", () => {
    expect(run({ NODE_WATCH_MEM_PCT: "10", NODE_WATCH_RPC: "fail" }).out).toMatch(/^RESTARTED \(dry\) .*no answer/);
  });
  it("alerts when memory cannot be read", () => {
    expect(run({ NODE_WATCH_MEM_PCT: "-1", NODE_WATCH_RPC: "ok peers=5" }).out).toMatch(/^ALERT .*memory reading failed/);
  });
  it("restarts after no peers in two checks in a row, not after one", () => {
    rmSync(join(state, "node-watch.no-peers"), { force: true });
    expect(run({ NODE_WATCH_MEM_PCT: "10", NODE_WATCH_RPC: "ok peers=0" }).code).toBe(0);
    writeFileSync(join(state, "node-watch.no-peers"), "");
    expect(run({ NODE_WATCH_MEM_PCT: "10", NODE_WATCH_RPC: "ok peers=0" }).out).toMatch(/^RESTARTED \(dry\) .*no peers in two checks/);
  });
});
