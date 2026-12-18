import { expect, test } from "@playwright/test";
import { en, expectFloor, ms } from "./helpers";

const HASH = "0x" + "ab".repeat(32);
const NARROW = { width: 320, height: 640 };

test("with /api/live unreachable and no figures yet, the proof wall says so and offers a reload and the exported proofs", async ({ page }) => {
  await page.route("**/api/live", (route) => route.fulfill({ status: 503, body: "" }));
  await page.goto("/live");
  const error = page.locator(".empty-state[data-kind=error]");
  await expect(error).toContainText(en.live.offlineNone);
  await expect(page.getByText(en.live.offline)).toHaveCount(0);
  await expect(error.getByRole("button", { name: en.live.reload })).toBeVisible();
  await expect(error.getByRole("link", { name: en.live.proofsLink })).toHaveAttribute("href", "/evidence/proofs.html");
  await page.setViewportSize(NARROW);
  await expectFloor(page);

  await page.goto("/");
  await expect(page.locator(".proof-field .empty-state[data-kind=error]")).toContainText(en.live.offlineNone);
});

test("the phone's top bar carries the Sesen mark and the live paid count", async ({ page }) => {
  const payments = [{ paymentHash: HASH, amount: 2e8, kind: "word_spot", result: "paid", automated: true, lockedAt: Date.now(), settledAt: Date.now(), settleMs: 900, preimage: null }];
  await page.route("**/api/live", (route) =>
    route.fulfill({ json: { totals: { locks: 3, paid: 2, paidAmount: 4e8, notPaid: 1, channels: 1, automatedPaid: 2 }, payments, channels: [], refreshMs: 60_000, rowsStep: 10 } }),
  );
  await page.goto("/");
  const bar = page.locator(".hero .phone-bar");
  await expect(bar.locator("svg.mark")).toBeVisible();
  await expect(bar).toContainText(en.phone.barPaid.replace("{n}", "2"));
  await expect(page.locator("footer svg.mark")).toBeVisible();
  await page.getByRole("button", { name: "BM" }).click();
  await expect(bar).toContainText(ms.phone.barPaid.replace("{n}", "2"));
});

test("on a wide screen the three steps descend instead of sitting in a row of equal cards", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const steps = page.locator("#how .step");
  await expect(steps).toHaveCount(3);
  const boxes = await steps.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ top: r.top, width: r.width })));
  const [first, second, third] = boxes;
  if (!first || !second || !third) throw new Error("expected three step boxes");
  expect(second.top).toBeGreaterThan(first.top);
  expect(third.top).toBeGreaterThan(second.top);
  expect(third.width).toBeGreaterThan(first.width);
});

test("a new requester workspace shows the drawn empty board, in the dark theme by default", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/request");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByLabel(en.request.name).fill("Empty board check");
  await page.getByRole("button", { name: en.request.create }).click();
  await expect(page.locator(".req-board .empty-state")).toContainText(en.request.noBatches);
  await page.setViewportSize(NARROW);
  await expectFloor(page);
});

test("the first visit follows the system colour scheme; a saved choice wins over it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: en.nav.themeToDark })).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: en.nav.themeToLight }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.setViewportSize(NARROW);
  await expectFloor(page);
});
