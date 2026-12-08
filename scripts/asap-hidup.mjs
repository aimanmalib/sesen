#!/usr/bin/env node
// Live smoke on the real domain and CKB testnet (PRD 6.4). Not part of the test gate: testnet is slow and changes.
//   SESEN_INVITE=<code> node scripts/asap-hidup.mjs [--url https://sesen.sasateguh.com] [--browser chromium|webkit]
// Stage covered now: a fresh browser goes through worker onboarding to "ready". Prints step times and the seed and
// channel funding transaction hashes, then checks both are committed on chain. The invite code is never printed.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";
import { chromium, devices, webkit } from "@playwright/test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(readFileSync(resolve(root, "config", "sesen.json"), "utf8"));
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const url = arg("--url", "https://sesen.sasateguh.com");
const engine = arg("--browser", "chromium");
const invite = process.env.SESEN_INVITE ?? "";
const t0 = Date.now();
const steps = [];
const mark = (step, extra = {}) => {
  const row = { step, s: Math.round((Date.now() - t0) / 100) / 10, ...extra };
  steps.push(row);
  console.log(JSON.stringify(row));
};

const browser = await (engine === "webkit" ? webkit : chromium).launch();
const context = await browser.newContext(engine === "webkit" ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
let rc = 1;
try {
  await page.goto(`${url}/work`);
  await page.getByRole("button", { name: /start setup/i }).waitFor();
  await page.getByLabel(/short name/i).fill(`smoke-${t0.toString(36)}`);
  if (await page.getByLabel(/invite code/i).count()) await page.getByLabel(/invite code/i).fill(invite);
  await page.getByRole("button", { name: /start setup/i }).click();
  mark("started", { cross_origin_isolated: await page.evaluate(() => globalThis.crossOriginIsolated) });
  for (const id of ["node", "seed", "channel", "ready"]) {
    const done = page.locator(`.setup-step[data-step="${id}"][data-state="done"]`);
    const failed = page.locator(".setup-error");
    await Promise.race([done.waitFor({ timeout: 15 * 60_000 }), failed.waitFor({ timeout: 15 * 60_000 })]);
    if (!(await done.count())) {
      const at = await page.locator('.setup-step[data-state="working"]').getAttribute("data-step").catch(() => id);
      throw new Error(`setup error at ${at ?? id}: ${await failed.innerText()}`);
    }
    mark(`${id}_done`);
  }
  const hashOf = async (id) => (await page.locator(`.setup-step[data-step="${id}"] .tx-link`).getAttribute("href")).match(/0x[0-9a-f]{64}/)[0];
  const seedTx = await hashOf("seed");
  const fundingTx = await hashOf("channel");
  const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });
  const status = async (h) => (await client.getTransaction(h))?.status ?? "unknown";
  const result = { seed_tx: seedTx, seed_status: await status(seedTx), funding_tx: fundingTx, funding_status: await status(fundingTx) };
  mark("chain_checked", result);
  if (result.seed_status !== "committed" || result.funding_status !== "committed") throw new Error("a transaction is not committed");
  if (errors.length) throw new Error(`page errors: ${errors.join(" | ")}`);
  rc = 0;
} catch (e) {
  mark("failed", { error: String(e.message ?? e).slice(0, 300) });
} finally {
  console.log(JSON.stringify({ result: rc === 0 ? "PASS" : "FAIL", url, browser: engine, at: new Date(t0).toISOString(), steps }));
  await browser.close();
}
process.exit(rc);
