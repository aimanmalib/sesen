#!/usr/bin/env node
// Node kill test (docs/TEST-RESULTS.md "Node kill test"). Not part of the test gate: it kills the live platform node.
//   SESEN_INVITE=<new smoke code> bash scripts/node-kill-test.sh [--url https://sesen.sasateguh.com] [--browser webkit]
// One scripted worker (name "smoke-...", a fresh invite code) does uji_bunuh_larian paid tasks on the live site. In
// every run but the last, Sesen's Fiber node gets SIGKILL while the task's payment is locked; in the last run it gets
// SIGKILL right after the answers are sent, between the check and the settle. Each time the node is started again and
// the run must end with the payment settled (PAID) — or, in the last run only, with the lock given back ("Nothing
// moved") — and scripts/payment-reconcile.sh must find no mismatch. Settings: config/sesen.json pantau.uji_bunuh_*.
// Guards: before each kill no task of a real person may be in progress (read from the app's database); runs are at
// least uji_bunuh_jarak_s apart; a node not back within uji_bunuh_kembali_s, or any failed run, stops the test.
// The wrapper holds the node watch lock, so the 10-minute watch cannot restart the node in the middle of a run.
// Only `docker kill -s KILL sesen-fnn` and `docker start sesen-fnn` touch the node. The invite code is never printed.
import { spawnSync } from "node:child_process";
import { devices, chromium, webkit } from "@playwright/test";
import { config, smokeWorker } from "./asap-worker.mjs";

const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const url = arg("--url", "https://sesen.sasateguh.com");
const engine = arg("--browser", "webkit");
const invite = process.env.SESEN_INVITE ?? "";
const NODE = process.env.SESEN_FNN_CONTAINER ?? "sesen-fnn";
const APP = process.env.SESEN_APP_CONTAINER ?? "sesen-app";
const { uji_bunuh_larian: RUNS, uji_bunuh_jarak_s: GAP_S, uji_bunuh_kembali_s: BACK_S } = config.pantau;
const t0 = Date.now();
const since = new Date(t0 - 60_000).toISOString();
const log = (row) => console.log(JSON.stringify({ s: Math.round((Date.now() - t0) / 100) / 10, ...row }));

/** Runs a short ES module inside the app container (the node's RPC and the database are only reachable there). */
function inApp(code) {
  const r = spawnSync("docker", ["exec", "-i", "-w", "/app", APP, "node", "--input-type=module", "-"], { input: code, encoding: "utf8", timeout: 30_000 });
  if (r.status !== 0) return null;
  try {
    return JSON.parse(r.stdout.trim().split("\n").pop() ?? "");
  } catch {
    return null;
  }
}

/** The node's own answer to node_info; null when it does not answer. */
const nodeInfo = () =>
  inApp(`const r = await fetch(process.env.SESEN_FNN_RPC, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "node_info", params: [] }), signal: AbortSignal.timeout(5000) }).then((x) => x.json());
  if (!r.result) process.exit(1);
  console.log(JSON.stringify({ version: r.result.version, channels: parseInt(r.result.channel_count, 16), peers: parseInt(r.result.peers_count, 16) }));`);

const db = (sql, ...params) =>
  inApp(`import D from "better-sqlite3";
  const db = new D(process.env.SESEN_DB ?? "/data/sesen.db", { readonly: true, fileMustExist: true });
  console.log(JSON.stringify(db.prepare(${JSON.stringify(sql)}).get(...${JSON.stringify(params)}) ?? null));`);

/** Tasks of real people (not "smoke-...") that hold or are about to hold a payment through the node. */
const peopleInProgress = () =>
  db(`select count(*) as n from tasks t join workers w on w.id = t.worker_id
      where t.status in ('requested', 'locked', 'submitted') and w.pseudonym not like 'smoke-%'`)?.n ?? -1;

const taskOf = (hash) => db("select id, status, paid_at is not null as paid, refunded_at is not null as refunded from tasks where payment_hash = ?", hash);

const docker = (...a) => spawnSync("docker", a, { encoding: "utf8", timeout: 120_000 }).status === 0;

class Halt extends Error {}

let lastKill = 0;
/** SIGKILL, start, then wait for the node to answer node_info. Returns the downtime and the node's reading after. */
async function killAndStart(run, when) {
  const busy = peopleInProgress();
  if (busy !== 0) throw new Halt(`run ${run}: ${busy < 0 ? "an unknown number of" : busy} task(s) of real people in progress; node not killed`);
  const killedAt = Date.now();
  lastKill = killedAt;
  if (!docker("kill", "-s", "KILL", NODE)) throw new Halt(`run ${run}: docker kill failed`);
  log({ run, step: "killed", when, at: new Date(killedAt).toISOString() });
  if (!docker("start", NODE)) throw new Halt(`run ${run}: docker start failed`);
  for (;;) {
    const info = nodeInfo();
    const down = Math.round((Date.now() - killedAt) / 100) / 10;
    if (info) {
      log({ run, step: "node_back", down_s: down, ...info });
      return { down_s: down, ...info };
    }
    if (down > BACK_S) throw new Halt(`run ${run}: node not back within ${BACK_S}s`);
    await new Promise((r) => setTimeout(r, 2000));
  }
}

function reconcile() {
  const r = spawnSync("bash", ["scripts/payment-reconcile.sh", "--since", since], { encoding: "utf8", timeout: 300_000 });
  const mismatch = (r.stdout ?? "").split("\n").find((l) => /mismatch/i.test(l)) ?? "";
  return { rc: r.status, line: mismatch.slice(0, 200) };
}

const kind = engine === "webkit" ? webkit : chromium;
const opts = engine === "webkit" ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } };
const browser = await kind.launch();
const page = await (await browser.newContext(opts)).newPage();
const w = smokeWorker(page, { invite, t0, mark: (step, extra = {}) => log({ step, ...extra }) });
const runs = [];
let rc = 1;
try {
  if (!invite) throw new Halt("SESEN_INVITE is empty");
  log({ step: "node_before", ...(nodeInfo() ?? { reachable: false }) });
  await page.goto(`${url}/work`);
  await w.onboard();
  await w.passQuiz();
  for (let run = 1; run <= RUNS; run++) {
    const wait = lastKill + GAP_S * 1000 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const when = run < RUNS ? "payment locked" : "answers sent, before settle";
    let kill = null;
    const hit = async () => {
      kill = await killAndStart(run, when);
    };
    const r = await w.paidTask(/start a paid task|do another task/i, {
      ...(run < RUNS ? { locked: hit } : { sent: hit }),
      allowNotPaid: run === RUNS,
    });
    const task = taskOf(r.payment_hash);
    const rec = reconcile();
    const row = { run, when, ...kill, payment_hash: r.payment_hash, stamp: r.stamp, settle_ms: r.settle_ms, task, reconcile_rc: rec.rc, reconcile: rec.line };
    runs.push(row);
    log({ step: "run_done", ...row });
    if (rec.rc !== 0) throw new Halt(`run ${run}: payment-reconcile found a mismatch`);
  }
  rc = 0;
} catch (e) {
  log({ step: "stopped", error: String(e.message ?? e).slice(0, 300) });
  docker("start", NODE); // never leave the node down
} finally {
  console.log(JSON.stringify({ result: rc === 0 ? `PASS ${runs.length}/${RUNS}` : `FAIL ${runs.length}/${RUNS}`, url, browser: engine, at: new Date(t0).toISOString(), runs }));
  await browser.close();
}
process.exit(rc);
