#!/usr/bin/env node
// Continuous recordings of the LIVE site for the demo film: time-stamped frames plus an event log, so the film can show
// a run clock that is measured, not drawn by hand. Two parts:
//   SESEN_INVITE=<code> node scripts/capture-film.mjs worker --profile <dir> --out <dir>
//     WebKit, iPhone 13 profile, fresh browser: landing page, first tap, node, seed, channel, quiz, practice, one paid
//     task at reading speed, one failed check.
//   node scripts/capture-film.mjs loop --profile <dir> --profile2 <dir> --out <dir>
//     A requester (Chromium 1440 x 900 at 2x) pastes eight sentences and launches; the two workers of earlier runs
//     (the second profile comes from asap-hidup.mjs --profile) do the batch's tasks; the board is reloaded as they
//     finish; the JSONL is downloaded. This WRITES to the live site: one workspace «Film demo (Sesen team)».
// The workers are this script: answers come from config/tugasan and from the list below. Nodes, channels, locks and
// payments are real (CKB testnet). The workspace's secret link is masked in every frame.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, devices, webkit } from "@playwright/test";

const [part] = process.argv.slice(2);
const arg = (name, fallback = "") => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg("--url", "https://sesen.sasateguh.com").replace(/\/$/, "");
const out = resolve(arg("--out", "dalaman/film"));
const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const en = json("apps/web/src/locales/en.json");
const t2 = json("config/tugasan/t2-rojak.json");
const quiz = json("config/kuiz-kelayakan.json");
const minTaskMs = json("config/sesen.json").masa_minimum_tugasan_s * 1000;
const R = en.request;
// Pause between frames: the node in the page needs the processor too.
const frameGapMs = Number(arg("--gap-ms", "120"));

// Written for the film by the Sesen team: no scraped or personal text. Second value = the English words.
const sentences = [
  ["Esok saya ada presentation pukul sepuluh pagi.", ["presentation"]],
  ["Tolong check email sebelum lunch nanti.", ["check", "email", "lunch"]],
  ["Assignment ni kena submit sebelum hari Jumaat.", ["Assignment", "submit"]],
  ["Kita jumpa dekat library lepas kelas.", ["library"]],
  ["Bateri phone saya dah low sangat.", ["phone", "low"]],
  ["Lecturer cakap quiz minggu depan dibatalkan.", ["Lecturer", "quiz"]],
  ["Jangan lupa download slide untuk kelas petang.", ["download", "slide"]],
  ["Group kami belum siap report lagi.", ["Group", "report"]],
];
const key = (s) => s.split(/\s+/).join(" ");
const english = new Map([...t2.emas.map((g) => [key(g.teks), g.inggeris]), ...t2.kuiz.map((g) => [key(g.teks), g.inggeris]), ...sentences.map(([s, w]) => [key(s), w])]);

let t0 = Date.now();
const log = (event, extra = {}) => {
  const row = { event, at: Date.now(), s: (Date.now() - t0) / 1000, ...extra };
  appendFileSync(`${out}/events.jsonl`, JSON.stringify(row) + "\n");
  console.log(JSON.stringify(row));
};

/** Takes frames until stop(); each line of <name>.jsonl = the frame's file and the time its pixels were read. */
function record(page, name, mask = []) {
  const dir = `${out}/${name}`;
  mkdirSync(dir, { recursive: true });
  let on = true;
  let n = 0;
  const loop = (async () => {
    while (on) {
      const before = Date.now();
      const file = `${String(n++).padStart(5, "0")}.jpg`;
      try {
        await page.screenshot({ path: `${dir}/${file}`, type: "jpeg", quality: 93, mask: mask.map((s) => page.locator(s)), maskColor: "#8a8a8a" });
        appendFileSync(`${out}/${name}.jsonl`, JSON.stringify({ file, before, after: Date.now() }) + "\n");
      } catch {
        // A navigation can interrupt one frame; the next one follows.
      }
      await new Promise((r) => setTimeout(r, frameGapMs));
    }
  })();
  return { stop: async () => ((on = false), await loop) };
}

/** A tap that the film can mark: logs where it lands, in CSS pixels of the viewport. */
async function tap(page, target, what, pause = 350) {
  await target.scrollIntoViewIfNeeded();
  await page.waitForTimeout(pause);
  const b = await target.boundingBox();
  log("tap", { what, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) });
  await target.click();
}

async function markSentence(page, pause) {
  const words = await page.locator(".job-word").allInnerTexts();
  const wanted = english.get(words.join(" ")) ?? [];
  for (const [k, w] of words.entries()) if (wanted.includes(w)) await tap(page, page.locator(".job-word").nth(k), w, pause);
}

async function waitFor(page, locator, ms = 300_000) {
  const stopped = page.locator(".job[data-phase=error], .setup-error");
  await Promise.race([locator.waitFor({ timeout: ms }), stopped.first().waitFor({ timeout: ms })]);
  if (await stopped.count()) throw new Error(`page stopped: ${await stopped.first().innerText()}`);
}

async function lock(page, button, who) {
  await tap(page, page.getByRole("button", { name: button }).first(), "task");
  const locked = page.locator(".job-state", { hasText: /LOCKED FOR YOU/ });
  const practice = page.locator(".job[data-phase=practice] .job-word");
  await waitFor(page, locked.or(practice.first()));
  if (await practice.count()) {
    log("practice", { who });
    for (let i = 0; i < t2.kuiz.length; i++) {
      await markSentence(page, 150);
      await tap(page, page.getByRole("button", { name: i < t2.kuiz.length - 1 ? /next item/i : /check my answers/i }), "practice", 150);
    }
    await tap(page, page.locator(".practice").getByRole("button", { name: /start a paid task/i }), "task", 600);
    await waitFor(page, locked);
  }
  const hash = await page.locator(".job-hash").getAttribute("title");
  log("locked", { who, hash });
  await page.locator(".job").evaluate((n) => n.scrollIntoView({ block: "start", behavior: "instant" }));
  return { hash, at: Date.now() };
}

async function doTask(page, button, who, read = 900) {
  const l = await lock(page, button, who);
  await page.waitForTimeout(read * 2);
  const total = await page.locator(".job-cell").count();
  for (let i = 0; i < total; i++) {
    await page.waitForTimeout(read);
    await markSentence(page, 350);
    if (i < total - 1) await tap(page, page.getByRole("button", { name: /next sentence/i }), "next");
  }
  await page.waitForTimeout(Math.max(500, minTaskMs + 1500 - (Date.now() - l.at)));
  await tap(page, page.getByRole("button", { name: /send answers/i }), "send");
  const stamp = page.locator(".job-stamp");
  await waitFor(page, stamp);
  const text = await page.locator(".job-body").innerText();
  log("result", { who, hash: l.hash, stamp: await stamp.innerText(), settle_ms: Number(text.match(/(\d+) ms/)?.[1] ?? NaN) });
  if ((await stamp.innerText()) !== "PAID") throw new Error(`expected PAID: ${text}`);
}

const prefs = (ctx, theme) =>
  ctx.addInitScript((t) => {
    localStorage.setItem("sesen.theme", t);
    localStorage.setItem("sesen.guide", "hidden");
  }, theme);

async function worker() {
  const ctx = await webkit.launchPersistentContext(resolve(arg("--profile")), devices["iPhone 13"]);
  await prefs(ctx, "light");
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  const rec = record(page, "phone");
  try {
    await page.waitForTimeout(2500);
    t0 = Date.now();
    await tap(page, page.getByRole("link", { name: en.hero.primary }).first(), "try");
    t0 = Date.now();
    log("first_tap");
    const start = page.getByRole("button", { name: /start setup/i });
    await start.waitFor();
    await page.getByLabel(/invite code/i).waitFor({ timeout: 60_000 });
    await page.getByLabel(/short name/i).fill(`smoke-film-${t0.toString(36).slice(-4)}`);
    await page.getByLabel(/invite code/i).fill(process.env.SESEN_INVITE ?? "");
    await tap(page, start, "start");
    const steps = page.locator(".setup-steps");
    await steps.waitFor();
    const showSteps = () => steps.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
    await showSteps();
    for (const id of ["node", "seed", "channel", "ready"]) {
      await waitFor(page, page.locator(`.setup-step[data-step="${id}"][data-state="done"]`), 900_000);
      const tx = await page.locator(`.setup-step[data-step="${id}"] .tx-link`).first().getAttribute("href", { timeout: 500 }).catch(() => null);
      log("setup", { step: id, tx });
      await showSteps();
    }
    await page.waitForTimeout(1200);
    for (const q of quiz.soalan) await tap(page, page.locator(".quiz-opt", { has: page.locator(`input[name="${q.id}"]`) }).nth(q.jawapan), "quiz", 200);
    await tap(page, page.getByRole("button", { name: /check my answers/i }), "quiz");
    await page.getByRole("button", { name: /start a paid task/i }).first().waitFor({ timeout: 60_000 });
    log("quiz_passed");
    await page.waitForTimeout(800);
    await doTask(page, /start a paid task/i, "A");
    await page.waitForTimeout(6000);
    const l = await lock(page, /do another task/i, "A");
    await page.waitForTimeout(3000);
    await tap(page, page.getByRole("button", { name: /show me a failed check/i }), "fail");
    const stamp = page.locator(".job-stamp");
    await waitFor(page, stamp);
    log("failed_check", { hash: l.hash, stamp: await stamp.innerText() });
    await page.waitForTimeout(5000);
  } finally {
    await rec.stop();
    await ctx.close();
  }
}

async function loop() {
  const iphone = devices["iPhone 13"];
  const a = await webkit.launchPersistentContext(resolve(arg("--profile")), iphone);
  const b = await chromium.launchPersistentContext(resolve(arg("--profile2")), { viewport: { width: 1440, height: 900 } });
  const browser = await chromium.launch();
  const d = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, serviceWorkers: "block", acceptDownloads: true });
  await prefs(a, "light");
  await prefs(d, "dark");
  const workers = { A: a.pages()[0] ?? (await a.newPage()), B: b.pages()[0] ?? (await b.newPage()) };
  const again = /start a paid task|do another task/i;
  await Promise.all(Object.values(workers).map(async (p) => (await p.goto(`${base}/work`), await p.getByRole("button", { name: again }).first().waitFor({ timeout: 180_000 }))));
  log("workers_back");
  const page = await d.newPage();
  await page.goto(`${base}/request`, { waitUntil: "networkidle" });
  const recs = [record(page, "desktop", [".req-link-text"]), record(workers.A, "phone-loop")];
  const batch = page.locator(".req-batch").first();
  const board = async () => {
    await page.reload();
    await batch.waitFor();
    await batch.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
    log("board", { figures: (await batch.locator(".req-figures").innerText()).replace(/\s+/g, " ") });
  };
  try {
    await page.getByLabel(R.name).fill("Film demo (Sesen team)");
    await page.getByRole("button", { name: R.create }).click();
    await page.locator(".req-demo").click();
    await page.getByText(R.fund.notices.demoAdded).waitFor({ timeout: 20_000 });
    await page.getByLabel(R.form.name).fill("Code-switch check");
    await page.getByRole("radio", { name: en.task.kinds.T2 }).click();
    const box = page.locator("textarea.req-text");
    await box.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.getByLabel(R.form.redundancy).fill("2");
    await page.waitForTimeout(1500);
    log("paste");
    await box.fill(sentences.map(([s]) => s).join("\n"));
    await page.locator(".req-preview").waitFor({ timeout: 20_000 });
    await page.waitForTimeout(800);
    log("cost", { text: (await page.locator(".req-preview").innerText()).replace(/\s+/g, " ") });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: R.form.create }).click();
    await batch.waitFor();
    await batch.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(1200);
    log("launch");
    await batch.getByRole("button", { name: R.launch }).click();
    await page.locator('.req-batch[data-status="running"]').first().waitFor({ timeout: 20_000 });
    log("running");
    await page.waitForTimeout(Number(arg("--hold-ms", "5000")));
    for (let round = 0; round < 2; round++) {
      const first = doTask(workers.A, again, "A", 500).then(board);
      await workers.B.waitForTimeout(2500);
      await Promise.all([first, doTask(workers.B, again, "B", 700).then(() => first).then(board)]);
    }
    await page.waitForTimeout(1500);
    const [dl] = await Promise.all([page.waitForEvent("download"), batch.getByRole("button", { name: R.exportJsonl }).click()]);
    await dl.saveAs(`${out}/export.jsonl`);
    log("download", { name: dl.suggestedFilename() });
    await page.waitForTimeout(1500);
    await batch.getByRole("button", { name: R.end }).click();
    await page.locator('.req-batch[data-status="ended"]').first().waitFor({ timeout: 20_000 });
    log("ended");
    await page.goto(`${base}/live`, { waitUntil: "networkidle" });
    await page.waitForTimeout(3500);
    log("wall");
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(3000);
  } finally {
    await Promise.all(recs.map((r) => r.stop()));
    await Promise.all([a.close(), b.close(), browser.close()]);
  }
}

if (!["worker", "loop"].includes(part)) {
  console.error("usage: capture-film.mjs worker|loop --profile <dir> [--profile2 <dir>] --out <dir>");
  process.exit(2);
}
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/events.jsonl`, "");
try {
  await (part === "worker" ? worker() : loop());
  console.log("PASS");
} catch (e) {
  log("failed", { error: String(e.message ?? e).slice(0, 400) });
  process.exit(1);
}
