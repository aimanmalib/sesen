import { expect, test, type Page } from "@playwright/test";
import { en, expectFloor, ms, settleFonts } from "./helpers";
import { HASH } from "./stub-worker";

// The landing page's first screen on a laptop, and the product card that replays the latest paid task (ADR 0024).
// Stubbed payments are frozen fixtures.
const CANCELLED = "0x" + "fa".repeat(32);
const LAPTOP = { width: 1440, height: 900 };
const SHORT = `0x${HASH.slice(2, 12)}…${HASH.slice(-8)}`;

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/hero-${test.info().project.name}-${name}.png` });
};

async function stubLive(page: Page, automated: boolean, settleMs: number | null = 1219) {
  const base = { kind: "T2", lockedAt: 1.7e12, decidedAt: 1.7e12 + 9e3, automated };
  const payments = [
    { ...base, paymentHash: CANCELLED, amount: 7e8, result: "not_paid", paidAt: null, settleMs: null },
    { ...base, paymentHash: HASH, amount: 3e8, result: "paid", paidAt: 1.7e12 + 1e4, settleMs },
  ];
  const totals = { locks: 2, paid: 1, paidAmount: 3e8, notPaid: 1, channels: 1, automatedPaid: automated ? 1 : 0 };
  await page.route("**/api/live", (route) => route.fulfill({ json: { totals, payments, channels: [], refreshMs: 60_000, rowsStep: 10 } }));
}

test("on a 1440 x 900 laptop the first visit shows the headline, lead, main button and product card, in both languages", async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await stubLive(page, true);
  for (const [lang, copy] of [["en", en], ["ms", ms]] as const) {
    await page.goto("/");
    await page.evaluate((l) => localStorage.setItem("sesen.lang", l), lang);
    await page.reload();
    await expect(page.getByRole("complementary", { name: copy.guide.title })).toBeVisible();
    await expect(page.locator(".phone-screen")).toHaveAttribute("data-phase", "paid", { timeout: 15_000 });
    await settleFonts(page);
    for (const part of [".hero-title", ".hero .lead", ".hero .btn-primary", ".hero .phone"]) {
      const bottom = await page.locator(part).evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY);
      expect(bottom, `${part} bottom, ${lang}`).toBeLessThanOrEqual(LAPTOP.height);
    }
    await evidence(page, `fold-${lang}`);
  }
});

test("the product card replays the latest paid task from /api/live and drops the example label", async ({ page }) => {
  await stubLive(page, true);
  await page.goto("/");
  const card = page.getByRole("figure", { name: en.phone.labelLive });
  await expect(card.locator(".phone-screen")).toHaveAttribute("data-phase", "paid", { timeout: 15_000 });
  // The newest payment in the list was cancelled; the card shows the newest one that was paid.
  await expect(card.locator(".task-hash")).toContainText(SHORT);
  await expect(card.locator(".amount")).toHaveText(/^3\s?CKB$/);
  await expect(card.getByText(en.phone.settled.replace("{ms}", "1,219"))).toBeVisible();
  await expect(card.getByText(en.phone.liveScripted)).toBeVisible();
  await expect(page.getByText(en.phone.example)).toHaveCount(0);
  await expectFloor(page);
  await card.scrollIntoViewIfNeeded();
  await evidence(page, "card");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.getByText(ms.phone.liveScripted)).toBeVisible();
  await expectFloor(page);
});

test("a task paid to a person is not called scripted, and a missing settle time is left out", async ({ page }) => {
  await stubLive(page, false, null);
  await page.goto("/");
  const card = page.getByRole("figure", { name: en.phone.labelLive });
  await expect(card.locator(".phone-screen")).toHaveAttribute("data-phase", "paid", { timeout: 15_000 });
  await expect(card.getByText(en.phone.live, { exact: true })).toBeVisible();
  await expect(card.locator(".task-count")).toHaveText(en.phone.answering.replace("{done}", "5").replace("{total}", "5"));
});

test("with /api/live failing or silent, the card plays the labelled example", async ({ page }) => {
  let silent = false;
  await page.route("**/api/live", (route) => (silent ? undefined : route.fulfill({ status: 503, body: "" })));
  for (silent of [false, true]) {
    await page.goto("/");
    const card = page.getByRole("figure", { name: en.phone.label });
    await expect(card.getByText(en.phone.example)).toBeVisible();
    await expect(card.locator(".phone-screen")).toHaveAttribute("data-phase", "paid", { timeout: 15_000 });
    await expect(card.locator(".task-hash")).not.toContainText(SHORT);
  }
});
