import { expect, test, type Page } from "@playwright/test";
import { expectFloor, watch } from "./helpers";
import { FUNDING_TX, SEED_TX, stubApi } from "./stub-setup";

// Worker onboarding on the stand-in Fiber node (built with SESEN_FAKE_NODE=1) and stubbed onboarding endpoints.
// The real API still serves the page and /api/config; values below are frozen fixtures, not owner data.
const steps = (page: Page) => page.locator(".setup-step");

test("a new worker goes from the start form to a ready wallet with both transaction links", async ({ page }) => {
  const w = watch(page);
  await stubApi(page);
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();

  await expect(steps(page).locator("[data-state=done]")).toHaveCount(0);
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  for (const id of ["node", "seed", "channel"]) await expect(page.locator(`.setup-step[data-step="${id}"]`)).toHaveAttribute("data-state", "done");
  await expect(page.locator('.setup-step[data-step="seed"] .tx-link')).toHaveAttribute("href", new RegExp(SEED_TX));
  await expect(page.locator('.setup-step[data-step="channel"] .tx-link')).toHaveAttribute("href", /0xfdfd/);
  await expect(page.getByRole("heading", { name: /wallet is ready/i })).toBeVisible();
  await expectFloor(page);
  w.expectClean();
});

test("with direct funding one transaction is both the starting balance and the channel, and no separate seed is asked for", async ({ page }) => {
  const w = watch(page);
  await stubApi(page, { direct: true });
  const seedPosts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/workers/me/seed")) seedPosts.push(r.url());
  });
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();

  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  await expect(page.locator('.setup-step[data-step="seed"] h3')).toHaveText(/Sesen funds your channel/);
  for (const id of ["seed", "channel"]) await expect(page.locator(`.setup-step[data-step="${id}"] .tx-link`)).toHaveAttribute("href", new RegExp(FUNDING_TX));
  const funded = await page.evaluate(() => (globalThis as { __sesenFunded?: { fundingShannons: string; fundingLock: { args: string } } }).__sesenFunded);
  expect(funded?.fundingLock.args).toBe("0x" + "5e".repeat(20));
  expect(await page.evaluate(() => (globalThis as { __sesenSubmitted?: unknown }).__sesenSubmitted)).toEqual({ inputs: [], witnesses: ["0x01"] });
  expect(seedPosts).toEqual([]);
  await expectFloor(page);
  w.expectClean();
});

test("the quiz shows Malay with an English gloss, refuses below the pass mark and passes at it", async ({ page }) => {
  await stubApi(page);
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect(page.getByText("Soalan ujian a")).toBeVisible();
  await expect(page.getByText("Test question a")).toBeVisible();
  const check = page.getByRole("button", { name: /check my answers/i });
  await expect(check).toBeDisabled();
  // Workers tap the option row (the label), as on a phone.
  const option = (id: string, n: number) => page.locator(".quiz-opt", { has: page.locator(`input[name=${id}]`) }).nth(n);
  for (const id of ["a", "b", "c", "d"]) await option(id, 1).click();
  await check.click();
  await expect(page.getByText(/0 of 4 right/)).toBeVisible();
  for (const id of ["a", "b", "c"]) await option(id, 0).click();
  await expect(page.locator("input[name=a]").nth(0)).toBeChecked();
  await check.click();
  await expect(page.getByText(/Passed, 3 of 4/)).toBeVisible();
  await expectFloor(page);
});

test("on a phone the quiz stays put while the setup steps finish", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubApi(page);
  // Hold the seed request until the quiz position is recorded; the test releases it, no fixed waits.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/workers/me/seed", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.fallback();
  });
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();
  const quiz = page.locator(".quiz");
  await expect(quiz).toBeVisible();
  const before = (await quiz.boundingBox())!.y;
  release();
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  await expect(page.locator('.setup-step[data-step="channel"] .tx-link')).toBeVisible();
  const after = (await quiz.boundingBox())!.y;
  expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
});

test("a wrong invite code returns to the form with the reason", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await stubApi(page, { invite: "bad" });
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("WRONG");
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect(page.getByRole("alert")).toContainText(/not valid/);
  await expect(page.getByRole("button", { name: /start setup/i })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a returning worker resumes setup after a reload without the form", async ({ page }) => {
  await stubApi(page);
  await page.goto("/work");
  await page.evaluate(() => localStorage.setItem("sesen.session", "t-test"));
  await page.reload();
  await expect(page.getByRole("button", { name: /start setup/i })).toHaveCount(0);
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
});

test("setup and quiz fit a 320 px screen in Malay", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await stubApi(page);
  await page.goto("/work");
  await page.evaluate(() => {
    localStorage.setItem("sesen.lang", "ms");
    localStorage.setItem("sesen.session", "t-test");
  });
  await page.reload();
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  await page.evaluate(() => window.scrollTo(0, 600));
  await expectFloor(page);
});

test("the start form shows its labels and inputs inside the form column, on top of the page", async ({ page }) => {
  await stubApi(page);
  await page.goto("/work");
  const form = page.locator(".start-form");
  const formBox = await form.boundingBox();
  expect(formBox).not.toBeNull();
  const viewport = page.viewportSize()!;
  for (const name of [/short name/i, /invite code/i]) {
    const input = page.getByLabel(name);
    await expect(input).toBeVisible();
    await expect(form.locator("label").filter({ hasText: name }).first()).toBeVisible();
    const box = (await input.boundingBox())!;
    // The input lives in the form column, not stretched across the viewport behind the content.
    expect(box.x).toBeGreaterThanOrEqual(formBox!.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(formBox!.x + formBox!.width + 1);
    expect(box.width).toBeLessThan(Math.min(700, viewport.width));
    expect(box.height).toBeLessThan(120);
    // Nothing covers the input: the element at its centre is the input itself (checked on screen; the judge guide
    // row above the page can put the second field just below a phone's fold).
    await input.scrollIntoViewIfNeeded();
    const onTop = await input.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el;
    });
    expect(onTop).toBe(true);
  }
  const label = (await form.locator("label span").first().boundingBox())!;
  const button = (await page.getByRole("button", { name: /start setup/i }).boundingBox())!;
  expect(label.y + label.height).toBeLessThanOrEqual(button.y);
});

// The setup clock and the automatic retries (ADR 0025); retry gaps and the stall limit are shortened through config.
test("while setup runs the panel names the step and the time left, and the line goes once the wallet is ready", async ({ page }) => {
  await stubApi(page);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/workers/me/seed", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.fallback();
  });
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect(page.locator(".setup-eta")).toContainText(/Step 2 of 4: about (\d+\smin\s)?\d+\ss left/);
  await expect(page.getByText(/reload/i)).toHaveCount(0);
  await expectFloor(page);
  release();
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  await expect(page.locator(".setup-eta")).toHaveCount(0);
});

test("a failed step starts setup again by itself, shows the count, and finishes", async ({ page }) => {
  await stubApi(page, { onboarding: { cuba_semula_s: 1, cuba_semula_maks: 3 } });
  let posts = 0;
  await page.route("**/api/workers/me/seed", async (route) => {
    if (route.request().method() === "POST") posts += 1;
    // The first seed fails on the server; the one after the automatic retry goes through.
    if (route.request().method() === "GET" && posts < 2) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "failed", txHash: null }) });
    }
    await route.fallback();
  });
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /try 1 of 3/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /try now/i })).toBeVisible();
  await expectFloor(page);
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  expect(posts).toBe(2);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a stalled step is started again by itself; when the retries run out the panel says the step is slow", async ({ page }) => {
  await stubApi(page, { onboarding: { macet_s: 1, cuba_semula_s: 1, cuba_semula_maks: 1 } });
  let posts = 0;
  // The seed never answers: the step stalls on every run.
  await page.route("**/api/workers/me/seed", async (route) => {
    if (route.request().method() === "POST") posts += 1;
    await new Promise(() => undefined);
  });
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /much longer than usual.*try 1 of 1/ })).toBeVisible();
  await expect.poll(() => posts, { timeout: 10_000 }).toBe(2);
  await expect(page.locator(".setup-eta")).toContainText(/Step 2 of 4: taking longer than usual/, { timeout: 15_000 });
  await expect(page.getByRole("status").filter({ hasText: /try/ })).toHaveCount(0);
});

test("after the automatic retries run out, the error shows the count and the worker's own retry button", async ({ page }) => {
  await stubApi(page, { onboarding: { cuba_semula_s: 1, cuba_semula_maks: 1 } });
  await page.route("**/api/workers/me/seed", async (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "failed", txHash: null }) });
    }
    await route.fallback();
  });
  await page.goto("/work");
  await page.getByLabel(/short name/i).fill("Kancil");
  await page.getByLabel(/invite code/i).fill("PILOT-1");
  await page.getByRole("button", { name: /start setup/i }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText(/Automatic tries used: 1 of 1/, { timeout: 15_000 });
  await expect(alert.getByRole("button", { name: /try again/i })).toBeVisible();
  await expectFloor(page);
});
