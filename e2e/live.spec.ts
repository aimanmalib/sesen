import { devices, expect, test, type Page, type Route } from "@playwright/test";
import { E2E_ADMIN } from "./admin-login";
import { en, expectFloor, ms, watch } from "./helpers";
import { HASH, stubWorker } from "./stub-worker";

// Judge guide, proof wall /live and admin /admin (PRD 3.1 steps 1-5, 3.2 Admin, 12 M4). Stubbed payments are frozen
// fixtures; the admin login is the e2e server's own test value.
const FAILED = "0x" + "fa".repeat(32);
const FUNDING = "0x" + "f0".repeat(32);
const NARROW = { width: 320, height: 640 };

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/live-${test.info().project.name}-${name}.png`, fullPage: false });
};
const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

function liveBody(payments: Record<string, unknown>[], extraLocks = 0) {
  const paid = payments.filter((p) => p.result === "paid");
  return {
    totals: { locks: payments.length + extraLocks, paid: paid.length, paidAmount: paid.length * 2e8, notPaid: payments.length - paid.length + extraLocks, channels: 1, automatedPaid: paid.filter((p) => p.automated).length },
    payments,
    channels: [{ fundingTxHash: FUNDING, openedAt: Date.UTC(2026, 11, 8, 6, 0), automated: false }],
    refreshMs: 500,
    rowsStep: 10,
  };
}

test("the judge guide opens by itself on the first visit, hides for good, and the footer opens it again", async ({ page }) => {
  const log = watch(page);
  await page.goto("/");
  const guide = page.getByRole("complementary", { name: en.guide.title });
  await expect(guide).toBeVisible();
  // It starts as one row; its title opens the list.
  await expect(guide.getByRole("link", { name: en.guide.start })).toBeVisible();
  await guide.getByRole("button", { name: en.guide.title }).click();
  for (const s of ["work", "task", "wallet", "live", "request"]) await expect(guide.getByRole("link", { name: en.guide.steps[s].title })).toBeVisible();
  await expectFloor(page);
  await page.setViewportSize(NARROW);
  await expectFloor(page);
  await evidence(page, "guide-320");

  await guide.getByRole("button", { name: en.guide.hide }).click();
  await expect(guide).toBeHidden();
  await page.reload();
  await expect(page.getByRole("complementary", { name: en.guide.title })).toBeHidden();
  await page.getByRole("button", { name: en.footer.guide }).click();
  await expect(page.getByRole("complementary", { name: en.guide.title })).toBeVisible();
  log.expectClean();
});

test("on a phone the guide row leaves the headline and the main button on the first screen", async ({ page }) => {
  // The iPhone 13 viewport (390 x 664: the screen less the status and Safari bars), in both projects. Under the
  // guide row the first screen holds the headline and the main button; the product card follows the buttons
  // (ADR 0026, which replaced the frame-top promise of ADR 0013; e2e/first-screen.spec.ts checks the rest).
  const phone = devices["iPhone 13"].viewport;
  await page.setViewportSize(phone);
  const guide = page.getByRole("complementary", { name: en.guide.title });
  const bottom = (selector: string) =>
    page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY);
  for (const lang of ["en", "ms"] as const) {
    const copy = lang === "en" ? en : ms;
    await page.goto("/");
    await page.evaluate((l) => localStorage.setItem("sesen.lang", l), lang);
    await page.reload();
    const row = page.getByRole("complementary", { name: copy.guide.title });
    await expect(row).toBeVisible();
    await expect(row.getByRole("button", { name: copy.guide.title })).toHaveAttribute("aria-expanded", "false");
    await expect(row.getByRole("link", { name: copy.guide.start })).toBeVisible();
    expect(await bottom(".hero-title")).toBeLessThanOrEqual(phone.height);
    expect(await bottom(".hero .btn-primary")).toBeLessThanOrEqual(phone.height);
    await evidence(page, `guide-phone-fold-${lang}`);
  }
  // The full list is one tap away, and the compact row fits a 320 px phone.
  await page.evaluate(() => localStorage.setItem("sesen.lang", "en"));
  await page.reload();
  await page.setViewportSize(NARROW);
  await expectFloor(page);
  await guide.getByRole("button", { name: en.guide.title }).click();
  for (const s of ["work", "task", "wallet", "live", "request"]) await expect(guide.getByRole("link", { name: en.guide.steps[s].title })).toBeVisible();
  await expectFloor(page);
  // The row's own "Start step 1" button goes to the worker page and leaves the guide as one row.
  await page.reload();
  await guide.getByRole("link", { name: en.guide.start }).click();
  await expect(page).toHaveURL(/\/work$/);
  await expect(guide.getByText(en.guide.step.replace("{n}", "1").replace("{total}", "5"))).toBeVisible();
  await expect(guide.getByRole("link")).toHaveCount(0);
});

test("judge path: guide, paid task, wallet, then the payment on the proof wall, within five minutes", async ({ page }) => {
  // The whole judge path in one test: allowed the five minutes the PRD gives it (M4), measured below.
  test.setTimeout(5 * 60_000);
  const started = Date.now();
  // A worker whose node is ready (onboarding has its own spec); the judge then arrives at the start page.
  const seen = await stubWorker(page, { practised: ["T2", "T3"] });
  await page.goto("/");
  // Step 1: the row's start button.
  await page.getByRole("complementary", { name: en.guide.title }).getByRole("link", { name: en.guide.start }).click();
  await expect(page).toHaveURL(/\/work$/);
  // Off the start page the guide is one row naming the step; it opens to the full list.
  const guide = page.getByRole("complementary", { name: en.guide.title });
  await expect(guide.getByText(en.guide.step.replace("{n}", "1").replace("{total}", "5"))).toBeVisible();
  await expect(guide.getByRole("link")).toHaveCount(0);
  await expect(page.locator('.setup-step[data-step="ready"]')).toHaveAttribute("data-state", "done", { timeout: 20_000 });
  await page.route("**/api/live", (route) =>
    json(
      route,
      liveBody([
        { paymentHash: FAILED, kind: "T3", amount: 2e8, result: "not_paid", lockedAt: Date.now() - 9e4, decidedAt: Date.now() - 6e4, paidAt: null, settleMs: null, automated: false },
        ...seen.paid.map((p) => ({ ...p, result: "paid", settleMs: 640, automated: false, lockedAt: Date.now() - 3e4 })),
      ]),
    ),
  );
  await page.getByRole("radio", { name: "Customer intent" }).click();
  await page.getByRole("button", { name: /start a paid task/i }).click();
  await expect(page.getByRole("status").filter({ hasText: /LOCKED FOR YOU: 2 CKB/ })).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.getByRole("button", { name: "Complaint" }).click();
    await page.getByRole("button", { name: i < 4 ? /next sentence/i : /send answers/i }).click();
  }
  await expect(page.locator(".job-stamp")).toHaveText("PAID");
  await expect(page.getByRole("heading", { name: "Payments (1)" })).toBeVisible();

  await guide.getByRole("button", { name: en.guide.title }).click();
  await expect(guide.getByText(en.guide.here)).toBeVisible();
  await guide.getByRole("link", { name: en.guide.steps.live.title }).click();
  await expect(page).toHaveURL(/\/live$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.live.title);
  const paidRow = page.locator('tr[data-result="paid"]');
  await expect(paidRow).toContainText(`${HASH.slice(0, 10)}…${HASH.slice(-8)}`);
  await expect(paidRow).toContainText("640 ms");
  await expect(page.locator('tr[data-result="not_paid"]')).toContainText(en.live.result.not_paid);
  await expect(page.locator(".live-cell")).toHaveCount(2);
  await expect(page.getByRole("link", { name: `${FUNDING.slice(0, 10)}…${FUNDING.slice(-8)}` })).toHaveAttribute("href", new RegExp(FUNDING));
  await expectFloor(page);
  await evidence(page, "judge-live");
  expect(Date.now() - started).toBeLessThan(5 * 60_000);
});

test("the proof wall marks scripted runs, refreshes by itself, and fits 320 px in Malay", async ({ page }) => {
  let payments: Record<string, unknown>[] = [
    { paymentHash: HASH, kind: "T2", amount: 2e8, result: "paid", lockedAt: 1.7e12, decidedAt: 1.7e12 + 9e3, paidAt: 1.7e12 + 9.5e3, settleMs: 512, automated: true },
  ];
  await page.route("**/api/live", (route) => json(route, liveBody(payments)));
  await page.goto("/live");
  await expect(page.locator(".pay-tag").first()).toHaveText(en.live.scripted);
  await expect(page.getByText(en.live.automated.replace("{n}", "1"))).toBeVisible();
  payments = [{ ...payments[0], paymentHash: FAILED, result: "not_paid", paidAt: null, settleMs: null, automated: false }, ...payments];
  await expect(page.locator(".live-cell")).toHaveCount(2);
  await expect(page.locator(".live-cell[data-new]")).toHaveCount(1);
  await page.setViewportSize(NARROW);
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ms.live.title);
  await expectFloor(page);
  await evidence(page, "live-320-ms");
});

test("the landing page shows the payment field, the latest paid task and the scripted count, and fits 320 px", async ({ page }) => {
  const payments = [
    { paymentHash: FAILED, kind: "T2", amount: 2e8, result: "not_paid", lockedAt: 1.7e12 + 6e4, decidedAt: null, paidAt: null, settleMs: null, automated: true },
    { paymentHash: HASH, kind: "T2", amount: 2e8, result: "paid", lockedAt: 1.7e12, decidedAt: 1.7e12 + 9e3, paidAt: 1.7e12 + 9.5e3, settleMs: 512, automated: true },
  ];
  await page.route("**/api/live", (route) => json(route, liveBody(payments)));
  await page.goto("/");
  const proof = page.locator("#proof");
  await expect(proof.getByRole("heading", { level: 2 })).toHaveText(en.proof.title);
  await expect(proof.locator(".live-cell")).toHaveCount(2);
  await expect(proof.locator(".proof-data")).toContainText("512 ms");
  await expect(proof.getByText(en.proof.scripted.replace("{n}", "1").replace("{total}", "1"))).toBeVisible();
  await expect(proof.getByRole("link", { name: en.proof.action })).toHaveAttribute("href", "/live");
  // Every lock is in the list: no count line.
  await expect(proof.locator(".live-shown")).toHaveCount(0);
  await page.setViewportSize(NARROW);
  await page.getByRole("button", { name: "BM" }).click();
  await expect(proof.getByRole("heading", { level: 2 })).toHaveText(ms.proof.title);
  await expectFloor(page);
});

test("when the API returns fewer payments than were locked, the landing page and the wall say how many they show", async ({ page }) => {
  const payments = [
    { paymentHash: HASH, kind: "T2", amount: 2e8, result: "paid", lockedAt: 1.7e12, decidedAt: 1.7e12 + 9e3, paidAt: 1.7e12 + 9.5e3, settleMs: 512, automated: false },
  ];
  await page.route("**/api/live", (route) => json(route, liveBody(payments, 136)));
  const line = (dict: typeof en) => dict.live.shown.replace("{shown}", "1").replace("{total}", "137");
  await page.goto("/");
  const proof = page.locator("#proof");
  await expect(proof.locator(".live-cell")).toHaveCount(1);
  await expect(proof.getByText(line(en))).toBeVisible();
  await page.goto("/live");
  await expect(page.locator(".live-list").getByText(line(en))).toBeVisible();
  await page.setViewportSize(NARROW);
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.locator(".live-list").getByText(line(ms))).toBeVisible();
  await expectFloor(page);
});

test("the proof wall on the real API starts empty and points to the worker app", async ({ page }) => {
  const log = watch(page);
  await page.goto("/live");
  await expect(page.getByText(en.live.empty)).toBeVisible();
  await expect(page.getByRole("link", { name: en.live.emptyAction })).toHaveAttribute("href", "/work");
  await expect(page.locator(".live-totals dd").first()).toHaveText("0");
  await expect(page.locator(".real tr[data-row]")).not.toHaveCount(0);
  log.expectClean();
});

test("how it works and real-vs-simulated read in both languages", async ({ page }) => {
  await page.goto("/how");
  await expect(page.getByRole("figure", { name: en.how.diagram.label })).toBeVisible();
  await expect(page.getByText(en.how.trust.lock)).toBeVisible();
  await page.goto("/real");
  await expect(page.getByText(en.realPage.rows.fiber.sim)).toBeVisible();
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ms.realPage.title);
});

test("admin: 401 without a login; with it, pause stops new tasks and invite codes are made", async ({ page, browser, request }) => {
  expect((await request.get("/admin")).status()).toBe(401);
  expect((await request.get("/admin/api/status")).status()).toBe(401);
  await page.close();
  const ctx = await browser.newContext({ httpCredentials: { username: E2E_ADMIN.user, password: E2E_ADMIN.password } });
  const admin = await ctx.newPage();
  const log = watch(admin);
  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(en.admin.title);
  await expect(admin.getByText(en.admin.pause.off)).toBeVisible();
  await admin.getByRole("button", { name: en.admin.pause.stop }).click();
  await expect(admin.getByText(en.admin.pause.on)).toBeVisible();
  expect(((await (await ctx.request.get("/api/config")).json()) as { jeda: boolean }).jeda).toBe(true);
  await admin.getByRole("button", { name: en.admin.pause.resume }).click();
  await expect(admin.getByText(en.admin.pause.off)).toBeVisible();

  await admin.getByLabel(en.admin.invites.label).fill("pilot group");
  await admin.getByRole("button", { name: en.admin.invites.create }).click();
  await expect(admin.locator(".admin-code")).toHaveText(/New code: [A-Z0-9]{6}/);
  await expect(admin.locator(".admin-rows")).toContainText("pilot group");
  await expectFloor(admin);
  await admin.setViewportSize(NARROW);
  await expectFloor(admin);
  await evidence(admin, "admin-320");
  log.expectClean();
  await ctx.close();
});

test("a phone gets a short proof wall: the newest ten rows of each list, and the rest by the button", async ({ page }) => {
  const hash = (i: number) => "0x" + i.toString(16).padStart(64, "0");
  const payments = Array.from({ length: 100 }, (_, i) => ({
    paymentHash: hash(i + 1), kind: "T2", amount: 2e8, result: "paid", lockedAt: 1.7e12 - i * 6e4, decidedAt: 1.7e12, paidAt: 1.7e12 + 500, settleMs: 500, automated: i % 2 === 0,
  }));
  const channels = Array.from({ length: 40 }, (_, i) => ({ fundingTxHash: hash(900 + i), openedAt: 1.7e12 - i * 6e4, automated: true }));
  await page.route("**/api/live", (route) => json(route, { ...liveBody(payments, 37), channels }));
  const rows = page.locator(".pay-table tbody tr");
  const links = page.locator(".chain-list li");
  const line = (n: number) => page.locator(".live-list").getByText(en.live.shown.replace("{shown}", String(n)).replace("{total}", "137"));
  await page.setViewportSize(devices["iPhone 13"].viewport);
  await page.goto("/live");
  await expect(rows).toHaveCount(10);
  await expect(links).toHaveCount(10);
  await expect(line(10)).toBeVisible();
  await expectFloor(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(5000);
  if (process.env.SESEN_EVIDENCE_DIR) await page.screenshot({ path: `${process.env.SESEN_EVIDENCE_DIR}/live-${test.info().project.name}-full.png`, fullPage: true });
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ms.live.title);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(5000);
  await page.setViewportSize(NARROW);
  await expectFloor(page);
  await page.setViewportSize(devices["iPhone 13"].viewport);
  await page.getByRole("button", { name: "EN" }).click();
  const more = page.getByRole("button", { name: en.live.morePayments });
  await more.scrollIntoViewIfNeeded();
  await evidence(page, "phone-show-more");
  await more.click();
  await expect(rows).toHaveCount(20);
  await expect(line(20)).toBeVisible();
  // The next poll keeps the rows that were opened.
  await page.waitForResponse("**/api/live");
  await expect(rows).toHaveCount(20);
  for (let n = 30; n <= 100; n += 10) {
    await more.click();
    await expect(rows).toHaveCount(n);
  }
  await expect(more).toHaveCount(0);
  await page.getByRole("button", { name: en.live.moreChannels }).click();
  await expect(links).toHaveCount(20);
});
