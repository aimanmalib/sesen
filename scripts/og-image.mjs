#!/usr/bin/env node
// Link preview image (PRD 12 M6): a 1200x630 capture of the real landing page, dark theme, first screen.
//   node scripts/og-image.mjs <url> [out=apps/web/public/og.png]
// Fails when the file is 300 KB or larger (link previews drop bigger images).
import { statSync } from "node:fs";
import { chromium } from "@playwright/test";

const url = process.argv[2];
const out = process.argv[3] ?? "apps/web/public/og.png";
if (!url) {
  console.error("usage: node scripts/og-image.mjs <url> [out]");
  process.exit(2);
}
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: "dark", locale: "en-US" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url, { waitUntil: "networkidle" });
  // Zoom out so the phone frame and its "Example only" caption both fit: the preview must not pass the sample as real.
  /* global document */
  await page.evaluate((z) => { document.documentElement.style.zoom = String(z); }, Number(process.env.OG_ZOOM ?? 0.68));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out, type: "png" });
} finally {
  await browser.close();
}
const kb = statSync(out).size / 1024;
console.log(`${out} ${kb.toFixed(0)} KB`);
if (kb >= 300) process.exit(1);
