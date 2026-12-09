#!/usr/bin/env node
// P0 spike (PRD 5.5, level L1) against CKB testnet and the live platform node P:
//   browser node W starts -> seed from the treasury (CCC) -> W connects to P over WSS -> W opens a channel, P auto-accepts
//   -> hold invoice that passes (settle_invoice -> Paid, P get_payment Success)
//   -> hold invoice that fails (cancel_invoice -> Cancelled, P get_payment Failed).
// Output: spike/p0/results/<time>.json with a time stamp per step, tx hashes and payment hashes. No key is printed or written.
//   node spike/p0/run.mjs [--seed-ckb N] [--fund-ckb N] [--pay-ckb N] [--browser chromium|webkit] [--headed]
//                         [--channel-timeout-min N]
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { arg, config, nodeWithChannel, openHarness, root, shannon, stepper, until } from "./harness.mjs";
import { rpc } from "./rpc.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const seedCkb = Number(arg("--seed-ckb", config.benih_ckb));
const fundCkb = Number(arg("--fund-ckb", config.dana_pekerja_ckb));
const payCkb = Number(arg("--pay-ckb", config.bayaran_tugasan_ckb));
const channelTimeoutMs = Number(arg("--channel-timeout-min", 15)) * 60_000;
const port = Number(process.env.P0_PORT ?? 47830);
const SHANNON = 100_000_000n;
const logFile = resolve(root, "state", "spike-p0.log");

const t0 = Date.now();
const { steps, step } = stepper(t0);

const result = {
  spike: "P0 L1",
  started_at: new Date(t0).toISOString(),
  fiber_js: JSON.parse(readFileSync(resolve(root, "node_modules/@nervosnetwork/fiber-js/package.json"), "utf8")).version,
  params: { seed_ckb: seedCkb, fund_ckb: fundCkb, pay_ckb: payCkb, auto_accept: config.auto_terima },
  steps,
};

async function main() {
  const engine = arg("--browser", "chromium");
  result.browser = engine;
  const h = await openHarness({ port, engine, headed: process.argv.includes("--headed"), logFile });
  try {
    result.cross_origin_isolated = h.crossOriginIsolated;
    const call = h.call;
    // 1-4. Browser node W with fresh keys, seeded from the treasury, channel to P (auto-accepted).
    const w = await nodeWithChannel(call, step, { dbPrefix: `/sesen-p0-${t0}`, seedCkb, fundCkb, channelTimeoutMs });
    result.w = { pubkey: w.info.pubkey, address: w.wAddress };
    result.channel = { channel_id: w.channel.channel_id, funding_tx: w.fundingTx };

    // 5. Hold invoice that passes, then one that fails.
    result.pass = await holdInvoice(call, "pass");
    result.fail = await holdInvoice(call, "fail");
    const after = (await call("channels")).channels.find((x) => x.channel_id === w.channel.channel_id);
    step("channel_after", { w_local_ckb: Number(BigInt(after.local_balance)) / 1e8 });
    result.ok = true;
  } catch (e) {
    result.ok = false;
    result.error = e.message;
    throw e;
  } finally {
    result.finished_at = new Date().toISOString();
    result.total_ms = Date.now() - t0;
    const out = resolve(here, "results", `${result.started_at.replace(/[:.]/g, "-")}.json`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
    console.log(`result ${out}`);
    await h.close();
  }
}

async function holdInvoice(call, outcome) {
  const preimage = `0x${randomBytes(32).toString("hex")}`;
  const hash = `0x${createHash("sha256").update(Buffer.from(preimage.slice(2), "hex")).digest("hex")}`;
  const amount = shannon(payCkb);
  const inv = await call("holdInvoice", hash, amount.toString(), config.had_masa_tugasan_s, `sesen p0 ${outcome}`);
  step(`${outcome}_invoice_created`, { payment_hash: hash });
  const parsed = await rpc("parse_invoice", [{ invoice: inv.invoice_address }]);
  if (parsed.invoice.data.payment_hash !== hash || BigInt(parsed.invoice.amount) !== amount) throw new Error("invoice mismatch");
  const sent = await rpc("send_payment", [{ invoice: inv.invoice_address }]);
  step(`${outcome}_payment_sent_by_p`, { status: sent.status });
  await until("invoice Received", async () => {
    const s = (await call("invoice", hash)).status;
    return { ok: s === "Received", seen: s };
  }, 120_000, 500);
  const lockedAt = Date.now();
  step(`${outcome}_locked`, { invoice_status: "Received" });
  if (outcome === "pass") await call("settle", hash, preimage);
  else await call("cancel", hash);
  const want = outcome === "pass" ? "Paid" : "Cancelled";
  await until(`invoice ${want}`, async () => {
    const s = (await call("invoice", hash)).status;
    return { ok: s === want, seen: s };
  }, 120_000, 200);
  const wDone = Date.now() - lockedAt;
  const pWant = outcome === "pass" ? "Success" : "Failed";
  const p = await until(`payment ${pWant}`, async () => {
    const r = await rpc("get_payment", [{ payment_hash: hash }]);
    return { ok: r.status === pWant, value: r, seen: r.status };
  }, 120_000, 300);
  step(`${outcome}_${want.toLowerCase()}`, { invoice_status: want, p_payment_status: p.status, release_ms: wDone });
  return { payment_hash: hash, amount_ckb: Number(amount) / Number(SHANNON), invoice: want, payment: p.status, release_ms: wDone };
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(`P0 failed: ${e.stack ?? e.message}`);
    process.exit(1);
  },
);
