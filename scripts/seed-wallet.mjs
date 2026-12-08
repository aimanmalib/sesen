#!/usr/bin/env node
// Seed wallet on CKB testnet (PRD 5.2, ADR 0007): its own key, separate from the treasury key fnn uses to fund channels.
//   node scripts/seed-wallet.mjs init                 create state/seeder.key (0600) if missing; prints the address only
//   node scripts/seed-wallet.mjs show                 address, balance, number of live cells
//   node scripts/seed-wallet.mjs fund <cells> <ckb>   send <cells> outputs of <ckb> each from the treasury to the seed wallet
// Many cells let several seeds go out in the same block. Keys are never printed; output = addresses, amounts, tx hash.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const seederPath = process.env.SESEN_SEEDER_KEY ?? resolve(root, "state", "seeder.key");
const treasuryPath = process.env.SESEN_TREASURY_KEY ?? resolve(root, "state", "treasury.key");
const config = JSON.parse(readFileSync(process.env.SESEN_CONFIG ?? resolve(root, "config", "sesen.json"), "utf8"));
if (config.rangkaian !== "testnet") {
  console.error("refusing: config rangkaian is not testnet");
  process.exit(2);
}
const client = new ccc.ClientPublicTestnet({ url: config.ckb_rpc_url });

function signerFrom(path) {
  const hex = readFileSync(path, "utf8").trim().replace(/^0x/, "");
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error(`${path} is not a 32-byte hex key`);
  return new ccc.SignerCkbPrivateKey(client, `0x${hex}`);
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === "init") {
  if (!existsSync(seederPath)) {
    mkdirSync(dirname(seederPath), { recursive: true, mode: 0o700 });
    writeFileSync(seederPath, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
    chmodSync(seederPath, 0o600);
    console.log(`created ${seederPath} (0600)`);
  }
  console.log(`address ${await signerFrom(seederPath).getRecommendedAddress()}`);
} else if (cmd === "show") {
  const s = signerFrom(seederPath);
  const lock = (await s.getAddressObjs())[0].script;
  let cells = 0;
  for await (const cell of client.findCellsByLock(lock, null, true)) if (cell) cells++;
  const address = await s.getRecommendedAddress();
  console.log(`address ${address}`);
  console.log(`balance_ckb ${ccc.fixedPointToString(await s.getBalance())}`);
  console.log(`cells ${cells}`);
  console.log(`explorer ${config.penjelajah_alamat_url.replace("{alamat}", address)}`);
} else if (cmd === "fund") {
  const cells = Number(a);
  const each = Number(b);
  if (!Number.isInteger(cells) || cells < 1 || cells > 200 || !(each >= config.benih_ckb + 62)) {
    console.error(`usage: fund <cells 1..200> <ckb each, at least benih_ckb + 62 = ${config.benih_ckb + 62}>`);
    process.exit(2);
  }
  const treasury = signerFrom(treasuryPath);
  const lock = (await signerFrom(seederPath).getAddressObjs())[0].script;
  const tx = ccc.Transaction.from({ outputs: Array.from({ length: cells }, () => ({ lock, capacity: ccc.fixedPointFrom(each) })) });
  await tx.completeInputsByCapacity(treasury);
  await tx.completeFeeBy(treasury, 1000);
  const hash = await treasury.sendTransaction(tx);
  console.log(`tx ${hash}`);
  console.log(`explorer ${config.penjelajah_tx_url.replace("{tx}", hash)}`);
  await client.waitTransaction(hash, 0, 180_000, 3000);
  console.log("committed");
} else {
  console.error("usage: node scripts/seed-wallet.mjs init|show|fund <cells> <ckb>");
  process.exit(2);
}
