import { createHash } from "node:crypto";
import { expect, test, type Route } from "@playwright/test";
import { en, expectFloor, ms, watch } from "./helpers";

// Proof wall preimage check (ADR 0037). Frozen fixtures: one paid row whose preimage hashes to its payment hash, one paid
// row whose hash was changed, one cancelled row. The browser computes sha256 itself; the page only compares.
const PRE = "0x" + "cd".repeat(32);
const HASH = "0x" + createHash("sha256").update(Buffer.from(PRE.slice(2), "hex")).digest("hex");
const WRONG = HASH.slice(0, -1) + (HASH.endsWith("0") ? "1" : "0");
const OTHER = "0x" + "fa".repeat(32);
const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const row = (paymentHash: string, extra: Record<string, unknown>) => ({ paymentHash, kind: "T2", amount: 2e8, lockedAt: 1.7e12, decidedAt: 1.7e12 + 9e3, automated: false, ...extra });
const body = {
  totals: { locks: 3, paid: 2, paidAmount: 4e8, notPaid: 1, channels: 0, automatedPaid: 0 },
  payments: [
    row(HASH, { result: "paid", paidAt: 1.7e12 + 9.5e3, settleMs: 500, preimage: PRE }),
    row(WRONG, { result: "paid", paidAt: 1.7e12 + 9.5e3, settleMs: 500, preimage: PRE }),
    row(OTHER, { result: "not_paid", paidAt: null, settleMs: null }),
  ],
  channels: [],
  refreshMs: 60_000,
  rowsStep: 10,
};

test("a paid row's Check hashes the preimage in the browser; a changed hash fails; a cancelled row has no preimage", async ({ page }) => {
  const log = watch(page);
  await page.route("**/api/live", (route) => json(route, body));
  await page.goto("/live");
  await expect(page.getByText(en.live.checkLead)).toBeVisible();
  const rows = page.locator(".pay-table tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(2).getByRole("button", { name: en.live.check.run })).toHaveCount(0);
  await expect(rows.nth(0).locator(`[title="${PRE}"]`)).toBeVisible();
  await rows.nth(0).getByRole("button", { name: en.live.check.run }).click();
  await expect(rows.nth(0).getByRole("status")).toHaveText(en.live.check.match);
  await rows.nth(1).getByRole("button", { name: en.live.check.run }).click();
  await expect(rows.nth(1).getByRole("status")).toHaveText(en.live.check.mismatch);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("button", { name: "BM" }).click();
  await expect(rows.nth(0).getByRole("status")).toHaveText(ms.live.check.match);
  await expectFloor(page);
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await rows.nth(0).screenshot({ path: `${dir}/live-preimage-${test.info().project.name}.png` });
  log.expectClean();
});
