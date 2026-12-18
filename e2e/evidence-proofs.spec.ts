import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { expectFloor, watch } from "./helpers";

// Payment proofs page (docs/decisions/0037). The rows are the committed export; the count is read from it, not fixed here.
const data = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../apps/web/public/evidence/proofs.json"), "utf8")) as { count: number };

test("the proofs page checks every exported row in the browser, and a changed hash fails its row", async ({ page }) => {
  const log = watch(page);
  await page.goto("/evidence/proofs.html");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Payment proofs");
  await expect(page.locator("tr[data-preimage]")).toHaveCount(data.count);
  await page.getByRole("button", { name: "Check every row" }).click();
  await expect(page.locator(".all-out")).toHaveText(`${data.count} of ${data.count} rows match`);
  // Change one character of the first row's hash: its own check must now fail.
  const first = page.locator("tr[data-preimage]").first();
  await first.evaluate((tr: HTMLElement) => {
    const h = tr.dataset.hash ?? "";
    tr.dataset.hash = h.slice(0, -1) + (h.endsWith("0") ? "1" : "0");
  });
  await first.getByRole("button", { name: "Check" }).click();
  await expect(first.locator(".out")).toHaveText("Does not match");
  await page.setViewportSize({ width: 320, height: 640 });
  await expectFloor(page);
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/evidence-proofs-${test.info().project.name}.png` });
  log.expectClean();
});
