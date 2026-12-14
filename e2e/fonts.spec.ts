import { test } from "@playwright/test";
import { expectFloor, watch } from "./helpers";

// A slow font must not turn into a failed request: the floor check waits for the fonts the page asked for before it
// measures, so the next navigation never cancels a font that is still loading (seen once in WebKit on /live).
test("the floor check waits for slow web fonts, so leaving the page cancels no font request", async ({ page }) => {
  const log = watch(page);
  await page.route("**/*.woff2", async (route) => {
    await new Promise((done) => setTimeout(done, 1_500));
    await route.continue();
  });
  for (const path of ["/live", "/"]) {
    await page.goto(path);
    await expectFloor(page);
  }
  await page.goto("/how");
  log.expectClean();
});

// The proof wall renders its numbers (in the mono face) only when /api/live answers. A floor check that measures before
// that answer leaves the page with the data request and the mono font still in flight; the next navigation cancels them
// (seen in WebKit on /live, 14 Dec). The pages mark that region aria-busy until the first answer, and the check waits.
test("the floor check waits for a slow first answer from the proof wall, so leaving it cancels nothing", async ({ page }) => {
  const log = watch(page);
  await page.route("**/*.woff2", async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.continue();
  });
  await page.route("**/api/live", async (route) => {
    await new Promise((done) => setTimeout(done, 1_200));
    await route.continue();
  });
  for (const path of ["/live", "/"]) {
    await page.goto(path);
    await expectFloor(page);
  }
  await page.goto("/how");
  log.expectClean();
});
