import { expect, test } from "@playwright/test";
import { en, expectFloor, ms, watch } from "./helpers";

const NARROW = { width: 320, height: 640 };
const PAGES = ["/", "/work", "/request", "/live", "/how", "/real", "/no-such-page"];

for (const path of PAGES) {
  test(`floor ${path}: no overflow, 44 px targets, clean console, in both languages and at 320 px`, async ({ page }) => {
    const log = watch(page);
    const res = await page.goto(path);
    expect(res?.headers()["cross-origin-opener-policy"]).toBe("same-origin");
    expect(res?.headers()["cross-origin-embedder-policy"]).toBe("require-corp");
    await expectFloor(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expectFloor(page);

    await page.setViewportSize(NARROW);
    await page.goto(path);
    await expectFloor(page);
    await page.getByRole("button", { name: "BM" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ms");
    await expectFloor(page);
    log.expectClean();
  });
}

test("the page is cross-origin isolated, which the in-browser Fiber node needs", async ({ page }) => {
  await page.goto("/");
  expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true);
});

test("language switch changes every visible string and is remembered", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(en.hero.title);
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(ms.hero.title);
  await expect(page.getByRole("link", { name: ms.hero.primary })).toBeVisible();
  await expect(page.getByRole("heading", { name: ms.steps.title })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ms");
});

test("the example run plays once and ends paid, with the task pay read from config", async ({ page, request }) => {
  const config = await (await request.get("/api/config")).json();
  await page.goto("/");
  await expect(page.locator(".phone-screen")).toHaveAttribute("data-phase", "paid", { timeout: 15_000 });
  await expect(page.locator(".amount")).toContainText(String(config.bayaran_tugasan_ckb));
  await expect(page.locator(".amount")).toContainText("CKB");
  await expect(page.getByText(en.phone.example)).toBeVisible();
});

test("the primary button opens the worker page; theme switch is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await page.getByRole("link", { name: en.hero.primary }).click();
  await expect(page).toHaveURL(/\/work$/);
  await expect(page.getByRole("heading", { name: en.work.title })).toBeFocused();
  await page.getByRole("button", { name: en.nav.themeToLight }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expectFloor(page);
});
