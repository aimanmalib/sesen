import { expect, test, type Page } from "@playwright/test";
import { en, expectFloor, ms, settleFonts, watch } from "./helpers";

// The landing page's first screen in each project's own viewport (WebKit iPhone 13 390 x 664, Chromium 1440 x 900):
// both ways in come before the product card, and the judge guide is one touch row (ADR 0026).
const GUIDE_ROW_MAX = 44;

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/first-screen-${test.info().project.name}-${name}.png` });
};

const top = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

for (const [lang, copy] of [["en", en], ["ms", ms]] as const) {
  test(`first visit (${lang}): both ways in are on the first screen, above the product card, under a one-row guide`, async ({ page }) => {
    // The language is set before the first load: a reload would cut off that load's requests.
    await page.addInitScript((l) => localStorage.setItem("sesen.lang", l), lang);
    const log = watch(page);
    await page.goto("/");
    await settleFonts(page);
    const hero = page.locator(".hero");
    const worker = hero.getByRole("link", { name: copy.hero.primary });
    const data = hero.getByRole("link", { name: copy.hero.data });
    await expect(worker).toBeInViewport({ ratio: 1 });
    await expect(data).toBeInViewport({ ratio: 1 });
    const card = await top(page, "figure.device");
    for (const [name, link] of [["worker", worker], ["data", data]] as const) {
      const box = await link.boundingBox();
      expect(box, `${name} link has a box`).not.toBeNull();
      // On a phone the card follows the buttons; on a laptop it stands beside them, so only its column moves.
      if (page.viewportSize()!.width < 1024) expect(box!.y + box!.height, `${name} above the card`).toBeLessThanOrEqual(card);
    }
    const guide = page.getByRole("complementary", { name: copy.guide.title });
    await expect(guide).toBeVisible();
    const row = await guide.locator(".guide-bar").boundingBox();
    expect(row!.height).toBeLessThanOrEqual(GUIDE_ROW_MAX);
    // The card says in one sentence what «Locked for you» means.
    await expect(page.locator("figure.device").getByText(copy.phone.lockedNote)).toBeVisible();
    await evidence(page, lang);
    await expectFloor(page);
    log.expectClean();
  });
}
