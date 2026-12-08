#!/usr/bin/env node
// Platform treasury on CKB testnet (PRD 5.1, 6.5). The same key funds the platform Fiber node (fnn copies it on first start).
//   node scripts/treasury.mjs init   create state/treasury.key (0600) if it does not exist; prints the address only
//   node scripts/treasury.mjs show   address, balance in CKB and explorer link
// The private key is never printed, logged or sent anywhere. Output = public address, balance, links.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const keyPath = process.env.SESEN_TREASURY_KEY ?? resolve(root, "state", "treasury.key");
const config = JSON.parse(readFileSync(process.env.SESEN_CONFIG ?? resolve(root, "config", "sesen.json"), "utf8"));

if (config.rangkaian !== "testnet") {
  console.error("refusing: config rangkaian is not testnet");
  process.exit(2);
}

function readKey() {
  const hex = readFileSync(keyPath, "utf8").trim().replace(/^0x/, "");
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error(`${keyPath} is not a 32-byte hex key`);
  return `0x${hex}`;
}

async function signer() {
  const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });
  return new ccc.SignerCkbPrivateKey(client, readKey());
}

const cmd = process.argv[2];
if (cmd === "init") {
  if (!existsSync(keyPath)) {
    mkdirSync(dirname(keyPath), { recursive: true, mode: 0o700 });
    writeFileSync(keyPath, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
    chmodSync(keyPath, 0o600);
    console.log(`created ${keyPath} (0600)`);
  }
  const s = await signer();
  console.log(`address ${await s.getRecommendedAddress()}`);
} else if (cmd === "show") {
  const s = await signer();
  const address = await s.getRecommendedAddress();
  const balance = await s.getBalance();
  console.log(`address ${address}`);
  console.log(`balance_ckb ${ccc.fixedPointToString(balance)}`);
  console.log(`explorer ${config.penjelajah_alamat_url.replace("{alamat}", address)}`);
} else {
  console.error("usage: node scripts/treasury.mjs init|show");
  process.exit(2);
}
