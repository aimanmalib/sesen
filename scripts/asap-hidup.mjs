#!/usr/bin/env node
// Live smoke on the real domain and CKB testnet (PRD 6.4). Not part of the test gate: testnet is slow and changes.
//   SESEN_INVITE=<code> node scripts/asap-hidup.mjs [--url https://sesen.sasateguh.com] [--browser chromium|webkit]
//                                                   [--paid N] [--failed M]
// --paid / --failed (default 1 each) repeat the paid task and the failed check, for the H2/H3 runs with a kept profile.
// A fresh browser goes through worker onboarding to "ready" (seed and channel funding transactions checked on chain),
// passes the eligibility quiz, then does one paid task that must end PAID and one "show me a failed check" that must
// end with nothing moved. Prints step times, payment hashes and the settle time. The invite code is never printed.
// The smoke worker answers gold sentences from config/tugasan and leaves ordinary ones blank (its name starts "smoke-").
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";
import { chromium, devices, webkit } from "@playwright/test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (...p) => JSON.parse(readFileSync(resolve(root, ...p), "utf8"));
const config = readJson("config", "sesen.json");
const quiz = readJson("config", "kuiz-kelayakan.json");
const t2 = readJson("config", "tugasan", "t2-rojak.json");
// Gold and practice sentences with their English words; a new worker meets the four T2 practice items first.
const gold = new Map([...t2.emas, ...t2.kuiz].map((g) => [g.teks.split(/\s+/).join(" "), g.inggeris]));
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
let rc = 1;
try {
  await page.goto(`${url}/work`);
  const form = page.getByRole("button", { name: /start setup/i });
  await Promise.race([form.waitFor(), page.locator(".setup-step").first().waitFor()]);
  if (await form.count()) {
    await page.getByLabel(/short name/i).fill(`smoke-${t0.toString(36)}`);
    // The invite field appears once /api/config has loaded, which can come after the button on a distant network.
    if (invite) await page.getByLabel(/invite code/i).waitFor({ timeout: 60_000 });
    if (await page.getByLabel(/invite code/i).count()) await page.getByLabel(/invite code/i).fill(invite);
    await form.click();
  }
  mark(profile ? "started_or_resumed" : "started", { cross_origin_isolated: await page.evaluate(() => globalThis.crossOriginIsolated) });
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
  await passQuiz(page);
  mark("quiz_passed");
  for (let i = 0; i < paidRuns; i++) mark("task_paid", await paidTask(page));
  for (let i = 0; i < failedRuns; i++) mark("task_failed", await failedTask(page));
  if (errors.length) throw new Error(`page errors: ${errors.join(" | ")}`);
  rc = 0;
} catch (e) {
  mark("failed", { error: String(e.message ?? e).slice(0, 300), trail });
} finally {
  console.log(JSON.stringify({ result: rc === 0 ? "PASS" : "FAIL", url, browser: engine, at: new Date(t0).toISOString(), steps }));
  await browser.close();
}
process.exit(rc);

async function passQuiz(p) {
  const begin = p.getByRole("button", { name: /start a paid task|do another task/i });
  // A resumed worker passed before; give the page a moment to show the task card instead of the quiz.
  await Promise.race([begin.first().waitFor({ timeout: 15_000 }), p.locator(".quiz-opt").first().waitFor({ timeout: 15_000 })]).catch(() => undefined);
  if (await begin.count()) return;
  for (const q of quiz.soalan) await p.locator(".quiz-opt", { has: p.locator(`input[name="${q.id}"]`) }).nth(q.jawapan).click();
  await p.getByRole("button", { name: /check my answers/i }).click();
  await begin.first().waitFor({ timeout: 60_000 });
}

/** Taps the English words of the sentence on screen, as the template marks them. */
async function tapEnglish(p) {
  const words = await p.locator(".job-word").allInnerTexts();
  const english = gold.get(words.join(" ")) ?? [];
  for (const [k, w] of words.entries()) if (english.includes(w)) await p.locator(".job-word").nth(k).click();
}

/** The T2 practice (four unpaid items) shows before a new worker's first paid task. */
async function passPractice(p) {
  const total = t2.kuiz.length;
  for (let i = 0; i < total; i++) {
    await tapEnglish(p);
    await p.getByRole("button", { name: i < total - 1 ? /next item/i : /check my answers/i }).click();
  }
  mark("practice_passed");
  await p.locator(".practice").getByRole("button", { name: /start a paid task/i }).click();
}

async function lockTask(p, button) {
  await p.getByRole("button", { name: button }).click();
  const locked = p.locator(".job-state", { hasText: /LOCKED FOR YOU/ });
  const stopped = p.locator(".job[data-phase=error]");
  const practice = p.locator(".job[data-phase=practice] .job-word");
  await Promise.race([locked.waitFor({ timeout: 5 * 60_000 }), stopped.waitFor({ timeout: 5 * 60_000 }), practice.first().waitFor({ timeout: 5 * 60_000 })]);
  if (await practice.count()) {
    await passPractice(p);
    await Promise.race([locked.waitFor({ timeout: 5 * 60_000 }), stopped.waitFor({ timeout: 5 * 60_000 })]);
  }
  if (await stopped.count()) throw new Error(`task did not lock: ${await stopped.innerText()}`);
  const at = Date.now();
  await shot(p, button.source.includes("start") ? "locked" : "locked-2");
  return { lockedAt: at, hash: await p.locator(".job-hash").getAttribute("title") };
}

async function outcome(p) {
  const stamp = p.locator(".job-stamp");
  const stopped = p.locator(".job[data-phase=error]");
  await Promise.race([stamp.waitFor({ timeout: 5 * 60_000 }), stopped.waitFor({ timeout: 5 * 60_000 })]);
  if (await stopped.count()) throw new Error(`task stopped: ${await stopped.innerText()}`);
  return { stamp: await stamp.innerText(), text: await p.locator(".job-body").innerText() };
}

async function paidTask(p) {
  const { lockedAt, hash } = await lockTask(p, /start a paid task|do another task/i);
  const total = await p.locator(".job-cell").count();
  for (let i = 0; i < total; i++) {
    await tapEnglish(p);
    if (i < total - 1) await p.getByRole("button", { name: /next sentence/i }).click();
  }
  // The check refuses answers sent faster than the task minimum (config).
  const wait = config.masa_minimum_tugasan_s * 1000 + 2000 - (Date.now() - lockedAt);
  if (wait > 0) await p.waitForTimeout(wait);
  await p.getByRole("button", { name: /send answers/i }).click();
  const o = await outcome(p);
  await shot(p, "paid");
  if (o.stamp !== "PAID") throw new Error(`expected PAID, got ${o.stamp}: ${o.text}`);
  return { payment_hash: hash, settle_ms: Number(o.text.match(/(\d+) ms/)?.[1] ?? NaN) };
}

async function failedTask(p) {
  const { hash } = await lockTask(p, /do another task/i);
  await p.getByRole("button", { name: /show me a failed check/i }).click();
  const o = await outcome(p);
  await shot(p, "not-paid");
  if (o.stamp !== "Nothing moved") throw new Error(`expected Nothing moved, got ${o.stamp}: ${o.text}`);
  return { payment_hash: hash, reason: o.text.match(/Why:\s*(.+)/)?.[1] ?? null };
}
