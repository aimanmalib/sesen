import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { en, expectFloor, watch } from "./helpers";
import { HASH, INTENTS, PREIMAGE, PUBKEY } from "./stub-worker";

// The requester loop a judge closes in one browser (JR2b): sample sentences -> Launch -> worker link -> two tasks ->
// the answers in the table and in the downloaded file. The workspace, the batch and the link are the real API on its
// in-memory database. This server has no platform Fiber node, so the worker tab's task endpoints are stubbed: the stub
// serves the batch's own sentences and records each request body, and the requester tab's results and export answer
// with the answers that tab really sent. The same loop on the real database is apps/api/test/batch-results.test.ts.
const R = en.request;
const T3 = en.task.kinds.T3;

interface Vote {
  itemId: number;
  value: unknown;
}

/** Evidence screenshots when SESEN_EVIDENCE_DIR names a folder; tests never depend on them. */
const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/batch-link-${test.info().project.name}-${name}.png`, fullPage: true });
};

const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

/** A worker tab whose node is ready; tasks come from `sentences` in order, four per task plus one check item. */
async function stubWorkerTab(page: Page, sentences: string[]) {
  const asked: Record<string, unknown>[] = [];
  const votes: Vote[] = [];
  let next = 0;
  let task: Record<string, unknown> | null = null;
  await page.route("**/api/config", async (route) => {
    const c = await (await route.fetch()).json();
    await json(route, 200, { ...c, gerbang_jemputan: true, onboarding: { ...c.onboarding, semak_ms: 100, sabar_s: 30 }, tugasan: { semak_ms: 50, sabar_s: 10 } });
  });
  const seed = { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" };
  await page.route("**/api/workers/me", (route) => json(route, 200, { pseudonym: "x", nodePubkey: PUBKEY, quizPassed: true, skills: ["T3"], seed, channel: null }));
  await page.route("**/api/workers/me/pilot", (route) => json(route, 200, { member: false, survey: "none", paidTasks: 0 }));
  await page.route("**/api/workers/me/seed", (route) => json(route, 200, seed));
  await page.route("**/api/workers/me/funding", (route) => json(route, 200, { mode: "seed", reason: "seeded" }));
  await page.route("**/api/workers/me/channel", (route) => json(route, 200, { ready: true, state: "ChannelReady", channelId: "0xc4", fundingTxHash: "0x" + "fd".repeat(32) }));
  await page.route("**/api/workers/me/payments", (route) => json(route, 200, { payments: [], count: 0, totalShannons: 0 }));
  await page.route("**/api/tasks**", async (route) => {
    const url = new URL(route.request().url()).pathname;
    if (url === "/api/tasks/current") return json(route, 200, { task: null });
    if (url === "/api/tasks" && route.request().method() === "POST") {
      asked.push((route.request().postDataJSON() as Record<string, unknown> | null) ?? {});
      const mine = sentences.slice(next, next + 4).map((teks, i) => ({ id: 500 + next + i, content: { teks, niat: INTENTS } }));
      next += mine.length;
      const items = [...mine, { id: 999, content: { teks: "Check item", niat: INTENTS } }];
      task = { id: 40 + asked.length, template: "t3-niat", kind: "T3", status: "requested", held: false, paymentHash: HASH, amount: 2e8, expiresAt: Date.now() + 3e5, lockedAt: null, decidedAt: null, paidAt: null, refundedAt: null, reason: null, items };
      return json(route, 201, task);
    }
    if (url.endsWith("/invoice")) return json(route, 200, (task = { ...task, status: "locked", held: true, lockedAt: Date.now() }));
    if (url.endsWith("/submit")) {
      const answers = (route.request().postDataJSON() as { answers: Vote[] }).answers;
      votes.push(...answers.filter((a) => a.itemId !== 999));
      return json(route, 200, (task = { ...task, status: "passed", decidedAt: Date.now(), preimage: PREIMAGE }));
    }
    if (url.endsWith("/confirm")) return json(route, 200, (task = { ...task, held: false, paidAt: Date.now() }));
    return json(route, 200, task);
  });
  return { asked, votes };
}

/** One task in the worker tab: every message is a complaint. */
async function doTask(page: Page, start: RegExp) {
  await page.getByRole("button", { name: start }).click();
  await expect(page.getByRole("status").filter({ hasText: /LOCKED FOR YOU/ })).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: en.task.t3.intents.aduan }).click();
    await page.getByRole("button", { name: i < 4 ? en.task.next : en.task.send }).click();
  }
  await expect(page.locator(".job-stamp")).toHaveText(en.task.paid);
}

test("a judge loads sample sentences, launches, opens the worker link, does two tasks and sees 8 of 8 answers in the table and the file", async ({ page, context }) => {
  test.setTimeout(150_000);
  const seen = watch(page);
  await page.goto("/request");
  await page.getByLabel(R.name).fill("Judge lab");
  await page.getByRole("button", { name: R.create }).click();
  await page.getByRole("button", { name: /DEMO/ }).click();
  await expect(page.getByRole("status")).toHaveText(R.fund.notices.demoAdded);

  await page.getByRole("radio", { name: T3 }).click();
  await page.getByRole("button", { name: /^Load \d+ sample sentences$/ }).click();
  const sentences = (await page.getByLabel(R.form.items).inputValue()).split("\n");
  expect(sentences).toHaveLength(8);
  await expect(page.getByLabel(R.form.redundancy)).toHaveValue("1");
  await expect(page.getByLabel(R.form.name)).toHaveValue(R.form.sampleName.replace("{kind}", T3));
  await expect(page.locator(".req-preview")).toContainText("8 items × 1 worker = 2 tasks");
  await page.getByRole("button", { name: R.form.create }).click();

  const row = page.locator(".req-batch").first();
  await expect(row).toContainText("1 worker per item");
  await row.getByRole("button", { name: R.launch }).click();
  await expect(row.locator(".req-status")).toHaveText(R.status.running);
  const link = (await row.locator(".req-share .req-link-text").textContent()) ?? "";
  const batch = Number(/\/work\?batch=(\d+)&kind=T3$/.exec(link)?.[1]);
  expect(batch).toBeGreaterThan(0);
  await expectFloor(page);

  // The worker tab: the link opens before setup; setup ends on /work without the query, and the batch still holds.
  const worker = await context.newPage();
  const tab = await stubWorkerTab(worker, sentences);
  await worker.goto(link);
  await worker.evaluate(() => localStorage.setItem("sesen.session", "t-test"));
  await worker.goto("/work");
  await expect(worker.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  await expect(worker.getByRole("radio", { name: T3 })).toHaveAttribute("aria-checked", "true");
  await expect(worker.getByText(en.task.fromBatch)).toBeVisible();
  await evidence(worker, "worker-from-link");
  await doTask(worker, new RegExp(en.task.start, "i"));
  await doTask(worker, new RegExp(en.task.again, "i"));
  expect(tab.asked).toEqual([
    { kind: "T3", batch },
    { kind: "T3", batch },
  ]);
  expect(tab.votes).toHaveLength(8);
  await worker.close();

  // Back in the requester tab: results and export answer with what the worker tab sent (see the note at the top).
  const items = sentences.map((teks, i) => ({ itemId: 500 + i, content: { teks, niat: INTENTS }, votes: [{ worker: 1, value: tab.votes[i]?.value, scripted: false }], majority: tab.votes[i]?.value, agreement: 1 }));
  await page.route(`**/api/requester/batches/${batch}/results`, (route) => json(route, 200, { items }));
  await page.route(`**/api/requester/batches/${batch}/export?format=jsonl`, (route) =>
    route.fulfill({ status: 200, contentType: "application/x-ndjson", body: items.map((r) => JSON.stringify({ item_id: r.itemId, content: r.content, votes: r.votes.map(({ worker, value }) => ({ worker, value })), majority: r.majority, agreement: r.agreement })).join("\n") + "\n" }),
  );
  await row.getByRole("button", { name: R.results.show }).click();
  await expect(row.locator(".req-results")).toContainText(R.results.summary.replace("{answered}", "8").replace("{total}", "8"));
  const rows = row.locator(".req-table tbody tr");
  await expect(rows).toHaveCount(8);
  for (let i = 0; i < 8; i++) {
    await expect(rows.nth(i).locator("th")).toHaveText(sentences[i] as string);
    await expect(rows.nth(i)).toContainText(en.task.t3.intents.aduan);
  }
  await expectFloor(page);
  await evidence(page, "answers");
  const [download] = await Promise.all([page.waitForEvent("download"), row.getByRole("button", { name: R.exportJsonl }).click()]);
  const file = readFileSync((await download.path()) as string, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { content: { teks: string }; votes: { value: unknown }[] });
  expect(file.map((r) => r.content.teks)).toEqual(sentences);
  expect(file.every((r) => r.votes.length === 1 && r.votes[0]?.value === "aduan")).toBe(true);
  await page.setViewportSize({ width: 320, height: 800 });
  await expectFloor(page);
  await evidence(page, "answers-320");
  seen.expectClean();
});

test("scripted answers are marked in the table, and a phone at 320 px reads each item as a stack", async ({ page }) => {
  await page.goto("/request");
  await page.getByLabel(R.name).fill("Lab");
  await page.getByRole("button", { name: R.create }).click();
  await page.getByRole("radio", { name: T3 }).click();
  await page.getByRole("button", { name: /^Load \d+ sample sentences$/ }).click();
  await page.getByRole("button", { name: R.form.create }).click();
  const row = page.locator(".req-batch").first();
  const id = Number(/batch=(\d+)/.exec((await row.locator(".req-share .req-link-text").textContent()) ?? "")?.[1]);
  const scripted = { itemId: 1, content: { teks: "Ayat ujian", niat: INTENTS }, votes: [{ worker: 1, value: "harga", scripted: true }], majority: null, agreement: null };
  const human = { itemId: 2, content: { teks: "Ayat kedua", niat: INTENTS }, votes: [], majority: null, agreement: null };
  await page.route(`**/api/requester/batches/${id}/results`, (route) => json(route, 200, { items: [scripted, human] }));
  await page.setViewportSize({ width: 320, height: 800 });
  await row.getByRole("button", { name: R.results.show }).click();
  const table = row.locator(".req-table");
  await expect(table.locator('li[data-scripted="true"]')).toContainText(R.results.scripted);
  await expect(table.locator("tbody tr").nth(1)).toContainText(R.results.noVotes);
  await expectFloor(page);
});
