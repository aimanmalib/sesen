#!/usr/bin/env node
// Still frames of the REAL product for the demo video (PRD 12 V9): the live site as it is, read only. Phone screens in
// WebKit (iPhone 13), the proof wall and requester pages in Chromium at 1440 x 900, each in dark and light.
//   node scripts/capture-video.mjs [--url https://sesen.sasateguh.com] [--out <folder>]
// SESEN_PILOT_CODE=<code> adds the pilot consent screen (/work?pilot=<code>); the code is never written to a file name
// or printed. --desktop-scale 2 captures the desktop pages at device scale factor 2 (2880 x 1800) for the 1080p film.
// Nothing is submitted: the script only opens pages, so no seed, task or invite use is spent.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, devices, webkit } from "@playwright/test";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg("--url", "https://sesen.sasateguh.com").replace(/\/$/, "");
const out = resolve(arg("--out", process.env.SESEN_CAPTURE_DIR ?? "dalaman/captures"));
mkdirSync(out, { recursive: true });

const desktopScale = Number(arg("--desktop-scale", "1"));
const pilot = process.env.SESEN_PILOT_CODE?.trim();
const shots = [
  { engine: webkit, device: devices["iPhone 13"], tag: "phone", pages: [["home", "/"], ["work", "/work"], ...(pilot ? [["consent", `/work?pilot=${encodeURIComponent(pilot)}`, ".consent"]] : []), ["live", "/live"]] },
  { engine: chromium, device: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: desktopScale }, tag: "desktop", pages: [["home", "/"], ["live", "/live"], ["how", "/how"], ["real", "/real"], ["request", "/request"]] },
];

let failed = 0;
for (const s of shots) {
  const browser = await s.engine.launch();
  for (const theme of ["dark", "light"]) {
    const ctx = await browser.newContext({ ...s.device, serviceWorkers: "block" });
    // The judge guide stays hidden so each frame shows the page itself.
    await ctx.addInitScript((t) => {
      localStorage.setItem("sesen.theme", t);
      localStorage.setItem("sesen.guide", "hidden");
    }, theme);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [name, path, focus] of s.pages) {
      const res = await page.goto(base + path, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500); // the one authored entrance settles
      if (focus) await page.locator(focus).evaluate((el) => el.scrollIntoView({ block: "start" }));
      const overflow = await page.locator("html").evaluate((el) => el.scrollWidth - el.clientWidth);
      const file = `${out}/${s.tag}-${theme}-${name}.png`;
      await page.screenshot({ path: file });
      const ok = res?.status() === 200 && overflow <= 0;
      if (!ok) failed++;
      console.log(`${ok ? "ok  " : "FAIL"} ${s.tag} ${theme} ${name} http=${res?.status()} overflow=${overflow} -> ${file}`);
    }
    if (errors.length) {
      failed++;
      console.log(`FAIL ${s.tag} ${theme} page errors: ${errors.join(" | ")}`);
    }
    await ctx.close();
  }
  await browser.close();
}
process.exit(failed ? 1 : 0);
