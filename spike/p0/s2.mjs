#!/usr/bin/env node
// S2 spike (PRD 3.4): seed + channel open as ONE transaction. The worker's browser node opens a channel with external
// funding: the node builds the funding transaction from the platform seed wallet's cells, this driver checks and signs
// the seed wallet's inputs (key stays here), the node submits it, P auto-accepts and adds its side.
// Then one hold invoice is paid and settled over the new channel.
// Output: spike/p0/results/s2-<time>.json with a time stamp per step and tx/payment hashes. No key is printed or written.
//   node spike/p0/s2.mjs [--fund-ckb N] [--pay-ckb N] [--browser chromium|webkit] [--channel-timeout-min N]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";
import { JsonRpcTransformers } from "@ckb-ccc/core/advanced";
import { arg, config, holdInvoiceRun, openHarness, root, shannon, stepper, until } from "./harness.mjs";
import { rpc } from "./rpc.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fundCkb = Number(arg("--fund-ckb", config.dana_pekerja_ckb));
const payCkb = Number(arg("--pay-ckb", config.bayaran_tugasan_ckb));
const channelTimeoutMs = Number(arg("--channel-timeout-min", 15)) * 60_000;
const port = Number(process.env.P0_PORT ?? 47831);
const logFile = resolve(root, "state", "spike-s2.log");
const t0 = Date.now();
const { steps, step } = stepper(t0);
const result = { spike: "S2 external funding", started_at: new Date(t0).toISOString(), params: { fund_ckb: fundCkb, pay_ckb: payCkb }, steps };

const toRpcScript = (s) => ({ code_hash: s.codeHash, hash_type: s.hashType, args: s.args });

function seederSigner(client) {
  const hex = readFileSync(process.env.SESEN_SEEDER_KEY ?? resolve(root, "state", "seeder.key"), "utf8").trim().replace(/^0x/, "");
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("seed wallet key file is not a 32-byte hex key");
  return new ccc.SignerCkbPrivateKey(client, `0x${hex}`);
}

/** What the seed wallet gives up in this transaction: its inputs minus outputs back to its own lock. */
async function seederSpend(tx, lock, client) {
  let inSum = 0n;
  let mine = 0;
  for (const input of tx.inputs) {
    await input.completeExtraInfos(client);
    if (input.cellOutput.lock.eq(lock)) {
      inSum += input.cellOutput.capacity;
      mine += 1;
    }
  }
  const back = tx.outputs.filter((o) => o.lock.eq(lock)).reduce((a, o) => a + o.capacity, 0n);
  return { inputs: tx.inputs.length, mine, spend: inSum - back };
}

async function main() {
  const engine = arg("--browser", "chromium");
  result.browser = engine;
  const h = await openHarness({ port, engine, headed: false, logFile });
  try {
    const call = h.call;
    const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });
    const signer = seederSigner(client);
    const seederLock = (await signer.getAddressObjs())[0].script;
    const info = await call("start", config.ckb_rpc_url, `/sesen-s2-${t0}`);
    const fl = info.default_funding_lock_script;
    step("w_started", { w_pubkey: info.pubkey });

    await call("connect", config.nod.alamat_wss);
    await until("peer P", async () => {
      const p = await call("peers");
      return { ok: p.peers.some((x) => x.pubkey === config.nod.pubkey), seen: p.peers.length };
    }, 60_000, 1000);
    step("peer_connected");

    const open = await call("openExternal", config.nod.pubkey, shannon(fundCkb).toString(), toRpcScript(seederLock), fl);
    const tx = JsonRpcTransformers.transactionTo(open.unsigned_funding_tx);
    const spend = await seederSpend(tx, seederLock, client);
    step("unsigned_funding_tx", { channel_id: open.channel_id, outputs: tx.outputs.length, ...spend, spend: spend.spend.toString() });
    if (spend.spend > shannon(fundCkb + 1)) throw new Error(`seed wallet would give up ${spend.spend} shannons`);

    const before = JSON.stringify({ i: tx.inputs, o: tx.outputs, d: tx.outputsData, c: tx.cellDeps, h: tx.headerDeps }, (_, v) => (typeof v === "bigint" ? v.toString() : v));
    await tx.prepareSighashAllWitness(seederLock, 65, client);
    const signed = await signer.signOnlyTransaction(tx);
    const after = JSON.stringify({ i: signed.inputs, o: signed.outputs, d: signed.outputsData, c: signed.cellDeps, h: signed.headerDeps }, (_, v) => (typeof v === "bigint" ? v.toString() : v));
    if (before !== after) throw new Error("signing changed the transaction structure");
    step("signed");

    const sub = await call("submitFunding", open.channel_id, JsonRpcTransformers.transactionFrom(signed));
    step("submitted", { funding_tx: sub.funding_tx_hash });
    let lastState = "";
    const channel = await until("ChannelReady", async () => {
      const list = await call("channels");
      const c = list.channels.find((x) => x.pubkey === config.nod.pubkey);
      const now = JSON.stringify(c?.state ?? null);
      if (now !== lastState) step("w_channel_state", { state: c?.state ?? null });
      lastState = now;
      return { ok: c?.state?.state_name === "ChannelReady", value: c, seen: c?.state ?? null };
    }, channelTimeoutMs, 3000);
    step("channel_ready", {
      funding_tx: channel.channel_outpoint.slice(0, 66),
      w_local_ckb: Number(BigInt(channel.local_balance)) / 1e8,
      p_remote_ckb: Number(BigInt(channel.remote_balance)) / 1e8,
    });
    result.channel = { channel_id: channel.channel_id, funding_tx: channel.channel_outpoint.slice(0, 66) };
    result.pass = await holdInvoiceRun({ call, step, rpc, payCkb }, "pass");
    result.ok = true;
  } catch (e) {
    result.ok = false;
    result.error = e.message;
    throw e;
  } finally {
    result.total_ms = Date.now() - t0;
    const out = resolve(here, "results", `s2-${result.started_at.replace(/[:.]/g, "-")}.json`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
    console.log(`result ${out}`);
    await h.close();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(`S2 failed: ${e.stack ?? e.message}`);
    process.exit(1);
  },
);
