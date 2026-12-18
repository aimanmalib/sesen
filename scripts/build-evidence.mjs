#!/usr/bin/env node
// Static evidence pages for judges (docs/decisions/0019-evidence-pages.md).
//
//   node scripts/build-evidence.mjs            write apps/web/public/evidence/*.html from the documents
//   node scripts/build-evidence.mjs --check    exit 1 when a generated file differs from what the documents give
//   node scripts/build-evidence.mjs --assets <dir>
//                                              write evidence.css and copy the deck, the film, the fonts and the product shot into <dir>/evidence
//                                              (the web build runs this into apps/web/dist; large files stay out of public/)
//
// What goes in comes from config/evidence.json. Links between the listed documents become links between pages;
// links to anything else in the repository (code, decision records) become plain text with the path, because the
// repository may be private while the pages are public. The code map (scripts/code-map.mjs) lists the tracked files, so
// run `git add` on a new file before building.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import { codeMapBody, collectCodeMap } from "./code-map.mjs";
import { proofsBody, readProofs } from "./proofs-page.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "apps/web/public/evidence");
const SHOT = { source: "docs/images/phone-light-live.png", page: "img/proof-wall-phone.png" };
// Poster frame for the film on the landing page (a still from video/demo.mp4 at 88 s, ADR 0020).
const POSTER = { source: "docs/images/film-poster.jpg", page: "img/film-poster.jpg" };
// Fills "Platform node now" on the index from /api/health in the reader's browser (docs/decisions/0036).
const NODE_SCRIPT = { source: "scripts/evidence-node.js", page: "node-status.js" };
const PROOFS_SCRIPT = "scripts/evidence-proofs.js";

export function loadEvidenceConfig(root = ROOT) {
  return JSON.parse(readFileSync(join(root, "config/evidence.json"), "utf8"));
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** GitHub's heading anchor: lower case, punctuation dropped, spaces to hyphens, repeats numbered. */
export function slugger() {
  const seen = new Map();
  return (text) => {
    const base = text.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "").replace(/ /g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

/** Where a link written in `fromSource` points, as a page of the evidence set, an outside URL, or plain text. */
export function resolveLink(href, fromSource, pages) {
  if (/^(https?:|mailto:)/i.test(href)) return { kind: "url", href };
  if (href.startsWith("#")) return { kind: "url", href };
  const [path, hash] = href.split("#");
  const target = posix.normalize(posix.join(posix.dirname(fromSource), decodeURI(path ?? "")));
  const page = pages.get(target);
  if (page) return { kind: "url", href: page + (hash ? `#${hash}` : "") };
  return { kind: "text", path: target };
}

function renderMarkdown(md, source, pages) {
  const slug = slugger();
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const id = slug(unesc(inner.replace(/<[^>]+>/g, "")));
        return `<h${depth} id="${esc(id)}">${inner}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const to = resolveLink(href, source, pages);
        if (to.kind === "url") return `<a href="${esc(to.href)}"${title ? ` title="${esc(title)}"` : ""}>${inner}</a>`;
        const plain = unesc(inner.replace(/<[^>]+>/g, ""));
        return to.path.endsWith(plain.replace(/^`|`$/g, "")) ? `<code>${esc(to.path)}</code>` : `${inner} (<code>${esc(to.path)}</code>)`;
      },
      code({ text, lang }) {
        // Diagrams are written in Mermaid for the repository view; the pages show their source folded, beside the prose that explains them.
        if (lang !== "mermaid") return false;
        return `<details class="diagram"><summary>Diagram source (Mermaid)</summary><pre><code>${esc(text)}</code></pre></details>\n`;
      },
      image({ href, text }) {
        // Repository images are not part of the evidence set; keep the description and the path.
        return /^https?:/i.test(href) ? `<img src="${esc(href)}" alt="${esc(text)}">` : `${esc(text)} (<code>${esc(resolveLink(href, source, pages).path ?? href)}</code>)`;
      },
    },
  });
  return marked.parse(md).replace(/<table>/g, '<div class="table"><table>').replace(/<\/table>/g, "</table></div>");
}

/** The app's design tokens, with the visitor's light preference standing in for the app's theme switch. */
function tokensCss(root) {
  const css = readFileSync(join(root, "apps/web/src/styles/tokens.css"), "utf8");
  return css.replace(/:root\[data-theme="light"\]\s*\{([^}]*)\}/, (_m, body) => `@media (prefers-color-scheme: light) {\n  :root {${body}}\n}`);
}

function mark(root) {
  return readFileSync(join(root, "brand/sesen-mark.svg"), "utf8").trim().replace(/<title>[^<]*<\/title>/, "").replace("<svg ", '<svg aria-hidden="true" focusable="false" ');
}

function shell({ title, body, root, cfg, here, script = "" }) {
  const nav = [
    ["Evidence", "./"],
    ["Proof wall", "/live"],
    ["Open the app", "/"],
  ]
    .map(([label, href]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="evidence.css">
${script ? `<script src="${script}" defer></script>\n` : ""}</head>
<body>
<header class="bar"><a class="brand" href="./">${mark(root)}<span>Sesen evidence</span></a><nav aria-label="Evidence">${nav}</nav></header>
${body}
<footer class="foot"><p>${esc(cfg.title)}. Generated from the repository's documents; the live figures are on <a href="/live">the proof wall</a>.</p></footer>
</body>
</html>
`;
}

function indexPage(cfg, root) {
  const criteria = cfg.criteria
    .map(
      (c) =>
        `<li><strong>${esc(c.name)}</strong><ul>${c.look.map((l) => `<li><a href="${esc(l.href)}"><span class="dot" aria-hidden="true"></span>${esc(l.label)}</a></li>`).join("")}</ul></li>`,
    )
    .join("\n");
  const docs = [...cfg.documents, cfg.proofs, cfg.codeMap, ...cfg.files]
    .map((d) => `<li><a href="${esc(d.page)}"><strong>${esc(d.title ?? titleOf(d, root))}</strong></a><p>${esc(d.summary)}</p></li>`)
    .join("\n");
  const body = `<main>
<section class="top">
<div><h1>Evidence for judges</h1><p class="lede">${esc(cfg.lede)}</p></div>
<figure class="shot"><img src="${SHOT.page}" width="390" height="664" alt="The proof wall on a phone: paid tasks with their payment hashes and totals"></figure>
</section>
<section class="node-now" id="node-now" data-state="unknown" aria-labelledby="node-now-title">
<h2 id="node-now-title"><span class="pulse" aria-hidden="true"></span>Platform node now</h2>
<p class="quiet">Sesen's own Fiber node on CKB testnet, read from <code>/api/health</code> when this page opens. The app keeps working when the node is down; tasks wait for it.</p>
<dl>
<div><dt>State</dt><dd data-k="state">Reading /api/health</dd></div>
<div><dt>Version</dt><dd data-k="version">–</dd></div>
<div><dt>Channels</dt><dd data-k="channels">–</dd></div>
<div><dt>Peers</dt><dd data-k="peers">–</dd></div>
<div><dt>Checked</dt><dd data-k="at">–</dd></div>
</dl>
</section>
<h2 id="judging-criteria">Judging criteria: where to look</h2>
<ul class="rows">
${criteria}
</ul>
<h2 id="documents">Documents</h2>
<ul class="rows">
${docs}
</ul>
</main>`;
  return shell({ title: cfg.title, body, root, cfg, here: "./", script: NODE_SCRIPT.page });
}

function titleOf(d, root) {
  if (!d.source.endsWith(".md")) return d.summary.replace(/ \(.*$/, "");
  const m = readFileSync(join(root, d.source), "utf8").match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : d.page;
}

/** The stylesheet: the app's tokens, then the page rules. Written only into build output, never committed. */
export function stylesheet(root = ROOT) {
  return `/* Generated by scripts/build-evidence.mjs from apps/web/src/styles/tokens.css and scripts/evidence-page.css. */\n${tokensCss(root)}\n${readFileSync(join(root, "scripts/evidence-page.css"), "utf8")}`;
}

/** Every committed generated file and its content: the HTML pages. */
export function generate(root = ROOT, outDir = undefined) {
  const cfg = loadEvidenceConfig(root);
  const pages = new Map([...cfg.documents, ...cfg.files].map((d) => [d.source, d.page]));
  const out = new Map();
  out.set("index.html", indexPage(cfg, root));
  for (const d of cfg.documents) {
    const html = renderMarkdown(readFileSync(join(root, d.source), "utf8"), d.source, pages);
    const body = `<main class="doc"><article class="prose">\n${html}<p><a href="./">All evidence</a></p>\n</article></main>`;
    out.set(d.page, shell({ title: `${titleOf(d, root)} · Sesen evidence`, body, root, cfg, here: d.page }));
  }
  const map = cfg.codeMap;
  out.set(map.page, shell({ title: `${map.title} · Sesen evidence`, body: codeMapBody(collectCodeMap(root, map), map), root, cfg, here: map.page }));
  const pr = cfg.proofs;
  out.set(pr.page, shell({ title: `${pr.title} · Sesen evidence`, body: proofsBody(readProofs(root, outDir, pr), pr), root, cfg, here: pr.page, script: pr.script }));
  return out;
}

/** Names of generated files that are missing, stale or no longer produced. */
export function check(root = ROOT, outDir = join(root, "apps/web/public/evidence")) {
  const want = generate(root, outDir);
  const data = loadEvidenceConfig(root).proofs.data;
  const bad = [];
  for (const [name, content] of want) {
    const p = join(outDir, name);
    if (!existsSync(p) || readFileSync(p, "utf8") !== content) bad.push(name);
  }
  if (existsSync(outDir)) for (const f of readdirSync(outDir)) if (!want.has(f) && f !== data) bad.push(`${f} (not generated)`);
  return bad;
}

function copyAssets(root, dir) {
  const cfg = loadEvidenceConfig(root);
  const dest = join(resolve(dir), "evidence");
  const items = [...cfg.files, SHOT, POSTER, ...cfg.fonts.map((f) => ({ source: f.source, page: `fonts/${posix.basename(f.source)}` }))];
  for (const it of items) {
    const from = join(root, it.source);
    if (!existsSync(from)) throw new Error(`evidence asset missing: ${it.source}`);
    mkdirSync(dirname(join(dest, it.page)), { recursive: true });
    copyFileSync(from, join(dest, it.page));
  }
  writeFileSync(join(dest, "evidence.css"), stylesheet(root));
  copyFileSync(join(root, NODE_SCRIPT.source), join(dest, NODE_SCRIPT.page));
  copyFileSync(join(root, PROOFS_SCRIPT), join(dest, cfg.proofs.script));
  return items.length + 3;
}

if (process.argv[1] && normalize(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === "--check") {
    const bad = check();
    if (bad.length) {
      console.error(`evidence pages out of date: ${bad.join(", ")}\nrun: node scripts/build-evidence.mjs`);
      process.exit(1);
    }
    console.log("evidence pages match the documents");
  } else if (args[0] === "--assets") {
    if (!args[1]) throw new Error("usage: --assets <dir>");
    console.log(`evidence assets copied: ${copyAssets(ROOT, args[1])} into ${relative(process.cwd(), join(resolve(args[1]), "evidence"))}`);
  } else {
    mkdirSync(OUT, { recursive: true });
    for (const [name, content] of generate()) writeFileSync(join(OUT, name), content);
    console.log(`evidence pages written to ${relative(ROOT, OUT)}`);
  }
}
