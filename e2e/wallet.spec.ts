import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectFloor, watch } from "./helpers";
import { PAIRS, PUBKEY, stubWorker } from "./stub-worker";

// Task kinds T1/T3 with their practice quiz, and the worker's wallet (balance, history, withdraw, recovery file), on
// the stand-in Fiber node (SESEN_FAKE_NODE=1) with stubbed API endpoints. Values are frozen fixtures, not owner data.
// A full-format testnet address (secp256k1 lock, 20-byte args); its script is what the withdraw must ask for.
const ADDRESS = "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0g5j7t4n3m9quvmg0ppv9eehljtsrlwts2q2fsu";
const SCRIPT = { code_hash: "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8", hash_type: "type", args: "0xe8a4bcbace3b2838cda1e10b0b9cdff25c07f72e" };

// Each test runs setup, practice and a task on the stand-in node; on a busy runner that needs more than 30 s.
test.describe.configure({ timeout: 90_000 });

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/wallet-${test.info().project.name}-${name}.png`, fullPage: false });
};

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
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...c, onboarding: { ...c.onboarding, semak_ms: 100, sabar_s: 30 } }) });
  });
  await other.route("**/api/workers/me/payments", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"payments":[],"count":0,"totalShannons":0}' }));
  await other.route("**/api/workers/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ pseudonym: "x", nodePubkey: PUBKEY, quizPassed: true, skills: ["T2"], seed: { status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }, channel: null }) }));
  await other.route("**/api/workers/me/seed", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "confirmed", txHash: "0x" + "5e".repeat(32), amountCkb: 1, address: "ckt1q" }) }));
  await other.route("**/api/workers/me/funding", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "seed", reason: "seeded" }) }));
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
