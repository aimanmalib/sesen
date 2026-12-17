#!/usr/bin/env node
// Live smoke on the real domain and CKB testnet (PRD 6.4). Not part of the test gate: testnet is slow and changes.
//   SESEN_INVITE=<code> node scripts/asap-hidup.mjs [--url https://sesen.sasateguh.com] [--browser chromium|webkit]
//                                                   [--paid N] [--failed M]
// --paid / --failed (default 1 each) repeat the paid task and the failed check, for the H2/H3 runs with a kept profile.
// A fresh browser goes through worker onboarding to "ready" (seed and channel funding transactions checked on chain),
// passes the eligibility quiz, then does one paid task that must end PAID and one "show me a failed check" that must
// end with nothing moved. Prints step times, payment hashes and the settle time. The invite code is never printed.
// The smoke worker answers gold sentences from config/tugasan and leaves ordinary ones blank (its name starts "smoke-").
import { resolve } from "node:path";
import { chromium, devices, webkit } from "@playwright/test";
import { smokeWorker } from "./asap-worker.mjs";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const url = arg("--url", "https://sesen.sasateguh.com");
const engine = arg("--browser", "chromium");
const invite = process.env.SESEN_INVITE ?? "";
const count = (name) => {
  const n = Number(arg(name, "1"));
  if (!Number.isInteger(n) || n < 0 || n > 200) throw new Error(`${name} takes a whole number 0..200`);
  return n;
};
const paidRuns = count("--paid");
const failedRuns = count("--failed");
const t0 = Date.now();
const steps = [];
const mark = (step, extra = {}) => {
  const row = { step, s: Math.round((Date.now() - t0) / 100) / 10, ...extra };
  steps.push(row);
  console.log(JSON.stringify(row));
};

// --profile <dir> keeps the browser profile (node keys, session) so a later run resumes the same worker without a
// new seed; omit it for the fresh-browser run the PRD asks for. Keep the folder git-ignored (state/).
const profile = arg("--profile", "");
// --shots <dir> saves a screenshot of the task card when locked, paid and not paid (evidence; not committed).
const shots = arg("--shots", "");
const shot = async (p, name) => shots && (await p.locator(".job").screenshot({ path: resolve(shots, `${engine}-${name}.png`) }));
const kind = engine === "webkit" ? webkit : chromium;
const opts = engine === "webkit" ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } };
const context = profile ? await kind.launchPersistentContext(profile, opts) : await (await kind.launch()).newContext(opts);
const browser = { close: () => context.close() };
const page = context.pages()[0] ?? (await context.newPage());
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
// Kept for the failure line only: what the page said and which requests never got an answer.
const trail = [];
const keep = (s) => trail.push(s.slice(0, 200)) > 8 && trail.shift();
page.on("console", (m) => m.type() === "error" && keep(`console: ${m.text()}`));
page.on("requestfailed", (r) => keep(`request failed: ${r.method()} ${new URL(r.url()).pathname} ${r.failure()?.errorText ?? ""}`));
const w = smokeWorker(page, { invite, t0, mark, shot: (name) => shot(page, name) });
const paidSummary = async () => {
  const { payment_hash, settle_ms } = await w.paidTask();
  return { payment_hash, settle_ms };
};
let rc = 1;
try {
  await page.goto(`${url}/work`);
  await w.onboard(Boolean(profile));
  await w.passQuiz();
  mark("quiz_passed");
  for (let i = 0; i < paidRuns; i++) mark("task_paid", await paidSummary());
  for (let i = 0; i < failedRuns; i++) mark("task_failed", await w.failedTask());
  if (errors.length) throw new Error(`page errors: ${errors.join(" | ")}`);
  rc = 0;
} catch (e) {
  mark("failed", { error: String(e.message ?? e).slice(0, 300), trail });
} finally {
  console.log(JSON.stringify({ result: rc === 0 ? "PASS" : "FAIL", url, browser: engine, at: new Date(t0).toISOString(), steps }));
  await browser.close();
}
process.exit(rc);
