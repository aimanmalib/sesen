import { describe, expect, it } from "vitest";
import { routesOf } from "../src/app.js";
import { answersFor, GOLD, harness, lockedTask, newWorker, type Harness, type TaskJson } from "./support/fixture.js";

/**
 * PRD 6.2 / 6.4: the preimage never leaves through the API before a task has passed. This walks EVERY registered
 * route (read from the app, so a new route is covered automatically) in every non-passed state and checks no
 * response carries the preimage or a gold answer. A positive control proves the check can see a preimage.
 */
/** Calls every route with several payloads; after EACH response, checks it against every task not passed at that moment. */
async function hitEveryRoute(h: Harness, auth: Record<string, string>, taskId: number): Promise<number> {
  let calls = 0;
  for (const r of routesOf(h.app)) {
    if (r.method === "HEAD" || r.method === "OPTIONS") continue;
    const url = r.url.replace(":id", String(taskId)).replace("*", "x");
    const payloads: (Record<string, unknown> | undefined)[] =
      r.method === "GET" ? [undefined] : [{}, { invoice: "junk" }, { answers: [] }, { pseudonym: "x", nodePubkey: "02" + "ff".repeat(32) }];
    for (const payload of payloads) {
      const res = await h.app.inject({ method: r.method as "GET" | "POST", url, headers: auth, ...(payload ? { payload } : {}) });
      expectNoLeak(h, `${r.method} ${url} ${res.statusCode} ${JSON.stringify(res.headers)} ${res.body}`);
      calls += 1;
    }
  }
  return calls;
}

function expectNoLeak(h: Harness, text: string): void {
  const hidden = h.db.prepare("select preimage from tasks where status <> 'passed'").all() as { preimage: string }[];
  for (const { preimage } of hidden) expect(text.includes(preimage.replace(/^0x/, "")), text.slice(0, 120)).toBe(false);
  expect(text.includes(JSON.stringify(GOLD.tokens)), text.slice(0, 120)).toBe(false);
}

function preimageOf(h: Harness, taskId: number): string {
  return (h.db.prepare("select preimage from tasks where id = ?").get(taskId) as { preimage: string }).preimage;
}

describe("no preimage before pass, on every API route", () => {
  it("the route list covers the task API", async () => {
    const h = await harness();
    const urls = routesOf(h.app).map((r) => `${r.method} ${r.url}`);
    for (const u of ["POST /api/tasks", "GET /api/tasks/:id", "POST /api/tasks/:id/invoice", "POST /api/tasks/:id/submit", "POST /api/tasks/:id/abandon", "POST /api/tasks/:id/confirm"]) {
      expect(urls).toContain(u);
    }
  });

  const states: [string, (h: Harness, w: Awaited<ReturnType<typeof newWorker>>) => Promise<number>][] = [
    ["requested", async (h, w) => ((await h.app.inject({ method: "POST", url: "/api/tasks", headers: w.auth })).json() as TaskJson).id],
    ["locked", async (h, w) => (await lockedTask(h, w)).id],
    ["failed", async (h, w) => {
      const t = await lockedTask(h, w);
      h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
      await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: w.auth, payload: { answers: answersFor(t, false) } });
      return t.id;
    }],
    ["abandoned", async (h, w) => {
      const t = await lockedTask(h, w);
      await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/abandon`, headers: w.auth });
      return t.id;
    }],
    ["expired", async (h, w) => {
      const t = await lockedTask(h, w);
      h.clock.advance(h.config.had_masa_tugasan_s + 1);
      return t.id;
    }],
  ];
  for (const [state, make] of states) {
    it(`a task in state ${state} never exposes its preimage, on any route, nor in the audit log`, async () => {
      const h = await harness({}, { ordinary: 30, gold: 3 });
      const w = await newWorker(h.app);
      const id = await make(h, w);
      const status = (h.db.prepare("select status from tasks where id = ?").get(id) as { status: string }).status;
      expect(status === state || (state === "expired" && status === "locked")).toBe(true);
      expect(await hitEveryRoute(h, w.auth, id)).toBeGreaterThan(20);
      const events = (h.db.prepare("select data from events").all() as { data: string }[]).map((r) => r.data).join("\n");
      expectNoLeak(h, events);
      expect(events.includes(preimageOf(h, id).replace(/^0x/, ""))).toBe(false);
    });
  }

  it("positive control: once passed, the submit response and the task view carry the preimage", async () => {
    const h = await harness();
    const w = await newWorker(h.app);
    const t = await lockedTask(h, w);
    h.clock.advance(h.config.masa_minimum_tugasan_s + 1);
    const res = await h.app.inject({ method: "POST", url: `/api/tasks/${t.id}/submit`, headers: w.auth, payload: { answers: answersFor(t) } });
    expect(res.body).toContain(preimageOf(h, t.id).replace(/^0x/, ""));
    expect((await h.app.inject({ url: `/api/tasks/${t.id}`, headers: w.auth })).body).toContain(preimageOf(h, t.id));
  });
});
