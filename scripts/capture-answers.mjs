#!/usr/bin/env node
// Still frames for the demo film, READ ONLY on the live site: a requester's answer table with the «scripted» marks
// and the note under it, and the pilot evidence page. Chromium 1440 x 900 at 2x, dark.
//   SESEN_WS_TOKEN_FILE=<file> node scripts/capture-answers.mjs --batch <name> --rows <first>-<last> [--out <folder>]
// The workspace token is read from the file and only used in the page address; it is never printed. Opening a batch's
// answers is a GET; nothing on the site changes. The workspace's secret link is masked in every frame.
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg("--url", "https://sesen.sasateguh.com").replace(/\/$/, "");
const out = resolve(arg("--out", "dalaman/captures"));
const batchName = arg("--batch", "");
const [first, last] = arg("--rows", "0-7").split("-").map(Number);
const en = JSON.parse(readFileSync(new URL("../apps/web/src/locales/en.json", import.meta.url), "utf8"));
const R = en.request;
const token = readFileSync(process.env.SESEN_WS_TOKEN_FILE ?? "", "utf8").trim();
if (!/^rq_[A-Za-z0-9_-]{20,}$/.test(token) || !batchName) {
  console.error("usage: SESEN_WS_TOKEN_FILE=<file> capture-answers.mjs --batch <name> --rows <a>-<b> [--out <dir>]");
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const mask = [".req-link-text"];

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: "dark", serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.goto(`${base}/request#${token}`, { waitUntil: "networkidle" });
  const target = page.locator(".req-batch").filter({ hasText: batchName }).first();
  await target.getByRole("button", { name: R.results.show }).click();
  const rows = target.locator(".req-table tbody tr");
  await rows.nth(last).waitFor({ timeout: 30_000 });
  await page.evaluate("document.fonts.ready");
  const top = await rows.nth(first).boundingBox();
  const bottom = await rows.nth(last).boundingBox();
  if (!top || !bottom) throw new Error("rows not on the page");
  await rows.nth(first).evaluate((n) => n.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/answers-rows.png`, mask: mask.map((s) => page.locator(s)), maskColor: "#8a8a8a" });
  const head = target.locator(".req-results").first();
  await head.evaluate((n) => n.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/answers-top.png`, mask: mask.map((s) => page.locator(s)), maskColor: "#8a8a8a" });
  const note = target.locator(".req-results > p.quiet").last();
  await note.evaluate((n) => n.scrollIntoView({ block: "end", behavior: "instant" }));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/answers-note.png`, mask: mask.map((s) => page.locator(s)), maskColor: "#8a8a8a" });
  await page.goto(`${base}/evidence/pilot.html`, { waitUntil: "networkidle" });
  await page.evaluate("document.fonts.ready");
  await page.screenshot({ path: `${out}/pilot-page.png` });
  console.log("PASS");
} catch (e) {
  console.error("FAILED:", String(e.message ?? e).replaceAll(token, "rq_***").slice(0, 400));
  process.exitCode = 1;
} finally {
  await browser.close();
}
