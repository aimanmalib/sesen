#!/usr/bin/env node
// Live withdrawal check (PRD 3.1 step 4) on the real domain and CKB testnet. Not part of the test gate.
//   node scripts/withdraw-live.mjs --profile state/asap-profile-chromium [--to <ckt1… address>] [--url https://sesen.sasateguh.com]
// Opens the kept browser profile of an earlier smoke worker (scripts/asap-hidup.mjs --profile), presses Withdraw in the
// wallet and types the address (default: the platform treasury). Passes when the platform node sees that channel closed,
// the closing transaction is committed on chain and it pays the address the worker's channel balance.
// Output: the closing transaction hash and amounts. Reads the platform node's channels over its private RPC (docker exec).
import { resolve } from "node:path";
import { ccc } from "@ckb-ccc/core";
import { chromium } from "@playwright/test";
import { arg, config, root, until } from "../spike/p0/harness.mjs";
import { rpc } from "../spike/p0/rpc.mjs";

const url = arg("--url", "https://sesen.sasateguh.com");
const profile = arg("--profile", "");
const to = arg("--to", config.nod.alamat_ckb);
if (!profile) throw new Error("--profile <dir> is required: the browser profile of a worker with an open channel");
const t0 = Date.now();
const log = (step, extra = {}) => console.log(JSON.stringify({ step, s: Math.round((Date.now() - t0) / 100) / 10, ...extra }));
const openChannels = async () => (await rpc("list_channels", [{ include_closed: true }])).channels;

const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });
const toLock = (await ccc.Address.fromString(to, client)).script;
const before = new Map((await openChannels()).filter((c) => c.state.state_name === "ChannelReady").map((c) => [c.channel_id, c]));

const context = await chromium.launchPersistentContext(resolve(root, profile), { viewport: { width: 1440, height: 900 } });
let rc = 1;
try {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(`${url}/work`);
  const open = page.getByRole("button", { name: /^withdraw$/i });
  await open.waitFor({ timeout: 300_000 });
  await until("wallet balance", async () => ({ ok: await open.isEnabled(), seen: "disabled" }), 300_000, 1000);
  const shown = (await page.locator(".wallet-balance").textContent())?.trim();
  log("wallet_open", { balance_shown: shown });
  await open.click();
  await page.locator(".wallet-withdraw input[name=address]").fill(to);
  await page.getByRole("button", { name: /close channel and withdraw/i }).click();
  await page.locator(".wallet-notice").waitFor({ timeout: 120_000 });
  log("withdraw_started", { notice: (await page.locator(".wallet-notice").textContent())?.trim() });

  // The platform node's view: which of its ready channels began closing, and its closing transaction.
  const closed = await until("closing transaction", async () => {
    const now = await openChannels();
    const c = now.find((x) => before.has(x.channel_id) && x.state.state_name !== "ChannelReady" && x.shutdown_transaction_hash);
    return { ok: !!c, value: c, seen: now.filter((x) => before.has(x.channel_id)).map((x) => x.state.state_name) };
  }, 600_000, 3000);
  const workerShannons = BigInt(before.get(closed.channel_id).remote_balance);
  log("channel_closing", { channel_id: closed.channel_id, state: closed.state.state_name, tx: closed.shutdown_transaction_hash, worker_balance_ckb: Number(workerShannons) / 1e8 });

  await client.waitTransaction(closed.shutdown_transaction_hash, 0, 600_000, 3000);
  const tx = (await client.getTransaction(closed.shutdown_transaction_hash)).transaction;
  // With the treasury as the address, both sides of the channel pay the same lock (the platform node shares the
  // treasury key), so each output is listed and the worker's is the one carrying its balance plus its opening reserve.
  const outputs = tx.outputs.map((o) => ({ ckb: ccc.fixedPointToString(o.capacity), to_address: o.lock.eq(toLock) }));
  const platformShannons = BigInt(before.get(closed.channel_id).local_balance);
  const worker = tx.outputs.find((o) => o.lock.eq(toLock) && o.capacity > workerShannons && o.capacity !== platformShannons + 100n * 100_000_000n);
  log("closing_committed", { tx: closed.shutdown_transaction_hash, to, outputs, worker_received_ckb: worker ? ccc.fixedPointToString(worker.capacity) : null, worker_channel_ckb: Number(workerShannons) / 1e8 });
  if (!worker) throw new Error("no output to the address carries the worker's balance");
  rc = 0;
} catch (e) {
  console.error(`withdraw failed: ${e.message}`);
} finally {
  await context.close();
}
process.exit(rc);
