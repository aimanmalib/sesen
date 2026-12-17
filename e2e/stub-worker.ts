import { expect, type Page, type Route } from "@playwright/test";

// A worker with a ready node, on the stand-in Fiber node (SESEN_FAKE_NODE=1) with stubbed API endpoints. Values are
// frozen fixtures, not owner data. Shared by the wallet specs and the judge path.
export const HASH = "0x" + "ab".repeat(32);
export const PREIMAGE = "0x" + "cd".repeat(32);
export const PUBKEY = "03" + "5e".repeat(32);
export const PAIRS = [1, 2, 3, 4, 5].map((n) => ({ en: `English sentence ${n}`, a: `Ayat pertama ${n}`, b: `Ayat kedua ${n}` }));
export const INTENTS = ["harga", "aduan", "tempahan", "sokongan", "lain"];
export interface Seen {
  practice?: unknown[];
  requestedKind?: string;
  submitted?: { itemId: number; value: unknown }[];
  /** Payments the stub has settled, newest first (the wallet history and the proof wall read them). */
  paid: Record<string, unknown>[];
}

/** `ownPilot`: the spec stubs /api/workers/me/pilot itself; otherwise the worker is outside the pilot. `config`: values laid over /api/config. */
export async function stubWorker(page: Page, opts: { practised: string[]; ownPilot?: boolean; config?: Record<string, unknown> }) {
  const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const paid: Record<string, unknown>[] = [];
  const seen: Seen = { paid };
  const skills = new Set(opts.practised);
  let task: Record<string, unknown> | null = null;
  const items = (kind: string) =>
    kind === "T1" ? PAIRS.map((p, i) => ({ id: 200 + i, content: p })) : [1, 2, 3, 4, 5].map((n) => ({ id: 300 + n, content: { teks: `Mesej pelanggan ${n}`, niat: INTENTS } }));
  await page.route("**/api/config", async (route) => {
    const c = await (await route.fetch()).json();
    await json(route, 200, { ...c, ...opts.config, gerbang_jemputan: true, onboarding: { ...c.onboarding, semak_ms: 100, sabar_s: 30 }, tugasan: { semak_ms: 50, sabar_s: 10 } });
  });
  await page.route("**/api/workers/me", (route) =>
    json(route, 200, { pseudonym: "x", nodePubkey: PUBKEY, quizPassed: true, skills: [...skills], seed: { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }, channel: null }),
  );
  if (!opts.ownPilot) await page.route("**/api/workers/me/pilot", (route) => json(route, 200, { member: false, survey: "none", paidTasks: 0 }));
  await page.route("**/api/workers/me/seed", (route) => json(route, 200, { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }));
  await page.route("**/api/workers/me/funding", (route) => json(route, 200, { mode: "seed", reason: "seeded" }));
  await page.route("**/api/workers/me/channel", (route) => json(route, 200, { ready: true, state: "ChannelReady", channelId: "0xc4", fundingTxHash: "0x" + "fd".repeat(32) }));
  await page.route("**/api/workers/me/payments", (route) => json(route, 200, { payments: paid, count: paid.length, totalShannons: paid.length * 2e8 }));
  await page.route("**/api/practice/*", (route) => {
    const kind = new URL(route.request().url()).pathname.split("/").pop() as string;
    if (route.request().method() === "GET") return json(route, 200, { kind, items: items(kind).slice(0, 4) });
    seen.practice = (route.request().postDataJSON() as { answers: unknown[] }).answers;
    const right = seen.practice.map((a) => a === "a");
    const score = right.filter(Boolean).length;
    if (score >= 3) skills.add(kind);
    return json(route, 200, { kind, score, total: 4, passed: score >= 3, right });
  });
  await page.route("**/api/tasks**", async (route) => {
    const url = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (url === "/api/tasks/current") return json(route, 200, { task: null });
    if (url === "/api/tasks" && method === "POST") {
      const kind = (route.request().postDataJSON() as { kind?: string } | null)?.kind ?? "T2";
      seen.requestedKind = kind;
      if (!skills.has(kind)) return json(route, 403, { error: "practice_required", kind });
      task = { id: 9, template: "t", kind, status: "requested", held: false, paymentHash: HASH, amount: 2e8, expiresAt: Date.now() + 3e5, lockedAt: null, decidedAt: null, paidAt: null, refundedAt: null, reason: null, items: items(kind) };
      return json(route, 201, task);
    }
    if (url.endsWith("/invoice")) return json(route, 200, (task = { ...task, status: "locked", held: true, lockedAt: Date.now() }));
    if (url.endsWith("/submit")) {
      seen.submitted = (route.request().postDataJSON() as { answers: { itemId: number; value: unknown }[] }).answers;
      // No answers at all ("Show me a failed check" before the first one): the check refuses, as the real one does.
      if (seen.submitted.length === 0) return json(route, 200, (task = { ...task, status: "failed", decidedAt: Date.now(), reason: "incomplete" }));
      return json(route, 200, (task = { ...task, status: "passed", decidedAt: Date.now(), preimage: PREIMAGE }));
    }
    if (url.endsWith("/confirm")) {
      if ((task as { status: string }).status === "failed") return json(route, 200, (task = { ...task, held: false, refundedAt: Date.now() }));
      const t = task as { decidedAt: number; kind: string };
      task = { ...t, held: false, paidAt: t.decidedAt + 640 };
      paid.unshift({ taskId: 9, kind: t.kind, amount: 2e8, paymentHash: HASH, lockedAt: 1, decidedAt: t.decidedAt, paidAt: t.decidedAt + 640 });
      return json(route, 200, task);
    }
    return json(route, 200, task);
  });
  await page.goto("/work");
  await page.evaluate(() => localStorage.setItem("sesen.session", "t-test"));
  await page.reload();
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  return seen;
}
