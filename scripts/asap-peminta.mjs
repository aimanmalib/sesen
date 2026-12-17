#!/usr/bin/env node
// Live smoke of the requester loop on the real domain and CKB testnet (ADR 0031). Not part of the test gate.
//   SESEN_INVITE=<smoke code> node scripts/asap-peminta.mjs [--url https://sesen.sasateguh.com] [--browser webkit|chromium]
//                                                          [--shots <dir>]
// One browser, as a judge would: open a workspace, add the DEMO testnet credit, check the form opened on the
// configured template ("English words"), load its sample sentences, Launch, open the batch's worker link in a second
// tab, onboard a fresh worker (seed and channel transactions checked on chain), do the batch's tasks until it has no
// work left, read the reserve sentence in the wallet, then "Show answers" in the requester tab must say every item
// answered, each answer marked "scripted" (the worker's name starts "smoke-"), and the downloaded JSONL must hold no
// scripted answers. The invite code is never printed. Use a smoke code, never the judges' code.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, webkit } from "@playwright/test";
import { smokeWorker } from "./asap-worker.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const en = JSON.parse(readFileSync(resolve(root, "apps", "web", "src", "locales", "en.json"), "utf8"));
const R = en.request;
const defaultKind = JSON.parse(readFileSync(resolve(root, "config", "sesen.json"), "utf8")).peminta.templat_lalai;
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const url = arg("--url", "https://sesen.sasateguh.com");
const engine = arg("--browser", "webkit");
const shots = arg("--shots", "");
const invite = process.env.SESEN_INVITE ?? "";
const t0 = Date.now();
const steps = [];
const mark = (step, extra = {}) => {
  const row = { step, s: Math.round((Date.now() - t0) / 100) / 10, ...extra };
  steps.push(row);
  console.log(JSON.stringify(row));
};
const kind = engine === "webkit" ? webkit : chromium;
const opts = engine === "webkit" ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } };
const context = await (await kind.launch()).newContext({ ...opts, acceptDownloads: true });
const page = await context.newPage();
const shot = async (p, name) => shots && (await p.screenshot({ path: resolve(shots, `${engine}-requester-${name}.png`), fullPage: true }));
const errors = [];
const watch = (p) => p.on("pageerror", (e) => errors.push(e.message));
watch(page);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let rc = 1;
try {
  await page.goto(`${url}/request`);
  await page.getByLabel(R.name).fill(`smoke-lab-${t0.toString(36)}`);
  await page.getByRole("button", { name: R.create }).click();
  await page.getByRole("button", { name: new RegExp(escape(R.fund.demoTag)) }).click();
  await page.getByRole("status").filter({ hasText: R.fund.notices.demoAdded }).waitFor({ timeout: 60_000 });
  mark("workspace_funded");
  // A fresh browser has passed no practice quiz, so the form opens on peminta.templat_lalai, listed first (ADR 0034).
  const first = page.getByRole("radiogroup", { name: R.form.template }).getByRole("radio").first();
  await first.waitFor();
  const opened = { kind: (await first.textContent())?.trim(), checked: await first.getAttribute("aria-checked") };
  if (opened.kind !== en.task.kinds[defaultKind] || opened.checked !== "true") throw new Error(`form did not open on ${defaultKind}: ${JSON.stringify(opened)}`);
  mark("default_template", opened);
  await page.getByRole("button", { name: /^Load \d+ sample sentences$/ }).click();
  const sentences = (await page.getByLabel(R.form.items).inputValue()).split("\n").filter(Boolean).map((s) => s.split(/\s+/).join(" "));
  await page.getByRole("button", { name: R.form.create }).click();
  const row = page.locator(".req-batch").first();
  await row.getByRole("button", { name: R.launch }).click();
  await row.locator(".req-status", { hasText: R.status.running }).waitFor({ timeout: 60_000 });
  const link = (await row.locator(".req-share .req-link-text").textContent()) ?? "";
  const batch = Number(new RegExp(`/work\\?batch=(\\d+)&kind=${defaultKind}$`).exec(link)?.[1]);
  if (!(batch > 0)) throw new Error(`no worker link on the batch row: ${link}`);
  mark("batch_launched", { batch, items: sentences.length, preview: (await page.locator(".req-preview").innerText().catch(() => "")).slice(0, 120) });
  await shot(page, "launched");

  // The worker tab: a fresh worker in the same browser opens the batch link.
  const worker = await context.newPage();
  watch(worker);
  await worker.goto(link);
  const w = smokeWorker(worker, { invite, t0, mark, shot: (name) => shot(worker, `worker-${name}`) });
  await w.onboard();
  await w.passQuiz();
  mark("quiz_passed", { from_batch_note: await worker.getByText(en.task.fromBatch).isVisible() });
  const seen = new Set();
  for (let i = 0; seen.size < sentences.length; i++) {
    if (i >= Math.ceil(sentences.length / 2)) throw new Error(`batch not finished after ${i} tasks: ${seen.size} of ${sentences.length} sentences seen`);
    const t = await w.paidTask(i === 0 ? /start a paid task|do another task/i : /do another task/i);
    const mine = t.sentences.filter((s) => sentences.includes(s));
    if (!mine.length) throw new Error(`task ${i + 1} held none of the batch's sentences`);
    mine.forEach((s) => seen.add(s));
    mark("task_paid", { payment_hash: t.payment_hash, settle_ms: t.settle_ms, batch_sentences: mine.length });
  }
  // The wallet says what the channel reserve is (tester finding, JR14b).
  const reserve = worker.getByText(/reserve, which comes back to you/);
  await reserve.first().waitFor({ timeout: 60_000 });
  mark("wallet_reserve_note", { text: (await reserve.first().innerText()).slice(0, 200) });
  await shot(worker, "worker-wallet");
  await worker.close();

  // Back in the requester tab.
  await page.bringToFront();
  await row.getByRole("button", { name: R.results.show }).click();
  const summary = R.results.summary.replace("{answered}", String(sentences.length)).replace("{total}", String(sentences.length));
  await row.locator(".req-results", { hasText: summary }).waitFor({ timeout: 60_000 });
  const rows = row.locator(".req-table tbody tr");
  const n = await rows.count();
  let scripted = 0;
  for (let i = 0; i < n; i++) if (await rows.nth(i).locator('li[data-scripted="true"]', { hasText: R.results.scripted }).count()) scripted++;
  mark("answers_table", { summary, rows: n, rows_marked_scripted: scripted });
  if (n !== sentences.length || scripted !== n) throw new Error(`table: ${n} rows, ${scripted} marked scripted, expected ${sentences.length}`);
  await row.locator(".req-table").scrollIntoViewIfNeeded();
  await shot(page, "answers");
  const [download] = await Promise.all([page.waitForEvent("download"), row.getByRole("button", { name: R.exportJsonl }).click()]);
  const file = readFileSync(await download.path(), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const fileVotes = file.reduce((a, r) => a + (r.votes?.length ?? 0), 0);
  mark("download", { lines: file.length, votes: fileVotes });
  if (fileVotes !== 0) throw new Error(`the download holds ${fileVotes} scripted votes`);
  if (errors.length) throw new Error(`page errors: ${errors.join(" | ")}`);
  rc = 0;
} catch (e) {
  mark("failed", { error: String(e.message ?? e).slice(0, 300) });
} finally {
  console.log(JSON.stringify({ result: rc === 0 ? "PASS" : "FAIL", url, browser: engine, at: new Date(t0).toISOString(), steps }));
  await context.close();
}
process.exit(rc);
