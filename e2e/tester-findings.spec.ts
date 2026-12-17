import { expect, test, type Page } from "@playwright/test";
import { expectFloor, watch } from "./helpers";
import { PAIRS, stubWorker } from "./stub-worker";

// Findings from testers (docs/research/PILOT.md "Tester findings"), on the stand-in Fiber node
// (SESEN_FAKE_NODE=1) with stubbed API endpoints. Values are frozen fixtures, not owner data.
// 1. "Start a paid task" led to unpaid practice with no warning: the card now says so before the tap.
// 2. After a paid task, the failed check was only reachable by starting another task: it is now on the paid screen.
// 3. Setup said 101 CKB went into the channel and the wallet showed 1 CKB: both now say the rest is the worker's reserve.
// (The fourth, the hidden-check hint after a wrong check sentence, is in task.spec.ts.)

test.describe.configure({ timeout: 90_000 });

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/findings-${test.info().project.name}-${name}.png`, fullPage: false });
};

test("the card says before the tap that a kind's first task opens with unpaid practice", async ({ page }) => {
  await stubWorker(page, { practised: ["T2"] });
  const note = page.getByTestId("practice-note");
  // T2 practice is done: no warning for it.
  await expect(page.getByRole("radio", { name: "English words" })).toHaveAttribute("aria-checked", "true");
  await expect(note).toHaveCount(0);
  // Better translation has never been practised: the warning shows next to the start button, before any tap on it.
  await page.getByRole("radio", { name: "Better translation" }).click();
  await expect(note).toHaveText("Your first “Better translation” task starts with unpaid practice items. Get 3 right and the paid task opens.");
  await page.locator(".job").scrollIntoViewIfNeeded();
  await evidence(page, "practice-note");
  await expectFloor(page);

  // After passing that practice and its paid task in this visit, the warning is gone for that kind.
  await page.getByRole("button", { name: /start a paid task/i }).click();
  await expect(page.getByText("Practice first: Better translation")).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: /^Ayat pertama/ }).click();
    await page.getByRole("button", { name: i < 3 ? "Next item" : "Check my answers" }).click();
  }
  await expect(page.getByText("4 of 4 right. Paid tasks of this kind are open.")).toBeVisible();
  await page.getByRole("button", { name: /start a paid task/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /LOCKED FOR YOU/ })).toBeVisible();
  for (let i = 0; i < PAIRS.length; i++) {
    await page.getByRole("button", { name: `Ayat kedua ${i + 1}` }).click();
    await page.getByRole("button", { name: i < PAIRS.length - 1 ? /next sentence/i : /send answers/i }).click();
  }
  await expect(page.locator(".job-stamp")).toHaveText("PAID");
  await expect(page.getByRole("radio", { name: "Better translation" })).toHaveAttribute("aria-checked", "true");
  await expect(note).toHaveCount(0);
});

test("the Malay card warns about practice too, and fits 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => localStorage.setItem("sesen.lang", "ms"));
  await stubWorker(page, { practised: [] });
  await expect(page.getByTestId("practice-note")).toContainText("latihan tanpa bayaran");
  await page.locator(".job").scrollIntoViewIfNeeded();
  await expectFloor(page);
});

test("the paid screen offers the failed check directly: one tap, the lock is cancelled and nothing moves", async ({ page }) => {
  const seen = await stubWorker(page, { practised: ["T2", "T3"] });
  await page.getByRole("radio", { name: "Customer intent" }).click();
  await page.getByRole("button", { name: /start a paid task/i }).click();
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: "Asking a price" }).click();
    await page.getByRole("button", { name: i < 4 ? /next sentence/i : /send answers/i }).click();
  }
  await expect(page.locator(".job-stamp")).toHaveText("PAID");
  const w = watch(page);
  const fail = page.getByRole("button", { name: /show me a failed check/i });
  await expect(fail).toBeVisible();
  await page.locator(".job").scrollIntoViewIfNeeded();
  await evidence(page, "paid-with-fail");
  await expectFloor(page);
  await fail.click();
  await expect(page.locator(".job-stamp")).toHaveText("Nothing moved");
  await expect(page.getByText(/not every sentence was answered/)).toBeVisible();
  expect(seen.submitted).toEqual([]);
  // The paid task stays the only payment.
  expect(seen.paid).toHaveLength(1);
  w.expectClean();
});

test("the reserve: setup and the wallet say which part of the channel funding stays as the worker's reserve", async ({ page }) => {
  // Frozen fixture amounts, unlike the live config, so the words must come from config, not from the copy.
  await stubWorker(page, { practised: ["T2"], config: { dana_pekerja_ckb: 110, rizab_saluran_ckb: 90 } });
  const channel = page.locator('.setup-step[data-step="channel"]');
  await expect(channel).toContainText("Your node puts 110 CKB into a channel with Sesen.");
  // Shown on the step itself, not under «More» (tester message: whose were the other 100 CKB?).
  await expect(channel).toContainText("90 CKB of it stays in the channel as your reserve and comes back to you with your balance when you withdraw");
  await expect(channel.getByText(/as your reserve/)).toBeVisible();
  await expect(page.locator(".setup .more-body")).not.toContainText("reserve");
  const wallet = page.locator(".wallet-head");
  await expect(wallet).toContainText("The channel also holds your 90 CKB reserve, which comes back to you with this balance when you withdraw.");
  await wallet.scrollIntoViewIfNeeded();
  await evidence(page, "reserve-wallet");
  await expectFloor(page);
});

test("the reserve in Malay, at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => localStorage.setItem("sesen.lang", "ms"));
  await stubWorker(page, { practised: ["T2"], config: { dana_pekerja_ckb: 110, rizab_saluran_ckb: 90 } });
  await expect(page.locator('.setup-step[data-step="channel"]')).toContainText("90 CKB daripadanya kekal dalam saluran sebagai rizab milik anda");
  await expect(page.locator('.setup-step[data-step="channel"]').getByText(/rizab milik anda/)).toBeVisible();
  await expect(page.locator(".wallet-head")).toContainText("rizab 90 CKB milik anda");
  await expectFloor(page);
});
