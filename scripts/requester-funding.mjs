#!/usr/bin/env node
// Live check of requester funding (PRD 3.2 a) on the real domain and CKB testnet. Not part of the test gate.
//   node scripts/requester-funding.mjs [--url https://sesen.sasateguh.com] [--ckb 50] [--withdraw-ckb 25] [--browser chromium|webkit]
// Creates a workspace through the public API, asks the platform node for a funding invoice, then pays it from a
// different Fiber node: a fresh in-browser node (spike harness) seeded from the treasury with its own channel to the
// platform node. Passes when the workspace balance is credited exactly once with the invoice amount, and then (PRD
// 3.4 S3, skipped with --withdraw-ckb 0) when the same node invoices the workspace for --withdraw-ckb and the
// platform node pays it back: the withdrawal reads "paid" and the balance drops by that amount. The node's invoice is
// a hold invoice so the script sees the payment arrive (Received) before it settles it.
// Output: step times, the payment hash, seed and channel funding transactions. The workspace link (token) is not printed.
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { arg, nodeWithChannel, openHarness, root, shannon, stepper, until } from "../spike/p0/harness.mjs";

const url = arg("--url", "https://sesen.sasateguh.com");
const ckb = Number(arg("--ckb", 50));
const engine = arg("--browser", "chromium");
const withdrawCkb = Number(arg("--withdraw-ckb", ckb / 2));
// The opener keeps a 100 CKB reserve in the channel (TEST-RESULTS, P0) and the seed needs 62 CKB more for change and fee.
const fundCkb = ckb + 110;
const seedCkb = fundCkb + 62;
const t0 = Date.now();
const { steps, step } = stepper(t0);
const result = { check: "requester funding", url, engine, started_at: new Date(t0).toISOString(), invoice_ckb: ckb, withdraw_ckb: withdrawCkb, steps };

async function api(path, init = {}, token) {
  const headers = { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const r = await fetch(`${url}${path}`, { ...init, headers });
  const body = await r.json();
  if (!r.ok) throw new Error(`${init.method ?? "GET"} ${path} -> ${r.status} ${JSON.stringify(body)}`);
  return body;
}

/** The payer node invoices the workspace; the platform node pays it; the workspace shows the withdrawal paid. */
async function withdraw(token) {
  const preimage = `0x${randomBytes(32).toString("hex")}`;
  const hash = `0x${createHash("sha256").update(Buffer.from(preimage.slice(2), "hex")).digest("hex")}`;
  const inv = await h.call("holdInvoice", hash, shannon(withdrawCkb).toString(), 600, "sesen withdrawal check");
  step("withdraw_invoice_created", { payment_hash: hash, amount_ckb: withdrawCkb });
  const started = await api("/api/requester/withdrawals", { method: "POST", body: JSON.stringify({ invoice: inv.invoice_address }) }, token);
  step("withdraw_started", { status: started.withdrawal.status });
  await until("withdrawal arrives at the requester node", async () => {
    const s = (await h.call("invoice", hash)).status;
    return { ok: s === "Received", value: s, seen: s };
  }, 120_000, 500);
  await h.call("settle", hash, preimage);
  step("withdraw_received_and_settled");
  const done = await until("withdrawal paid", async () => {
    const r = await api("/api/requester/withdrawals", {}, token);
    const row = r.withdrawals.find((x) => x.paymentHash === hash);
    return { ok: row?.status === "paid", value: { row, balance: r.balance }, seen: row?.status };
  }, 120_000, 2000);
  const left = shannon(ckb) - shannon(withdrawCkb);
  step("withdraw_paid", { balance_ckb: Number(done.balance) / 1e8 });
  if (BigInt(done.balance) !== left) throw new Error(`balance after withdrawal is ${done.balance}, not ${left}`);
  return { payment_hash: hash, amount_ckb: withdrawCkb, balance_after_ckb: Number(left) / 1e8 };
}

let rc = 1;
let h;
try {
  // Named "smoke-…" so the run is recognisable as scripted, like the smoke workers.
  const ws = await api("/api/requesters", { method: "POST", body: JSON.stringify({ name: `smoke-funding-${t0.toString(36)}` }) });
  const inv = await api("/api/requester/invoices", { method: "POST", body: JSON.stringify({ ckb }) }, ws.token);
  if (BigInt(inv.amount) !== shannon(ckb)) throw new Error(`invoice amount ${inv.amount} is not ${ckb} CKB`);
  step("invoice_issued", { payment_hash: inv.paymentHash, amount_ckb: ckb });
  result.payment_hash = inv.paymentHash;

  h = await openHarness({ port: Number(process.env.P0_PORT ?? 47831), engine, headed: false, logFile: resolve(root, "state", "requester-funding.log") });
  const payer = await nodeWithChannel(h.call, step, { dbPrefix: `/sesen-payer-${t0}`, seedCkb, fundCkb, channelTimeoutMs: 15 * 60_000 });
  result.payer = { pubkey: payer.info.pubkey, address: payer.wAddress, seed_tx: payer.seedTx, channel_funding_tx: payer.fundingTx };

  const sent = await h.call("pay", inv.invoice);
  step("payment_sent", { status: sent.status });
  const paid = await until("payment Success", async () => {
    const p = await h.call("payment", inv.paymentHash);
    return { ok: p.status === "Success", value: p, seen: p.status };
  }, 120_000, 500);
  step("payment_success", { status: paid.status });

  const credited = await until("workspace credited", async () => {
    const r = await api("/api/requester/invoices", {}, ws.token);
    const row = r.invoices.find((x) => x.paymentHash === inv.paymentHash);
    return { ok: row?.status === "paid", value: { row, balance: r.balance }, seen: row?.status };
  }, 120_000, 2000);
  // A second refresh must not credit the same invoice again.
  const again = await api("/api/requester/invoices", {}, ws.token);
  step("workspace_credited", { status: credited.row.status, balance_ckb: Number(credited.balance) / 1e8, after_refresh_ckb: Number(again.balance) / 1e8 });
  if (BigInt(credited.balance) !== shannon(ckb) || BigInt(again.balance) !== shannon(ckb)) throw new Error("balance is not the invoice amount once");
  if (withdrawCkb > 0) result.withdrawal = await withdraw(ws.token);
  result.ok = true;
  rc = 0;
} catch (e) {
  result.ok = false;
  result.error = e.message;
  console.error(`requester funding failed: ${e.message}`);
} finally {
  result.total_ms = Date.now() - t0;
  const out = resolve(root, "state", "requester-funding", `${result.started_at.replace(/[:.]/g, "-")}.json`);
  mkdirSync(resolve(out, ".."), { recursive: true });
  writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
  console.log(`result ${out}`);
  await h?.close();
}
process.exit(rc);
