import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { en, expectFloor, ms } from "./helpers";
import { stubApi } from "./stub-setup";
import { stubWorker } from "./stub-worker";

// After each step on a phone the next one opens with its whole title on the screen (lib/step-top.ts). Screens are the
// stand-in node and stubbed endpoints of the onboarding and worker specs.
test.describe.configure({ timeout: 90_000 });
test.beforeEach(({ page }) => page.setViewportSize(devices["iPhone 13"].viewport));

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/step-${test.info().project.name}-${name}.png`, fullPage: false });
};
/** The title is wholly inside the screen, and in its upper half, so what follows it is on the screen too. */
async function expectTitle(page: Page, title: Locator, name: string) {
  await expect(title).toBeVisible();
  await expect
    .poll(() => title.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return b.top >= 0 && b.bottom <= window.innerHeight / 2;
    }), { message: `title of "${name}" cut off or low on the screen` })
    .toBe(true);
  await evidence(page, name);
}

for (const lang of ["en", "ms"] as const) {
  test(`setup on a phone: form, quiz, then the ready wallet each open with their title (${lang})`, async ({ page }) => {
    const copy = lang === "en" ? en : ms;
    await page.addInitScript((l) => localStorage.setItem("sesen.lang", l), lang);
    await stubApi(page);
    // The channel stays closed until the quiz is passed, so both screens are seen.
    let open = false;
    await page.route("**/api/workers/me/channel", (route) => (open ? route.fallback() : route.fulfill({ json: { ready: false, state: "Awaiting", channelId: null, fundingTxHash: null } })));
    await page.goto("/work");
    await expectTitle(page, page.getByRole("heading", { level: 1 }), `${lang}-1-form`);
    await page.locator("input[name=pseudonym]").fill("Kancil");
    await page.locator("input[name=invite]").fill("PILOT-1");
    await page.getByRole("button", { name: copy.work.start }).click();
    await expectTitle(page, page.getByRole("heading", { name: copy.quiz.title }), `${lang}-2-quiz`);
    for (const id of ["a", "b", "c", "d"]) await page.locator(".quiz-opt", { has: page.locator(`input[name=${id}]`) }).first().click();
    await page.getByRole("button", { name: copy.quiz.check }).click();
    await expectTitle(page, page.getByRole("heading", { name: copy.quiz.title }), `${lang}-3-setup`);
    await page.locator('.setup-step[data-step="ready"]').scrollIntoViewIfNeeded();
    open = true;
    await expectTitle(page, page.getByRole("heading", { name: copy.ready.title }), `${lang}-4-ready`);
    await expectFloor(page);
  });
}

test("the setup text is short, and the rest opens under More", async ({ page }) => {
  await stubApi(page);
  await page.goto("/work");
  await expect(page.getByText(en.work.more)).toBeHidden();
  await page.locator(".work-head .more summary").click();
  await expect(page.getByText(en.work.more)).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  await expectFloor(page);
});

/** Taps a button as after reading a long sentence: scrolled down to it, with the card's title already off the screen. */
async function tapLow(page: Page, button: Locator) {
  await button.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 60));
  await button.click();
}

test("tasks on a phone: practice, each sentence, paid and not paid open with the card's title", async ({ page }) => {
  await stubWorker(page, { practised: ["T2"] });
  const state = page.locator(".job-state");
  const start = page.getByRole("button", { name: en.task.start });
  await page.getByRole("radio", { name: en.task.kinds.T1 }).click();
  await start.click();
  await expectTitle(page, page.locator(".job-practice-title"), "5-practice");
  for (let i = 0; i < 4; i++) {
    await page.locator(".practice").getByText(`Ayat pertama ${i + 1}`).click();
    await tapLow(page, page.locator(".practice .btn-primary"));
    await expectTitle(page, page.locator(".job-practice-title"), `5-practice-${i + 2}`);
  }
  await page.getByRole("button", { name: en.practice.start }).click();
  for (let i = 0; i < 5; i++) {
    await expect(page.locator(".job").getByText(`Ayat pertama ${i + 1}`)).toBeVisible();
    await expectTitle(page, state, `6-sentence-${i + 1}`);
    await page.locator(".job").getByText(`Ayat pertama ${i + 1}`).click();
    await tapLow(page, page.locator(".job .btn-primary"));
  }
  await expect(page.locator(".job-stamp")).toHaveText(en.task.paid);
  await expectTitle(page, state, "7-paid");
  await tapLow(page, page.getByRole("button", { name: en.task.showFail }));
  await expect(page.locator(".job-stamp")).toHaveText(en.task.nothing);
  await expectTitle(page, state, "8-not-paid");
  await expectFloor(page);
});

test("the requester on a phone: the workspace and a new batch open with their title", async ({ page }) => {
  await page.goto("/request");
  await page.getByLabel(en.request.name).fill("Phone lab");
  await page.getByRole("button", { name: en.request.create }).click();
  await expectTitle(page, page.getByRole("heading", { level: 1, name: "Phone lab" }), "9-workspace");
  await page.locator(".req-file .btn").first().click();
  await page.getByRole("button", { name: en.request.form.create }).click();
  await expect(page.locator(".req-batch")).toHaveCount(1);
  await expectTitle(page, page.getByRole("heading", { name: en.request.batches }), "10-batch");
});
