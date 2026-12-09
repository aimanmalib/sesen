// Shared driver for an in-browser Fiber node (fiber-js 0.10.1) on CKB testnet, used by the P0 spike (run.mjs) and by
// the live requester-funding check (scripts/requester-funding.mjs). It serves spike/p0/index.html with COOP/COEP,
// opens a browser, starts a node with fresh keys, seeds it from the treasury and opens a channel to the platform node.
// No key is printed or written: output is public keys, addresses and transaction hashes.
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";
import { chromium, webkit, devices } from "@playwright/test";
import { createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
export const root = resolve(here, "..", "..");
export const config = JSON.parse(readFileSync(resolve(root, "config", "sesen.json"), "utf8"));
if (config.rangkaian !== "testnet") throw new Error("refusing: config rangkaian is not testnet");

export const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
export const shannon = (ckb) => BigInt(Math.round(ckb * 1e8));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function until(what, fn, timeoutMs, everyMs = 2000) {
  const end = Date.now() + timeoutMs;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last.ok) return last.value;
    await sleep(everyMs);
  }
  throw new Error(`timeout waiting for ${what}; last: ${JSON.stringify(last?.seen ?? null)}`);
}

/** A step logger: prints the time since start and keeps the rows for the result file. */
export function stepper(t0) {
  const steps = [];
  const step = (name, extra = {}) => {
    const row = { step: name, at: new Date().toISOString(), t_ms: Date.now() - t0, ...extra };
    steps.push(row);
    console.log(`${String(row.t_ms).padStart(7)} ms  ${name}${Object.keys(extra).length ? "  " + JSON.stringify(extra) : ""}`);
  };
  return { steps, step };
}

function readTreasuryKey() {
  const hex = readFileSync(process.env.SESEN_TREASURY_KEY ?? resolve(root, "state", "treasury.key"), "utf8").trim().replace(/^0x/, "");
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("treasury key file is not a 32-byte hex key");
  return `0x${hex}`;
}

/**
 * Serves the spike page and opens it; returns `call(fn, ...args)` into window.p0 and `close()`.
 * Page console and network failures go to `logFile` (git-ignored state/).
 */
export async function openHarness({ port, engine, headed, logFile }) {
  mkdirSync(dirname(logFile), { recursive: true });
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
  const browser = await (engine === "webkit" ? webkit : chromium).launch({ headless: !headed });
  const close = async () => {
    await browser.close();
    await server.close();
  };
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
    const crossOriginIsolated = await page.evaluate(() => globalThis.crossOriginIsolated);
    const call = (fn, ...args) => page.evaluate(([f, a]) => globalThis.p0[f](...a), [fn, args]);
    return { call, close, crossOriginIsolated };
  } catch (e) {
    await close();
    throw e;
  }
}

/**
 * Starts a node with fresh keys, seeds it from the treasury, connects to the platform node over WSS and opens a
 * channel the platform node auto-accepts. Returns the node, its address and the ready channel.
 */
export async function nodeWithChannel(call, step, { dbPrefix, seedCkb, fundCkb, channelTimeoutMs }) {
  const info = await call("start", config.ckb_rpc_url, dbPrefix);
  const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });
  const fl = info.default_funding_lock_script; // Fiber RPC uses snake_case; CCC uses camelCase.
  const wLock = ccc.Script.from({ codeHash: fl.code_hash, hashType: fl.hash_type, args: fl.args });
  const wAddress = ccc.Address.fromScript(wLock, client).toString();
  step("w_started", { w_pubkey: info.pubkey, w_address: wAddress });

  const signer = new ccc.SignerCkbPrivateKey(client, readTreasuryKey());
  const tx = ccc.Transaction.from({ outputs: [{ lock: wLock, capacity: shannon(seedCkb) }] });
  await tx.completeInputsByCapacity(signer);
  await tx.completeFeeBy(signer, 1000);
  const seedTx = await signer.sendTransaction(tx);
  step("seed_sent", { tx: seedTx });
  await client.waitTransaction(seedTx, 0, 180_000, 3000);
  step("seed_committed", { tx: seedTx, balance_ckb: ccc.fixedPointToString(await client.getBalance([wLock])) });

  await call("connect", config.nod.alamat_wss);
  await until("peer P", async () => {
    const p = await call("peers");
    return { ok: p.peers.some((x) => x.pubkey === config.nod.pubkey), seen: p.peers.length };
  }, 60_000, 1000);
  step("peer_connected", { p_pubkey: config.nod.pubkey });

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
  const left = await client.getBalance([wLock]);
  step("w_change_after_funding", { ckb: ccc.fixedPointToString(left) });
  return { info, wAddress, seedTx, channel, fundingTx };
}

/** One hold invoice from the page's node, paid by P, then settled ("pass") or cancelled ("fail"). */
export async function holdInvoiceRun({ call, step, rpc, payCkb }, outcome) {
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
  return { payment_hash: hash, amount_ckb: Number(amount) / 1e8, invoice: want, payment: p.status, release_ms: wDone };
}
