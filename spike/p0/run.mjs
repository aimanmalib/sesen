#!/usr/bin/env node
// P0 spike (PRD 5.5, level L1) against CKB testnet and the live platform node P:
//   browser node W starts -> seed from the treasury (CCC) -> W connects to P over WSS -> W opens a channel, P auto-accepts
//   -> hold invoice that passes (settle_invoice -> Paid, P get_payment Success)
//   -> hold invoice that fails (cancel_invoice -> Cancelled, P get_payment Failed).
// Output: spike/p0/results/<time>.json with a time stamp per step, tx hashes and payment hashes. No key is printed or written.
//   node spike/p0/run.mjs [--seed-ckb N] [--fund-ckb N] [--pay-ckb N] [--browser chromium|webkit] [--headed]
//                         [--channel-timeout-min N]
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";
import { chromium, webkit, devices } from "@playwright/test";
import { createServer } from "vite";
import { rpc } from "./rpc.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const config = JSON.parse(readFileSync(resolve(root, "config", "sesen.json"), "utf8"));
if (config.rangkaian !== "testnet") throw new Error("refusing: config rangkaian is not testnet");

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const seedCkb = Number(arg("--seed-ckb", config.benih_ckb));
const fundCkb = Number(arg("--fund-ckb", config.dana_pekerja_ckb));
const payCkb = Number(arg("--pay-ckb", config.bayaran_tugasan_ckb));
const channelTimeoutMs = Number(arg("--channel-timeout-min", 15)) * 60_000;
const port = Number(process.env.P0_PORT ?? 47830);
const SHANNON = 100_000_000n;
const shannon = (ckb) => BigInt(Math.round(ckb * 1e8));
const logFile = resolve(root, "state", "spike-p0.log");
mkdirSync(dirname(logFile), { recursive: true });

const t0 = Date.now();
const steps = [];
function step(name, extra = {}) {
  const row = { step: name, at: new Date().toISOString(), t_ms: Date.now() - t0, ...extra };
  steps.push(row);
  console.log(`${String(row.t_ms).padStart(7)} ms  ${name}${Object.keys(extra).length ? "  " + JSON.stringify(extra) : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, timeoutMs, everyMs = 2000) {
  const end = Date.now() + timeoutMs;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last.ok) return last.value;
    await sleep(everyMs);
  }
  throw new Error(`timeout waiting for ${what}; last: ${JSON.stringify(last?.seen ?? null)}`);
}

const result = {
  spike: "P0 L1",
  started_at: new Date(t0).toISOString(),
  fiber_js: JSON.parse(readFileSync(resolve(root, "node_modules/@nervosnetwork/fiber-js/package.json"), "utf8")).version,
  params: { seed_ckb: seedCkb, fund_ckb: fundCkb, pay_ckb: payCkb, auto_accept: config.auto_terima },
  steps,
};

function readTreasuryKey() {
  const hex = readFileSync(process.env.SESEN_TREASURY_KEY ?? resolve(root, "state", "treasury.key"), "utf8").trim().replace(/^0x/, "");
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("treasury key file is not a 32-byte hex key");
  return `0x${hex}`;
}

async function main() {
  const server = await createServer({
    configFile: false,
    root: here,
    logLevel: "error",
    server: {
      port,
      strictPort: true,
      host: "127.0.0.1",
      headers: { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" },
    },
    optimizeDeps: { exclude: ["@nervosnetwork/fiber-js"] },
  });
  await server.listen();
  const engine = arg("--browser", "chromium");
  result.browser = engine;
  const browser = await (engine === "webkit" ? webkit : chromium).launch({ headless: !process.argv.includes("--headed") });
  try {
    const page = await (await browser.newContext(engine === "webkit" ? devices["iPhone 13"] : {})).newPage();
    page.on("console", (m) => appendFileSync(logFile, `[page ${m.type()}] ${m.text().slice(0, 500)}\n`));
    page.on("pageerror", (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
    page.on("requestfailed", (r) => appendFileSync(logFile, `[requestfailed] ${r.method()} ${r.url()} ${r.failure()?.errorText}\n`));
    page.on("websocket", (ws) => {
      appendFileSync(logFile, `[websocket open] ${ws.url()}\n`);
      ws.on("socketerror", (e) => appendFileSync(logFile, `[websocket error] ${e}\n`));
      ws.on("close", () => appendFileSync(logFile, `[websocket close] ${ws.url()}\n`));
    });
    appendFileSync(logFile, `\n=== ${new Date().toISOString()} ${engine} ===\n`);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => typeof globalThis.p0 === "object", null, { timeout: 60_000 });
    result.cross_origin_isolated = await page.evaluate(() => globalThis.crossOriginIsolated);
    const call = (fn, ...args) =>
      page.evaluate(([f, a]) => globalThis.p0[f](...a), [fn, args]);

    // 1. Browser node W starts with fresh keys.
    const info = await call("start", config.ckb_rpc_url, `/sesen-p0-${t0}`);
    appendFileSync(logFile, `[node_info] ${JSON.stringify(info)}\n`);
    const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });
    const fl = info.default_funding_lock_script; // Fiber RPC uses snake_case; CCC uses camelCase.
    const wLock = ccc.Script.from({ codeHash: fl.code_hash, hashType: fl.hash_type, args: fl.args });
    const wAddress = ccc.Address.fromScript(wLock, client).toString();
    step("w_started", { w_pubkey: info.pubkey, w_address: wAddress });
    result.w = { pubkey: info.pubkey, address: wAddress };

    // 2. Seed from the treasury.
    const signer = new ccc.SignerCkbPrivateKey(client, readTreasuryKey());
    const tx = ccc.Transaction.from({ outputs: [{ lock: wLock, capacity: shannon(seedCkb) }] });
    await tx.completeInputsByCapacity(signer);
    await tx.completeFeeBy(signer, 1000);
    const seedTx = await signer.sendTransaction(tx);
    step("seed_sent", { tx: seedTx });
    await client.waitTransaction(seedTx, 0, 180_000, 3000);
    step("seed_committed", { tx: seedTx, balance_ckb: ccc.fixedPointToString(await client.getBalance([wLock])) });

    // 3. Connect to P over WSS.
    await call("connect", config.nod.alamat_wss);
    await until("peer P", async () => {
      const p = await call("peers");
      return { ok: p.peers.some((x) => x.pubkey === config.nod.pubkey), seen: p.peers.length };
    }, 60_000, 1000);
    step("peer_connected", { p_pubkey: config.nod.pubkey });

    // 4. W opens the channel; P auto-accepts.
    const open = await call("openChannel", config.nod.pubkey, shannon(fundCkb).toString());
    step("open_channel_sent", { temporary_channel_id: open.temporary_channel_id });
    let lastState = "";
    const channel = await until("ChannelReady", async () => {
      const list = await call("channels");
      const c = list.channels.find((x) => x.pubkey === config.nod.pubkey);
      const now = JSON.stringify(c?.state ?? null);
      if (now !== lastState) step("w_channel_state", { state: c?.state ?? null });
      lastState = now;
      return { ok: c?.state?.state_name === "ChannelReady", value: c, seen: c?.state ?? null };
    }, channelTimeoutMs, 3000);
    const fundingTx = channel.channel_outpoint.slice(0, 66);
    step("channel_ready", {
      channel_id: channel.channel_id,
      funding_tx: fundingTx,
      w_local_ckb: Number(BigInt(channel.local_balance)) / 1e8,
      p_remote_ckb: Number(BigInt(channel.remote_balance)) / 1e8,
    });
    result.channel = { channel_id: channel.channel_id, funding_tx: fundingTx };
    const left = await client.getBalance([wLock]);
    step("w_change_after_funding", { ckb: ccc.fixedPointToString(left) });

    // 5. Hold invoice that passes, then one that fails.
    result.pass = await holdInvoice(call, "pass");
    result.fail = await holdInvoice(call, "fail");
    const after = (await call("channels")).channels.find((x) => x.channel_id === channel.channel_id);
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
    await browser.close();
    await server.close();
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
