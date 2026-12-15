#!/usr/bin/env node
// Daily check for the judging period (docs/RUNBOOK.md section 3): balances, seeds sent in the last 24 hours, and one
// full live smoke (scripts/asap-hidup.mjs). Limits come from config/sesen.json `pantau`.
//   SESEN_INVITE_FILE=<file with a smoke invite code> node scripts/daily-check.mjs [--url <site>] [--no-smoke]
//   node scripts/daily-check.mjs --readings <file.json>    judge saved readings instead of the live system (tests)
// Output: one JSON line with the readings, then "OK" or one "ALERT: ..." line per problem. Exit 0 = no problem,
// 1 = at least one, 2 = wrong use. A reading that could not be taken is a problem too. Never prints the code or a key.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const isNumber = (n) => typeof n === "number" && Number.isFinite(n);

/** Problems in one set of readings, as plain sentences. A value of null means it could not be read. */
export function problems(config, r) {
  const p = config.pantau;
  const out = [];
  const low = (name, value, min, fix) => {
    if (!isNumber(value)) out.push(`${name} balance could not be read`);
    else if (value < min) out.push(`${name} holds ${Math.floor(value)} CKB, below ${min}; ${fix}`);
  };
  low("seed wallet", r.seed_wallet_ckb, p.dompet_benih_min_ckb, "top it up with scripts/seed-wallet.mjs fund");
  low("treasury", r.treasury_ckb, p.perbendaharaan_min_ckb, `about ${Math.floor((r.treasury_ckb ?? 0) / config.auto_terima.auto_accept_channel_ckb_funding_amount)} more workers; fund it from the testnet faucet`);
  const limit = config.benih_had_sehari;
  if (!isNumber(r.seeds_24h)) out.push("seeds sent in the last 24 hours could not be counted");
  else if (r.seeds_24h * 100 >= limit * p.benih_amaran_peratus) out.push(`${r.seeds_24h} of ${limit} daily seeds used in the last 24 hours; new workers stop at ${limit}`);
  if (r.smoke && !r.smoke.ok) out.push(`live smoke failed ${r.smoke.tries} time(s): ${r.smoke.error}`);
  return out;
}

const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", timeout: 120_000, ...opts });

function walletBalance(script) {
  const m = /^balance_ckb ([\d.]+)$/m.exec(run(process.execPath, [resolve(root, "scripts", script), "show"]).stdout ?? "");
  return m ? Number(m[1]) : null;
}

/** The same count the server applies to its daily limit (apps/api/src/onboarding.ts), read only. */
function seedsLastDay() {
  const code = `import Database from "better-sqlite3";
    const db = new Database(process.env.SESEN_DB ?? "/data/sesen.db", { readonly: true, fileMustExist: true });
    console.log(db.prepare("select count(*) as n from seeds where status <> 'failed' and created_at > ?").get(Date.now() - 86400000).n);`;
  const r = run("docker", ["exec", "-i", "-w", "/app", process.env.SESEN_APP_CONTAINER ?? "sesen-app", "node", "--input-type=module", "-"], { input: code });
  return r.status === 0 && /^\d+$/.test(r.stdout.trim()) ? Number(r.stdout.trim()) : null;
}

function smoke(config, url, invite) {
  const { asap_cuba: tries, asap_had_s: limit } = config.pantau;
  let error = "";
  for (let k = 1; k <= tries; k++) {
    const r = run(process.execPath, [resolve(root, "scripts", "asap-hidup.mjs"), ...(url ? ["--url", url] : [])], {
      timeout: limit * 1000,
      env: { ...process.env, SESEN_INVITE: invite },
    });
    const rows = (r.stdout ?? "").split("\n").flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
    const paid = rows.find((x) => x.step === "task_paid");
    if (r.status === 0 && paid) return { ok: true, tries: k, paid_s: paid.s, settle_ms: paid.settle_ms, payment_hash: paid.payment_hash };
    const last = rows.filter((x) => x.step && x.step !== "failed").at(-1)?.step ?? "nothing";
    error = rows.find((x) => x.step === "failed")?.error ?? (r.error ? `stopped after ${limit} s` : (r.stderr ?? "").trim().split("\n").at(-1) || `exit ${r.status}`);
    error = `${error} (last finished step: ${last})`.replaceAll(invite, "****");
  }
  return { ok: false, tries, error };
}

function main() {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const config = JSON.parse(readFileSync(process.env.SESEN_CONFIG ?? resolve(root, "config", "sesen.json"), "utf8"));
  let readings;
  if (process.argv.includes("--readings")) {
    readings = JSON.parse(readFileSync(arg("--readings"), "utf8"));
  } else {
    const file = process.env.SESEN_INVITE_FILE;
    const withSmoke = !process.argv.includes("--no-smoke");
    if (withSmoke && !file) {
      console.error("set SESEN_INVITE_FILE to a file holding a smoke invite code, or pass --no-smoke");
      process.exit(2);
    }
    readings = { seed_wallet_ckb: walletBalance("seed-wallet.mjs"), treasury_ckb: walletBalance("treasury.mjs"), seeds_24h: seedsLastDay() };
    if (withSmoke) readings.smoke = smoke(config, arg("--url"), readFileSync(file, "utf8").trim());
  }
  console.log(JSON.stringify({ at: new Date().toISOString(), ...readings }));
  const found = problems(config, readings);
  for (const p of found) console.log(`ALERT: ${p}`);
  if (!found.length) console.log("OK");
  process.exit(found.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
