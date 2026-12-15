#!/usr/bin/env node
// Opens every https:// link a judge can meet (submission texts, README, deck, evidence pages) and checks that the
// right document comes back. The app answers 200 with its own shell for any path it does not know, so a status code
// alone proves nothing: each link also needs the content expected at that address.
//
//   node scripts/check-links.mjs              check the links; exit 1 when any fails
//   node scripts/check-links.mjs --current    also fail when a live evidence file differs from the committed one
//                                             (use it after a deploy; without it the difference is only reported)
//
// Not part of the test gate: it needs the network and the live site. Rules and markers: config/links.json.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { request } from "node:https";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EVIDENCE_DIR = "apps/web/public/evidence";
const UA = "Mozilla/5.0 (compatible; sesen-link-check)";
const read = (p) => readFileSync(join(ROOT, p), "utf8");

// What each path on the product's own site must return. Paths not matched here are app routes or fail.
const SITE_MARKERS = { "/evidence/": "Judging criteria", "/evidence/index.html": "Judging criteria" };
const FILE_TYPES = { ".pdf": "application/pdf", ".mp4": "video/mp4", ".css": "text/css", ".svg": "image/svg+xml" };

const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'");

/** Every https:// URL in a text, without the punctuation or Markdown around it. */
export function extractUrls(text) {
  const found = decode(text).match(/https:\/\/[^\s<>"'`«»\\|]+/g) ?? [];
  const urls = found.map((raw) => {
    let u = raw;
    for (;;) {
      const before = u;
      u = u.replace(/[.,;:!?*\]]+$/, "");
      // A closing bracket belongs to the URL only when the URL opened it. Markdown: `](url)` or `](url)).`
      const open = (u.match(/\(/g) ?? []).length;
      const close = (u.match(/\)/g) ?? []).length;
      if (close > open) u = u.slice(0, u.lastIndexOf(")"));
      if (u === before) return u;
    }
  });
  return [...new Set(urls)].filter((u) => URL.canParse(u) && new URL(u).hostname.includes("."));
}

/** Links of a generated evidence page: absolute URLs anywhere in it, plus relative hrefs resolved against its address. */
export function pageUrls(html, address) {
  const hrefs = [...html.matchAll(/\shref="([^"]+)"/g)].map((m) => new URL(decode(m[1]), address).href);
  return [...new Set([...extractUrls(html), ...hrefs.filter((u) => u.startsWith("https://"))])];
}

/** Deck texts write the site without «https://». */
export const siteMentions = (text, site) => {
  const host = new URL(site).hostname.replaceAll(".", "\\.");
  return extractUrls(text.replace(new RegExp(`(^|[^\\w./-])(${host})`, "g"), "$1https://$2"));
};

export function collect(site) {
  const where = new Map();
  const add = (urls, source) => urls.forEach((u) => where.set(u, [...(where.get(u) ?? []), source]));
  for (const f of ["docs/hantar/SUBMISSION.md", "docs/hantar/SUBMISSION-NOLINKS.md", "README.md"]) add(extractUrls(read(f)), f);
  for (const f of ["deck/kandungan.json", "deck/index.html"]) add(siteMentions(read(f), site), f);
  for (const f of readdirSync(join(ROOT, EVIDENCE_DIR)).filter((n) => n.endsWith(".html"))) {
    add(pageUrls(read(`${EVIDENCE_DIR}/${f}`), `${site}/evidence/${f}`), `${EVIDENCE_DIR}/${f}`);
  }
  return where;
}

const titleOf = (html) => decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "").trim();
export const isAppShell = (html) => /<div id="root">/.test(html) && /src="\/assets\/index/.test(html);
const BAD_TITLE = /^$|just a moment|not found|\b404\b|security checkpoint|access denied/i;

/** What a URL must return, decided from the address alone. */
export function ruleFor(url, site, cfg) {
  const u = new URL(url);
  if (u.origin === site) {
    if (cfg.markers[url]) return { kind: "marker", marker: cfg.markers[url] };
    const type = FILE_TYPES[/\.[a-z0-9]+$/.exec(u.pathname)?.[0]];
    if (type) return { kind: "file", type };
    if (SITE_MARKERS[u.pathname]) return { kind: "marker", marker: SITE_MARKERS[u.pathname] };
    if (u.pathname.startsWith("/evidence")) {
      const page = join(ROOT, EVIDENCE_DIR, u.pathname.slice("/evidence/".length));
      return existsSync(page)
        ? { kind: "marker", marker: `<title>${/<title>([^<]*)/.exec(readFileSync(page, "utf8"))[1]}` }
        : { kind: "unknown" };
    }
    return { kind: "route", path: u.pathname };
  }
  if (cfg.websocket.includes(url)) return { kind: "websocket" };
  if (cfg.json_rpc.includes(url)) return { kind: "rpc" };
  const explorer = /^https:\/\/testnet\.explorer\.nervos\.org\/(transaction|address)\/(\w+)$/.exec(url);
  if (explorer) return { kind: explorer[1], id: explorer[2] };
  return cfg.markers[url] ? { kind: "marker", marker: cfg.markers[url] } : { kind: "title" };
}

/** Why a fetched page is not the expected document, or null when it is. */
export function problem(rule, res, url = "") {
  if (res.status !== 200) return `status ${res.status}`;
  if (rule.kind === "unknown") return "no such evidence page in the repository";
  if (rule.kind === "file") return res.type.startsWith(rule.type) ? null : `content type ${res.type}, expected ${rule.type}`;
  if (isAppShell(res.text)) return "the app's shell came back instead of a document";
  if (rule.kind === "marker" && !res.text.includes(rule.marker)) return `expected text not found: ${rule.marker}`;
  if (rule.kind === "title" && !res.type.startsWith("image/") && BAD_TITLE.test(titleOf(res.text))) {
    return `no usable page title («${titleOf(res.text)}»)`;
  }
  const anchor = url.split("#")[1];
  if (anchor && rule.kind === "marker" && !res.text.includes(`id="${anchor}"`)) return `no section #${anchor} on the page`;
  return null;
}

/** App routes come from one shell, so the route must be a key in the page table of the bundle that shell loads. */
export const bundleHasRoute = (js, path) => js.includes(`"${path}":`) || js.includes(`\`${path}\`:`);

const sha = (b) => createHash("sha256").update(b).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeClient(cfg) {
  const once = async (url, init) => {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(cfg.timeout_ms), ...init, headers: { "user-agent": UA, ...init?.headers } });
    const body = Buffer.from(await res.arrayBuffer());
    return { status: res.status, type: res.headers.get("content-type") ?? "", body, text: body.toString("utf8") };
  };
  const cache = new Map();
  const load = async (url, init) => {
    let last;
    for (let i = 0; i < cfg.tries; i++) {
      if (i) await sleep(cfg.retry_wait_ms);
      try {
        last = await once(url, init);
        if (last.status < 500 && last.status !== 429) return last;
      } catch (e) {
        last = { status: 0, type: "", body: Buffer.alloc(0), text: "", error: e.cause?.code ?? e.name };
      }
    }
    return last;
  };
  return (url, init) => {
    const key = `${url.split("#")[0]} ${init?.body ?? ""}`;
    if (!cache.has(key)) cache.set(key, load(url.split("#")[0], init));
    return cache.get(key);
  };
}

const upgrade = (url, timeout) =>
  new Promise((done) => {
    const headers = { connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": Buffer.from("sesen-link-check").toString("base64") };
    const req = request(url, { headers, timeout });
    req.on("upgrade", (res, socket) => (socket.destroy(), done(res.statusCode)));
    req.on("response", (res) => (res.destroy(), done(res.statusCode)));
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", () => done(0));
    req.end();
  });

async function checkOne(url, site, cfg, get) {
  const rule = ruleFor(url, site, cfg);
  const rpc = (to, method, params) =>
    get(to, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }) });
  if (rule.kind === "websocket") {
    const code = await upgrade(url, cfg.timeout_ms);
    return code === 101 ? null : `WebSocket upgrade answered ${code}`;
  }
  if (rule.kind === "rpc") {
    return /"result":\{/.test((await rpc(url, "get_tip_header", [])).text) ? null : "no answer to get_tip_header";
  }
  if (rule.kind === "transaction") {
    const { text } = await rpc(cfg.ckb_rpc, "get_transaction", [rule.id, "0x1"]);
    return /"status":"committed"/.test(text) ? null : "transaction not committed on testnet (asked the node)";
  }
  if (rule.kind === "address") {
    const type = "application/vnd.api+json";
    const { text } = await get(cfg.explorer_address_api + rule.id, { headers: { accept: type, "content-type": type } });
    return text.includes(rule.id) ? null : "the explorer does not know this address";
  }
  const accept = Object.entries(cfg.accept).find(([prefix]) => url.startsWith(prefix))?.[1];
  const res = await get(url, accept ? { headers: { accept } } : undefined);
  if (rule.kind !== "route") return res.error ? `no answer (${res.error})` : problem(rule, res, url);

  if (res.status !== 200 || !isAppShell(res.text)) return `status ${res.status}, app shell not found`;
  const bundle = await get(site + /src="(\/assets\/index[^"]+\.js)"/.exec(res.text)[1]);
  if (!bundleHasRoute(bundle.text, rule.path)) return "the app has no such page (its not-found screen answers 200)";
  const data = cfg.app_data[rule.path];
  if (!data) return null;
  const { text } = await get(site + data.path);
  const missing = data.keys.filter((k) => !text.includes(`"${k}":`));
  return missing.length ? `${data.path} without ${missing.join(", ")}` : null;
}

/** Live evidence files that are not byte for byte the committed ones. */
async function outdated(site, get) {
  const files = readdirSync(join(ROOT, EVIDENCE_DIR)).filter((n) => n.endsWith(".html")).map((n) => [n, `${EVIDENCE_DIR}/${n}`]);
  for (const f of JSON.parse(read("config/evidence.json")).files) files.push([f.page, f.source]);
  const out = [];
  for (const [name, source] of files) {
    if (sha((await get(`${site}/evidence/${name}`)).body) !== sha(readFileSync(join(ROOT, source)))) out.push(name);
  }
  return out;
}

async function main() {
  const { site } = JSON.parse(read("config/evidence.json"));
  const cfg = JSON.parse(read("config/links.json"));
  const get = makeClient(cfg);
  const links = [...collect(site)].sort(([a], [b]) => a.localeCompare(b));
  const count = { ok: 0, skip: 0, FAIL: 0 };
  const queue = [...links];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [url, sources] = next;
      const why = await checkOne(url, site, cfg, get);
      const readOn = new URL(url).origin === site ? undefined : cfg.refuses_scripts[url];
      // Only a refusal (403, 429, no answer) is set aside. A 404 or a wrong page is a broken link.
      const state = !why ? "ok" : readOn && /^(status (403|429)|no answer)/.test(why) ? "skip" : "FAIL";
      count[state]++;
      const note = { ok: "", skip: `  (refuses scripts: ${why}; last read through a browser-based reader ${readOn})`, FAIL: `  ${why}  in ${sources.join(", ")}` }[state];
      console.log(`${state.padEnd(4)} ${url}${note}`);
    }
  };
  await Promise.all(Array.from({ length: cfg.parallel }, worker));
  const old = await outdated(site, get);
  if (old.length) console.log(`live evidence files that differ from this commit: ${old.join(", ")}`);
  console.log(`${links.length} links: ${count.ok} ok, ${count.skip} that refuse scripts, ${count.FAIL} failed`);
  const strict = process.argv.includes("--current") && old.length > 0;
  process.exitCode = links.length === 0 || count.FAIL || strict ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
