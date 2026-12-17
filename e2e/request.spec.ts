import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { en, expectFloor, ms, watch } from "./helpers";

// The requester workspace (PRD 3.1 step 6) on the real API and an in-memory database: open a workspace, demo credit,
// a batch from pasted lines, launch / pause, export; the Fiber funding invoice is stubbed (no node in this server).
// Items are frozen fixtures written here, not owner data; amounts are read from the API, never written in the test.
const R = en.request;
const LINES = ["Berapa harga pakej A?", "Barang sampai rosak.", "Nak tempah untuk Sabtu.", "Macam mana nak reset kata laluan?", "Terima kasih banyak!", "Ada diskaun pelajar?"];

const evidence = async (page: Page, name: string) => {
  const dir = process.env.SESEN_EVIDENCE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/request-${test.info().project.name}-${name}.png`, fullPage: true });
};

async function openWorkspace(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("link", { name: en.hero.data }).click();
  await expect(page).toHaveURL(/\/request$/);
  await page.getByLabel(R.name).fill(name);
  await page.getByRole("button", { name: R.create }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("a requester opens a workspace, adds demo credit, creates, launches and exports a batch", async ({ page, browser }) => {
  const seen = watch(page);
  await openWorkspace(page, "Malay NLP lab");
  const balance = page.locator(".req-balance");
  await expect(balance).toHaveText(/^0\s?CKB$/);

  // The secret link carries the token in the fragment and opens the same workspace in a fresh browser.
  const link = (await page.locator(".req-link-text").first().textContent()) ?? "";
  expect(link).toMatch(/\/request#rq_[A-Za-z0-9_-]{40,}$/);

  await page.getByRole("button", { name: /DEMO/ }).click();
  await expect(page.getByRole("status")).toHaveText(R.fund.notices.demoAdded);
  await expect(balance).not.toHaveText(/^0\s?CKB$/);

  // No practice quiz in this browser: the form opens on the configured kind, listed first.
  const { peminta } = JSON.parse(readFileSync("config/sesen.json", "utf8")) as { peminta: { templat_lalai: keyof typeof en.task.kinds } };
  const kinds = page.getByRole("radiogroup", { name: R.form.template }).getByRole("radio");
  await expect(kinds.first()).toHaveText(en.task.kinds[peminta.templat_lalai]);
  await expect(kinds.first()).toHaveAttribute("aria-checked", "true");

  await page.getByLabel(R.form.name).fill("Intent sample");
  await page.getByRole("radio", { name: en.task.kinds.T3 }).click();
  await page.getByLabel(R.form.items).fill(LINES.join("\n"));
  const preview = page.locator(".req-preview");
  await expect(preview).toContainText(`${LINES.length} items`);
  await expect(page.locator(".req-preview-total")).toHaveText(/\d.*CKB/);
  await evidence(page, "preview");
  await page.getByRole("button", { name: R.form.create }).click();

  const row = page.locator(".req-batch").filter({ hasText: "Intent sample" });
  await expect(row.locator(".req-status")).toHaveText(R.status.draft);
  await expect(row).toContainText(R.fig.doneValue.replace("{done}", "0").replace("{wanted}", String(LINES.length * 3)));
  await row.getByRole("button", { name: R.launch }).click();
  await expect(row.locator(".req-status")).toHaveText(R.status.running);
  await evidence(page, "running");
  await row.getByRole("button", { name: R.pause }).click();
  await expect(row.locator(".req-status")).toHaveText(R.status.paused);

  const [download] = await Promise.all([page.waitForEvent("download"), row.getByRole("button", { name: R.exportJsonl }).click()]);
  expect(download.suggestedFilename()).toMatch(/^sesen-batch-\d+\.jsonl$/);
  const rows = readFileSync((await download.path()) as string, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { content: { teks: string }; votes: unknown[] });
  expect(rows.map((r) => r.content.teks)).toEqual(LINES);
  expect(rows.every((r) => r.votes.length === 0)).toBe(true);

  // Reload: this browser remembers the workspace. A fresh browser opens it from the link alone.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Malay NLP lab" })).toBeVisible();
  const other = await browser.newContext();
  const fresh = await other.newPage();
  await fresh.goto(link);
  await expect(fresh.getByRole("heading", { level: 1, name: "Malay NLP lab" })).toBeVisible();
  await expect(fresh).toHaveURL(/\/request$/);
  await other.close();
  seen.expectClean();
});

test("problems name their line, a Fiber invoice credits the workspace when paid, and the page fits 320 px in Malay", async ({ page }) => {
  const seen = watch(page);
  const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  let paid = false;
  const invoice = { paymentHash: "0x" + "ab".repeat(32), invoice: "fibt5000000000" + "q".repeat(120), amount: 50e8, status: "open", expiresAt: Date.now() + 3600e3 };
  await page.route("**/api/requester", async (route) => json(route, 200, { ...(await (await route.fetch()).json()), fiber: true }));
  await page.route("**/api/requester/invoices", (route) =>
    route.request().method() === "POST"
      ? json(route, 201, invoice)
      : json(route, 200, { balance: paid ? 50e8 : 0, invoices: [{ ...invoice, status: paid ? "paid" : "open" }] }),
  );
  await openWorkspace(page, "Kumpulan ujian");

  await page.getByLabel(R.form.name).fill("Rojak");
  await page.getByRole("radio", { name: en.task.kinds.T1 }).click();
  await page.getByLabel(R.form.items).fill("Hello | Halo | Hai\nonly one part\nHello | Halo | Hai");
  const problems = page.locator(".req-problems li");
  await expect(problems).toHaveText([R.form.problems.fields.replace("{line}", "2"), R.form.problems.duplicate.replace("{line}", "3")]);
  await expect(page.getByRole("button", { name: R.form.create })).toBeDisabled();

  await page.getByRole("button", { name: R.fund.fiber }).click();
  await page.getByLabel(R.fund.amount).fill("50");
  await page.getByRole("button", { name: R.fund.issue }).click();
  await expect(page.locator(".req-invoice-state")).toHaveText(/^Waiting for 50\s?CKB$/);
  await expect(page.locator(".req-invoice .req-link-text")).toHaveText(invoice.invoice);
  paid = true;
  await expect(page.locator(".req-invoice-state")).toHaveText(/^50\s?CKB received$/);

  await page.setViewportSize({ width: 320, height: 720 });
  await page.getByRole("button", { name: "BM" }).click();
  await expect(page.getByRole("heading", { level: 2, name: ms.request.batches, exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 600));
  await expectFloor(page);
  await evidence(page, "320-ms");
  seen.expectClean();
});

test("a requester takes unused Fiber money back by pasting an invoice from their own node", async ({ page }) => {
  // The one refused invoice below answers 422 on purpose.
  const seen = watch(page, (url, status) => url.endsWith("/api/requester/withdrawals") && status === 422);
  const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const W = R.withdraw;
  let sent = false;
  const withdrawal = { id: 1, paymentHash: "0x" + "cd".repeat(32), amount: 30e8, status: "pending" };
  await page.route("**/api/requester", async (route) =>
    json(route, 200, { ...(await (await route.fetch()).json()), fiber: true, withdrawable: sent ? 0 : 30e8 }),
  );
  await page.route("**/api/requester/withdrawals", (route) => {
    if (route.request().method() === "GET") return json(route, 200, { balance: 0, withdrawable: 0, withdrawals: [{ ...withdrawal, status: "paid" }] });
    const { invoice } = route.request().postDataJSON() as { invoice: string };
    if (invoice === "wrong") return json(route, 422, { error: "bad_invoice" });
    sent = true;
    return json(route, 201, { withdrawal, balance: 0, withdrawable: 0 });
  });
  await openWorkspace(page, "Withdraw lab");

  await expect(page.locator(".req-withdraw")).toContainText(/30\s?CKB can go back/);
  await page.getByRole("button", { name: W.open }).click();
  const field = page.getByLabel(W.invoice);
  await field.fill("wrong");
  await page.getByRole("button", { name: W.send }).click();
  await expect(page.locator(".req-withdraw .wallet-notice")).toHaveText(W.notices.badInvoice);

  await field.fill("fibt3000000000" + "q".repeat(120));
  await page.getByRole("button", { name: W.send }).click();
  // Pending first, then the poll reports the node's Success; the panel then says nothing is left to take back.
  await expect(page.locator(".req-withdraw-state")).toHaveText(/^30\s?CKB sent to your node$/);
  await expect(page.locator(".req-withdraw")).toContainText(W.none);
  await expect(page.getByRole("button", { name: W.open })).toHaveCount(0);
  await evidence(page, "withdraw");
  await page.setViewportSize({ width: 320, height: 720 });
  await expectFloor(page);
  seen.expectClean();
});
