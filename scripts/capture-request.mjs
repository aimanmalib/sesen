#!/usr/bin/env node
// Still frames of the requester flow on the LIVE site for the demo film: open a workspace, add the testnet demo credit,
// paste six sentences, see the cost, create the batch, launch it, download the JSONL. Chromium 1440 x 900 at 2x, dark.
//   node scripts/capture-request.mjs [--url https://sesen.sasateguh.com] [--out <folder>] [--theme dark|light]
// Unlike capture-video.mjs this WRITES to the live site: one workspace named «Film demo (Sesen team)» and one batch,
// paid from demo credit (CKB testnet, no value). The batch is ended right after the download so its tasks do not stay
// in the worker queue. Requester workspaces are not counted on the proof wall or in the pilot metrics.
// The six sentences were written for the film by the Sesen team: no scraped or personal text.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg("--url", "https://sesen.sasateguh.com").replace(/\/$/, "");
const out = resolve(arg("--out", process.env.SESEN_CAPTURE_DIR ?? "dalaman/captures"));
const theme = arg("--theme", "dark");
mkdirSync(out, { recursive: true });
const en = JSON.parse(readFileSync(new URL("../apps/web/src/locales/en.json", import.meta.url), "utf8"));
const R = en.request;

const sentences = [
  "Esok saya ada presentation pukul sepuluh pagi.",
  "Tolong check email sebelum lunch nanti.",
  "Assignment ni kena submit sebelum hari Jumaat.",
  "Kita jumpa dekat library lepas kelas.",
  "Bateri phone saya dah low sangat.",
  "Lecturer cakap quiz minggu depan dibatalkan.",
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, serviceWorkers: "block", acceptDownloads: true });
await ctx.addInitScript((t) => {
  localStorage.setItem("sesen.theme", t);
  localStorage.setItem("sesen.guide", "hidden");
}, theme);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name, el) => {
  if (el) await page.locator(el).first().evaluate((n) => n.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(700);
  const file = `${out}/request-${theme}-${name}.png`;
  await page.screenshot({ path: file });
  const overflow = await page.locator("html").evaluate((n) => n.scrollWidth - n.clientWidth);
  console.log(`ok   ${name} overflow=${overflow} -> ${file}`);
};

try {
  await page.goto(`${base}/request`, { waitUntil: "networkidle" });
  await page.getByLabel(R.name).fill("Film demo (Sesen team)");
  await page.getByRole("button", { name: R.create }).click();
  await page.locator(".req-balance").waitFor();
  await page.locator(".req-demo").click();
  await page.getByText(R.fund.notices.demoAdded).waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);

  await page.getByLabel(R.form.name).fill("Code-switch check");
  await page.getByRole("radio", { name: en.task.kinds.T2 }).click();
  const box = page.locator("textarea.req-text");
  await box.scrollIntoViewIfNeeded();
  await shot("1-empty", "textarea.req-text");
  await box.fill(sentences.join("\n"));
  await page.locator(".req-preview").waitFor({ timeout: 20000 });
  await shot("2-cost", ".req-preview");

  await page.getByRole("button", { name: R.form.create }).click();
  await page.locator(".req-batch").first().waitFor();
  await shot("3-draft", ".req-batch");
  await page.locator(".req-batch").first().getByRole("button", { name: R.launch }).click();
  await page.locator('.req-batch[data-status="running"]').first().waitFor({ timeout: 20000 });
  await shot("4-running", ".req-batch");

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: R.exportJsonl }).first().click()]);
  const file = `${out}/request-${theme}-export.jsonl`;
  await dl.saveAs(file);
  console.log(`ok   export ${dl.suggestedFilename()} -> ${file}`);
  await shot("5-export", ".req-batch");

  await page.locator(".req-batch").first().getByRole("button", { name: R.end }).click();
  await page.locator('.req-batch[data-status="ended"]').first().waitFor({ timeout: 20000 });
  console.log("ok   batch ended");
  writeFileSync(`${out}/request-${theme}-sentences.txt`, sentences.join("\n") + "\n");
} catch (e) {
  errors.push(String(e));
  await page.screenshot({ path: `${out}/request-${theme}-failed.png` }).catch(() => {});
}
await browser.close();
if (errors.length) {
  console.log(`FAIL ${errors.join(" | ")}`);
  process.exit(1);
}
