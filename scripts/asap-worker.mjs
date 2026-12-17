// Worker steps shared by the live smoke scripts (asap-hidup.mjs, asap-peminta.mjs). Not part of the test gate.
// The smoke worker answers gold and practice sentences from config/tugasan and leaves ordinary ones blank (its name
// starts "smoke-", so its answers are marked scripted and kept out of results files).
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (...p) => JSON.parse(readFileSync(resolve(root, ...p), "utf8"));
export const config = readJson("config", "sesen.json");
const quiz = readJson("config", "kuiz-kelayakan.json");
const t2 = readJson("config", "tugasan", "t2-rojak.json");
// Gold and practice sentences with their English words; a new worker meets the four T2 practice items first.
const gold = new Map([...t2.emas, ...t2.kuiz].map((g) => [g.teks.split(/\s+/).join(" "), g.inggeris]));

/**
 * The worker side on one page. `mark(step, extra)` logs a step; `shot(name)` saves a screenshot when asked.
 */
export function smokeWorker(p, { invite, t0, mark, shot = async () => undefined }) {
  /** Fills the setup form if it shows, then waits for the four setup steps and checks both transactions on chain. */
  async function onboard(resumed = false) {
    const form = p.getByRole("button", { name: /start setup/i });
    await Promise.race([form.waitFor(), p.locator(".setup-step").first().waitFor()]);
    if (await form.count()) {
      await p.getByLabel(/short name/i).fill(`smoke-${t0.toString(36)}`);
      // The invite field appears once /api/config has loaded, which can come after the button on a distant network.
      if (invite) await p.getByLabel(/invite code/i).waitFor({ timeout: 60_000 });
      if (await p.getByLabel(/invite code/i).count()) await p.getByLabel(/invite code/i).fill(invite);
      await form.click();
    }
    mark(resumed ? "started_or_resumed" : "started", { cross_origin_isolated: await p.evaluate(() => globalThis.crossOriginIsolated) });
    for (const id of ["node", "seed", "channel", "ready"]) {
      const done = p.locator(`.setup-step[data-step="${id}"][data-state="done"]`);
      const failed = p.locator(".setup-error");
      await Promise.race([done.waitFor({ timeout: 15 * 60_000 }), failed.waitFor({ timeout: 15 * 60_000 })]);
      if (!(await done.count())) {
        const at = await p.locator('.setup-step[data-state="working"]').getAttribute("data-step").catch(() => id);
        throw new Error(`setup error at ${at ?? id}: ${await failed.innerText()}`);
      }
      mark(`${id}_done`);
    }
    const hashOf = async (id) => (await p.locator(`.setup-step[data-step="${id}"] .tx-link`).getAttribute("href")).match(/0x[0-9a-f]{64}/)[0];
    const seedTx = await hashOf("seed");
    const fundingTx = await hashOf("channel");
    const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });
    const status = async (h) => (await client.getTransaction(h))?.status ?? "unknown";
    const result = { seed_tx: seedTx, seed_status: await status(seedTx), funding_tx: fundingTx, funding_status: await status(fundingTx) };
    mark("chain_checked", result);
    if (result.seed_status !== "committed" || result.funding_status !== "committed") throw new Error("a transaction is not committed");
  }

  async function passQuiz() {
    const begin = p.getByRole("button", { name: /start a paid task|do another task/i });
    // A resumed worker passed before; give the page a moment to show the task card instead of the quiz.
    await Promise.race([begin.first().waitFor({ timeout: 15_000 }), p.locator(".quiz-opt").first().waitFor({ timeout: 15_000 })]).catch(() => undefined);
    if (await begin.count()) return;
    for (const q of quiz.soalan) await p.locator(".quiz-opt", { has: p.locator(`input[name="${q.id}"]`) }).nth(q.jawapan).click();
    await p.getByRole("button", { name: /check my answers/i }).click();
    await begin.first().waitFor({ timeout: 60_000 });
  }

  /** Taps the English words of the sentence on screen, as the template marks them; returns the sentence. */
  async function tapEnglish() {
    const words = await p.locator(".job-word").allInnerTexts();
    const english = gold.get(words.join(" ")) ?? [];
    for (const [k, w] of words.entries()) if (english.includes(w)) await p.locator(".job-word").nth(k).click();
    return words.join(" ");
  }

  /** The T2 practice (four unpaid items) shows before a new worker's first paid task. */
  async function passPractice() {
    const total = t2.kuiz.length;
    for (let i = 0; i < total; i++) {
      await tapEnglish();
      await p.getByRole("button", { name: i < total - 1 ? /next item/i : /check my answers/i }).click();
    }
    mark("practice_passed");
    await p.locator(".practice").getByRole("button", { name: /start a paid task/i }).click();
  }

  async function lockTask(button) {
    await p.getByRole("button", { name: button }).click();
    const locked = p.locator(".job-state", { hasText: /LOCKED FOR YOU/ });
    const stopped = p.locator(".job[data-phase=error]");
    const practice = p.locator(".job[data-phase=practice] .job-word");
    await Promise.race([locked.waitFor({ timeout: 5 * 60_000 }), stopped.waitFor({ timeout: 5 * 60_000 }), practice.first().waitFor({ timeout: 5 * 60_000 })]);
    if (await practice.count()) {
      await passPractice();
      await Promise.race([locked.waitFor({ timeout: 5 * 60_000 }), stopped.waitFor({ timeout: 5 * 60_000 })]);
    }
    if (await stopped.count()) throw new Error(`task did not lock: ${await stopped.innerText()}`);
    const at = Date.now();
    await shot(button.source.includes("start") ? "locked" : "locked-2");
    return { lockedAt: at, hash: await p.locator(".job-hash").getAttribute("title") };
  }

  async function outcome() {
    const stamp = p.locator(".job-stamp");
    const stopped = p.locator(".job[data-phase=error]");
    await Promise.race([stamp.waitFor({ timeout: 5 * 60_000 }), stopped.waitFor({ timeout: 5 * 60_000 })]);
    if (await stopped.count()) throw new Error(`task stopped: ${await stopped.innerText()}`);
    return { stamp: await stamp.innerText(), text: await p.locator(".job-body").innerText() };
  }

  /**
   * One task that must end PAID; returns its hash, settle time and the sentences it held.
   * `hooks.locked(hash)` runs once the payment is locked, `hooks.sent(hash)` right after the answers are sent (the node
   * kill test, scripts/node-kill-test.mjs). `hooks.allowNotPaid` also accepts "Nothing moved" (stamp is returned).
   */
  async function paidTask(button = /start a paid task|do another task/i, hooks = {}) {
    const { lockedAt, hash } = await lockTask(button);
    if (hooks.locked) await hooks.locked(hash);
    const total = await p.locator(".job-cell").count();
    const sentences = [];
    for (let i = 0; i < total; i++) {
      sentences.push(await tapEnglish());
      if (i < total - 1) await p.getByRole("button", { name: /next sentence/i }).click();
    }
    // The check refuses answers sent faster than the task minimum (config).
    const wait = config.masa_minimum_tugasan_s * 1000 + 2000 - (Date.now() - lockedAt);
    if (wait > 0) await p.waitForTimeout(wait);
    await p.getByRole("button", { name: /send answers/i }).click();
    if (hooks.sent) await hooks.sent(hash);
    const o = await outcome();
    await shot("paid");
    const accepted = o.stamp === "PAID" || (hooks.allowNotPaid && o.stamp === "Nothing moved");
    if (!accepted) throw new Error(`expected PAID, got ${o.stamp}: ${o.text}`);
    return { payment_hash: hash, stamp: o.stamp, settle_ms: Number(o.text.match(/(\d+) ms/)?.[1] ?? NaN), sentences };
  }

  async function failedTask() {
    const { hash } = await lockTask(/do another task/i);
    await p.getByRole("button", { name: /show me a failed check/i }).click();
    const o = await outcome();
    await shot("not-paid");
    if (o.stamp !== "Nothing moved") throw new Error(`expected Nothing moved, got ${o.stamp}: ${o.text}`);
    return { payment_hash: hash, reason: o.text.match(/Why:\s*(.+)/)?.[1] ?? null };
  }

  return { onboard, passQuiz, paidTask, failedTask };
}
