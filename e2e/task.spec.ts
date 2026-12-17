import { expect, test, type Page, type Route } from "@playwright/test";
import { expectFloor, watch } from "./helpers";

// One paid task on the stand-in Fiber node (SESEN_FAKE_NODE=1) with stubbed task endpoints that follow PRD 5.3:
// requested -> locked (after the invoice) -> passed with a preimage, or failed with a reason; confirm releases.
// Values are frozen fixtures, not owner data.
const HASH = "0x" + "ab".repeat(32);
const PREIMAGE = "0x" + "cd".repeat(32);
const SENTENCES = ["Saya dah submit report semalam", "Jom makan", "Kelas cancel esok", "Dia beli phone baru", "Hujan lebat tadi"];

type Outcome = "pass" | "fail";

/** Evidence screenshots when SESEN_EVIDENCE_DIR names a folder; tests never depend on them. */
const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/task-${test.info().project.name}-${name}.png`, fullPage: false });
};

/** `limitS`/`warnS` stand in for had_masa_tugasan_s/amaran_masa_tugasan_s so the clock runs out within the test. */
async function stubReadyWorker(page: Page, opts: { outcome: Outcome; reason?: string; leftOver?: boolean; limitS?: number; warnS?: number }) {
  const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const seen: { submitted?: { answers: { itemId: number; value: number[] }[] }; abandoned?: boolean } = {};
  let task: Record<string, unknown> | null = null;
  const base = () => ({
    id: 7,
    template: "t2-rojak",
    kind: "T2",
    paymentHash: HASH,
    amount: 200_000_000,
    expiresAt: Date.now() + (opts.limitS ?? 300) * 1000,
    lockedAt: null,
    decidedAt: null,
    paidAt: null,
    refundedAt: null,
    reason: null,
    held: false,
    items: SENTENCES.map((s, i) => ({ id: 100 + i, content: { tokens: s.split(" ") } })),
  });
  if (opts.leftOver) task = { ...base(), status: "locked", held: true, lockedAt: 1 };
  await page.route("**/api/config", async (route) => {
    const c = await (await route.fetch()).json();
    const time = opts.limitS ? { had_masa_tugasan_s: opts.limitS, amaran_masa_tugasan_s: opts.warnS } : {};
    await json(route, 200, { ...c, ...time, gerbang_jemputan: true, onboarding: { ...c.onboarding, semak_ms: 100, sabar_s: 30 }, tugasan: { semak_ms: 50, sabar_s: 10 } });
  });
  await page.route("**/api/workers/me", (route) =>
    json(route, 200, { pseudonym: "x", quizPassed: true, seed: { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }, channel: null }),
  );
  await page.route("**/api/workers/me/payments", (route) => json(route, 200, { payments: [], count: 0, totalShannons: 0 }));
  await page.route("**/api/workers/me/pilot", (route) => json(route, 200, { member: false, survey: "none", paidTasks: 0 }));
  await page.route("**/api/workers/me/seed", (route) => json(route, 200, { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }));
  await page.route("**/api/workers/me/funding", (route) => json(route, 200, { mode: "seed", reason: "seeded" }));
  await page.route("**/api/workers/me/channel", (route) => json(route, 200, { ready: true, state: "ChannelReady", channelId: "0xc4", fundingTxHash: "0x" + "fd".repeat(32) }));
  await page.route("**/api/tasks**", async (route) => {
    const url = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (url === "/api/tasks/current") return json(route, 200, { task: task && task.held ? task : null });
    if (url === "/api/tasks" && method === "POST") return json(route, 201, (task = { ...base(), status: "requested" }));
    if (url.endsWith("/invoice")) return json(route, 200, (task = { ...task, status: "locked", held: true, lockedAt: Date.now() }));
    if (url.endsWith("/submit")) {
      seen.submitted = route.request().postDataJSON();
      const pass = opts.outcome === "pass" && seen.submitted!.answers.length === SENTENCES.length;
      task = pass ? { ...task, status: "passed", decidedAt: Date.now(), preimage: PREIMAGE } : { ...task, status: "failed", decidedAt: Date.now(), reason: opts.reason ?? "incomplete" };
      return json(route, 200, task);
    }
    if (url.endsWith("/abandon")) {
      seen.abandoned = true;
      // As the server does: a task given back after its deadline expired, before it the worker left.
      const late = Date.now() >= (task as { expiresAt: number }).expiresAt;
      return json(route, 200, (task = { ...task, status: late ? "expired" : "abandoned", reason: late ? "timeout" : "left" }));
    }
    if (url.endsWith("/confirm")) {
      const t = task as { status: string; decidedAt: number };
      task = t.status === "passed" ? { ...t, held: false, paidAt: t.decidedAt + 812 } : { ...t, held: false, refundedAt: Date.now() };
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

test("a paid task: locked for you with the hash, five judgments, then PAID with the settle time", async ({ page }) => {
  const seen = await stubReadyWorker(page, { outcome: "pass" });
  // Watch from the settled page on: the setup reload itself cancels the first page's requests.
  const w = watch(page);
  await page.getByRole("button", { name: /start a paid task/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /LOCKED FOR YOU: 2 CKB/ })).toBeVisible();
  await expect(page.locator(".job-hash")).toContainText("0xabababab");
  await page.getByRole("button", { name: "submit", exact: true }).click();
  await expect(page.getByRole("button", { name: "submit", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expectFloor(page);
  for (let i = 0; i < SENTENCES.length - 1; i++) await page.getByRole("button", { name: /next sentence/i }).click();
  await page.getByRole("button", { name: /send answers/i }).click();
  await expect(page.locator(".job-stamp")).toHaveText("PAID");
  await expect(page.getByText(/812 ms after the check passed/)).toBeVisible();
  await page.locator(".job").scrollIntoViewIfNeeded();
  await evidence(page, "paid");
  expect(seen.submitted?.answers[0]).toMatchObject({ itemId: 100, value: [2] });
  expect(seen.submitted?.answers.map((a) => a.itemId)).toEqual([100, 101, 102, 103, 104]);
  await expectFloor(page);
  w.expectClean();
});

test("show me a failed check: the real check refuses, the lock is cancelled and nothing moved", async ({ page }) => {
  await stubReadyWorker(page, { outcome: "fail" });
  await page.getByRole("button", { name: /start a paid task/i }).click();
  await page.getByRole("button", { name: /show me a failed check/i }).click();
  await expect(page.locator(".job-stamp")).toHaveText("Nothing moved");
  await expect(page.getByText(/not every sentence was answered/)).toBeVisible();
  await expect(page.getByText(/went back to the requester/)).toBeVisible();
});

test("a wrong check sentence: the reason, why the sentence is not shown, and a reading tip for this kind", async ({ page }) => {
  await stubReadyWorker(page, { outcome: "fail", reason: "gold_wrong" });
  await page.getByRole("button", { name: /start a paid task/i }).click();
  for (let i = 0; i < SENTENCES.length; i++) {
    await page.getByRole("button", { name: i < SENTENCES.length - 1 ? /next sentence/i : /send answers/i }).click();
  }
  await expect(page.locator(".job-stamp")).toHaveText("Nothing moved");
  await expect(page.getByText(/check sentence with known English words was answered wrongly/)).toBeVisible();
  const hint = page.getByTestId("gold-hint");
  await expect(hint).toContainText("Sesen does not show which sentence was the check");
  await expect(hint).toContainText("tap every English word, including short or easy-to-miss ones");
  // The hint names no sentence of the task.
  for (const s of SENTENCES) await expect(hint).not.toContainText(s);
  await page.locator(".job").scrollIntoViewIfNeeded();
  await evidence(page, "gold-hint");
  await expectFloor(page);
});

test("a task left open by a closed tab is cancelled on the next visit", async ({ page }) => {
  const seen = await stubReadyWorker(page, { outcome: "pass", leftOver: true });
  await expect(page.locator(".job-stamp")).toHaveText("Nothing moved");
  await expect(page.getByText(/you left the task/)).toBeVisible();
  expect(seen.abandoned).toBe(true);
});

test("time running out: a warning before the end, then the time ran out (not left) and nothing moved", async ({ page }) => {
  const seen = await stubReadyWorker(page, { outcome: "pass", limitS: 6, warnS: 3 });
  await page.getByRole("button", { name: /start a paid task/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /LOCKED FOR YOU/ })).toBeVisible();
  await expect(page.locator(".job-warn")).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: /3 seconds or less to go/ })).toBeVisible({ timeout: 6_000 });
  await evidence(page, "time-warning");
  await expect(page.locator(".job-stamp")).toHaveText("Nothing moved", { timeout: 10_000 });
  await expect(page.getByText(/the time for the task ran out/)).toBeVisible();
  await expect(page.getByText(/you left the task/)).toHaveCount(0);
  expect(seen.abandoned).toBe(true);
});

test("the task card fits a 320 px screen in Malay", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => localStorage.setItem("sesen.lang", "ms"));
  await stubReadyWorker(page, { outcome: "pass" });
  await page.getByRole("button", { name: /mulakan tugasan berbayar/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /DIKUNCI UNTUK ANDA/ })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expectFloor(page);
  await page.locator(".job").scrollIntoViewIfNeeded();
  await evidence(page, "locked-320-ms");
});
