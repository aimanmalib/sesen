#!/usr/bin/env node
// A recording of the live landing page for the README animation: Chromium at 1440 x 900, dark theme, read only (no form is
// sent, no seed or invite is spent). The hero phone replays the latest paid task once (content/hero-run.json) and stops on
// «paid»; the recording covers that run. Turn it into a GIF with ffmpeg (see docs/images/README.md).
//   node scripts/readme-hero.mjs [--url https://sesen.sasateguh.com] [--out <folder>] [--ms 7500]
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg("--url", "https://sesen.sasateguh.com").replace(/\/$/, "");
const out = resolve(arg("--out", "test-results/readme-hero"));
const total = Number(arg("--ms", "7500"));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const size = { width: 1440, height: 900 };
const ctx = await browser.newContext({ viewport: size, serviceWorkers: "block", recordVideo: { dir: out, size } });
await ctx.addInitScript(() => {
  localStorage.setItem("sesen.theme", "dark");
  localStorage.setItem("sesen.guide", "hidden");
});
const page = await ctx.newPage();
const res = await page.goto(base + "/", { waitUntil: "domcontentloaded" });
if (!res || res.status() !== 200) throw new Error(`home answered ${res?.status()}`);
await page.locator(".phone-screen").waitFor();
await page.waitForTimeout(total);
const phase = await page.locator(".phone-screen").getAttribute("data-phase");
const video = page.video();
await ctx.close();
await browser.close();
console.log(`recorded ${total} ms, last phase ${phase} -> ${video ? await video.path() : "no video"}`);
if (phase !== "paid") process.exit(1);
