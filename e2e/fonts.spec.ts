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
