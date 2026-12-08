import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { expectFloor, watch } from "./helpers";

// Task kinds T1/T3 with their practice quiz, and the worker's wallet (balance, history, withdraw, recovery file), on
// the stand-in Fiber node (SESEN_FAKE_NODE=1) with stubbed API endpoints. Values are frozen fixtures, not owner data.
const HASH = "0x" + "ab".repeat(32);
const PREIMAGE = "0x" + "cd".repeat(32);
const PUBKEY = "03" + "5e".repeat(32);
const PAIRS = [1, 2, 3, 4, 5].map((n) => ({ en: `English sentence ${n}`, a: `Ayat pertama ${n}`, b: `Ayat kedua ${n}` }));
const INTENTS = ["harga", "aduan", "tempahan", "sokongan", "lain"];
// A full-format testnet address (secp256k1 lock, 20-byte args); its script is what the withdraw must ask for.
const ADDRESS = "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0g5j7t4n3m9quvmg0ppv9eehljtsrlwts2q2fsu";
const SCRIPT = { code_hash: "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8", hash_type: "type", args: "0xe8a4bcbace3b2838cda1e10b0b9cdff25c07f72e" };

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/wallet-${test.info().project.name}-${name}.png`, fullPage: false });
};

interface Seen {
  practice?: unknown[];
  requestedKind?: string;
  submitted?: { itemId: number; value: unknown }[];
}

async function stubWorker(page: Page, opts: { practised: string[] }) {
  const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const seen: Seen = {};
  const skills = new Set(opts.practised);
  const paid: Record<string, unknown>[] = [];
  let task: Record<string, unknown> | null = null;
  const items = (kind: string) =>
    kind === "T1" ? PAIRS.map((p, i) => ({ id: 200 + i, content: p })) : [1, 2, 3, 4, 5].map((n) => ({ id: 300 + n, content: { teks: `Mesej pelanggan ${n}`, niat: INTENTS } }));
  await page.route("**/api/config", async (route) => {
    const c = await (await route.fetch()).json();
    await json(route, 200, { ...c, gerbang_jemputan: true, onboarding: { semak_ms: 100, sabar_s: 30 }, tugasan: { semak_ms: 50, sabar_s: 10 } });
  });
  await page.route("**/api/workers/me", (route) =>
    json(route, 200, { pseudonym: "x", nodePubkey: PUBKEY, quizPassed: true, skills: [...skills], seed: { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }, channel: null }),
  );
  await page.route("**/api/workers/me/seed", (route) => json(route, 200, { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }));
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
      return json(route, 200, (task = { ...task, status: "passed", decidedAt: Date.now(), preimage: PREIMAGE }));
    }
    if (url.endsWith("/confirm")) {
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

test("first T1 task: practice comes first, then a paid task with A/B choices, and the wallet shows the payment", async ({ page }) => {
  const seen = await stubWorker(page, { practised: ["T2"] });
  await expect(page.getByRole("heading", { name: "Your wallet", exact: true })).toBeVisible();
  await expect(page.getByText("No payments yet.", { exact: false })).toBeVisible();
  await page.getByRole("radio", { name: "Better translation" }).click();
  await page.getByRole("button", { name: /start a paid task/i }).click();

  await expect(page.getByText("Practice first: Better translation")).toBeVisible();
  // A choice is needed before moving on; the answer is the option picked.
  await expect(page.getByRole("button", { name: "Next item" })).toBeDisabled();
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: /^Ayat pertama/ }).click();
    await page.getByRole("button", { name: "Next item" }).click();
  }
  await page.getByRole("button", { name: "Both read equally well" }).click();
  await page.getByRole("button", { name: "Check my answers" }).click();
  await expect(page.getByText("3 of 4 right. Paid tasks of this kind are open.")).toBeVisible();
  expect(seen.practice).toEqual(["a", "a", "a", "same"]);
  await expectFloor(page);
  await evidence(page, "practice-passed");
  // From here on nothing may fail (the 403 that asked for practice is behind us).
  const w = watch(page);

  await page.getByRole("button", { name: /start a paid task/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /LOCKED FOR YOU: 2 CKB/ })).toBeVisible();
  expect(seen.requestedKind).toBe("T1");
  await expect(page.getByText("English sentence 1")).toBeVisible();
  await evidence(page, "t1-locked");
  for (let i = 0; i < PAIRS.length; i++) {
    await page.getByRole("button", { name: `Ayat kedua ${i + 1}` }).click();
    await page.getByRole("button", { name: i < PAIRS.length - 1 ? /next sentence/i : /send answers/i }).click();
  }
  await expect(page.locator(".job-stamp")).toHaveText("PAID");
  expect(seen.submitted?.map((a) => a.value)).toEqual(["b", "b", "b", "b", "b"]);

  // The wallet follows: the node's own balance grew by the pay, the payment is listed, and backup is offered.
  await expect(page.locator(".wallet-balance")).toHaveText("102 CKB");
  await expect(page.getByRole("heading", { name: "Payments (1)" })).toBeVisible();
  await expect(page.locator(".wallet-row")).toContainText("Better translation");
  await expect(page.locator(".wallet-hash")).toHaveText("0xabababab…ababab");
  await expect(page.getByRole("note")).toContainText("Download your recovery file now");
  await page.locator(".wallet").scrollIntoViewIfNeeded();
  await expectFloor(page);
  await evidence(page, "wallet-paid");
  w.expectClean();
});

test("T3 shows the customer message and the five intents", async ({ page }) => {
  const seen = await stubWorker(page, { practised: ["T2", "T3"] });
  await page.getByRole("radio", { name: "Customer intent" }).click();
  await page.getByRole("button", { name: /start a paid task/i }).click();
  await expect(page.getByText("Mesej pelanggan 1")).toBeVisible();
  for (const label of ["Asking a price", "Complaint", "Booking or order", "Help with a service", "Something else"]) await expect(page.getByRole("button", { name: label })).toBeVisible();
  await expect(page.getByRole("button", { name: /next sentence/i })).toBeDisabled();
  await page.getByRole("button", { name: "Complaint" }).click();
  await expect(page.getByRole("button", { name: "Complaint" })).toHaveAttribute("aria-pressed", "true");
  await expectFloor(page);
  await evidence(page, "t3");
  expect(seen.requestedKind).toBe("T3");
});

test("withdraw: a wrong address is named, a testnet address closes the channel to its lock script", async ({ page }) => {
  await stubWorker(page, { practised: ["T2"] });
  await page.getByRole("button", { name: "Withdraw" }).click();
  const field = page.getByLabel("Your CKB testnet address");
  await field.fill("ckb1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0g5j7t4n3m9quvmg0ppv9eehljtsrlwts2q2fsu");
  await page.getByRole("button", { name: "Close channel and withdraw" }).click();
  await expect(page.getByRole("alert")).toContainText("That is not a CKB address");
  await field.fill(ADDRESS);
  await page.getByRole("button", { name: "Close channel and withdraw" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Withdrawal started" })).toBeVisible();
  await expect(page.getByText("Your channel is closing")).toBeVisible();
  expect(await page.evaluate(() => (globalThis as { __sesenWithdraw?: unknown }).__sesenWithdraw)).toEqual({ closeScript: SCRIPT, feeRate: 1000 });
  await expect(page.getByRole("button", { name: "Withdraw" })).toBeDisabled();
});

test("recovery file: downloaded keys restore on a fresh browser and download again unchanged", async ({ page, browser }) => {
  await stubWorker(page, { practised: ["T2"] });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download recovery file" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^sesen-recovery-035e5e5e-\d{4}-\d{2}-\d{2}\.json$/);
  const first = JSON.parse(readFileSync((await download.path()) as string, "utf8")) as Record<string, string>;
  expect(first).toMatchObject({ format: "sesen-recovery", network: "testnet", nodePubkey: PUBKEY, session: "t-test" });
  expect(first.fiberKey).toMatch(/^[0-9a-f]{64}$/);
  await expect(page.getByRole("status").filter({ hasText: "Recovery file saved" })).toBeVisible();

  // A new browser profile: nothing stored. Restore from the start form, then the same keys come out again.
  const fresh = await browser.newContext({ acceptDownloads: true });
  const other = await fresh.newPage();
  const origin = new URL(page.url()).origin;
  await other.route("**/api/config", async (route) => {
    const c = await (await route.fetch()).json();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...c, onboarding: { semak_ms: 100, sabar_s: 30 } }) });
  });
  await other.route("**/api/workers/me/payments", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"payments":[],"count":0,"totalShannons":0}' }));
  await other.route("**/api/workers/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ pseudonym: "x", nodePubkey: PUBKEY, quizPassed: true, skills: ["T2"], seed: { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }, channel: null }) }));
  await other.route("**/api/workers/me/seed", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }) }));
  await other.route("**/api/workers/me/channel", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ready: true, state: "ChannelReady", channelId: "0xc4", fundingTxHash: "0x" + "fd".repeat(32) }) }));
  await other.route("**/api/tasks/current", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"task":null}' }));
  await other.goto(`${origin}/work`);
  await other.locator('.restore input[type="file"]').setInputFiles({ name: "r.json", mimeType: "application/json", buffer: Buffer.from("{not json") });
  await expect(other.getByRole("alert")).toContainText("could not be read");
  await other.locator('.restore input[type="file"]').setInputFiles((await download.path()) as string);
  await expect(other.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  expect(await other.evaluate(() => localStorage.getItem("sesen.session"))).toBe("t-test");
  const [again] = await Promise.all([other.waitForEvent("download"), other.getByRole("button", { name: "Download recovery file" }).click()]);
  const second = JSON.parse(readFileSync((await again.path()) as string, "utf8")) as Record<string, string>;
  expect({ fiberKey: second.fiberKey, ckbKey: second.ckbKey }).toEqual({ fiberKey: first.fiberKey, ckbKey: first.ckbKey });
  await fresh.close();
});

test("the wallet fits a 320 px screen in Malay", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => localStorage.setItem("sesen.lang", "ms"));
  await stubWorker(page, { practised: ["T2"] });
  await page.getByRole("button", { name: "Keluarkan" }).click();
  await page.locator(".wallet").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expectFloor(page);
  await evidence(page, "wallet-320-ms");
});
