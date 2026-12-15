// The code map page for judges (docs/decisions/0023-code-map.md): the tracked files, the length of every source module,
// the name of every test and the latest decision titles. Names and counts only, never source text.
// scripts/build-evidence.mjs writes the result to apps/web/public/evidence/code.html.
import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import ts from "typescript";

const SOURCE = /^apps\/[^/]+\/src\//;
const TEST = /\.(test|spec)\.[cm]?tsx?$/;
const RUNNERS = new Set(["it", "test"]);
const MODIFIERS = new Set(["only", "skip", "each", "concurrent", "sequential"]);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (n) => n.toLocaleString("en-US");
const count = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Git without the variables a hook sets: GIT_DIR and friends would point every call at the hook's repository. */
function git(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  return execFileSync("git", args, { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
}

function isCheckout(root) {
  try {
    return realpathSync(git(["-C", root, "rev-parse", "--show-toplevel"]).trim()) === realpathSync(root);
  } catch {
    return false;
  }
}

/** Tracked files. A copy without .git (git archive) gives the same list: every file its .gitignore files do not exclude. */
export function trackedFiles(root) {
  let out;
  if (isCheckout(root)) out = git(["-C", root, "ls-files", "-z"]);
  else {
    const empty = mkdtempSync(join(tmpdir(), "sesen-map-"));
    try {
      git(["init", "-q", "--bare", empty]);
      out = git([`--git-dir=${empty}`, `--work-tree=${root}`, "-C", root, "ls-files", "-z", "--others", "--exclude-per-directory=.gitignore"]);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  }
  // Plain files only: a deleted file is gone, and a linked node_modules folder is not a file of the repository.
  return out.split("\0").filter((f) => f && lstatSync(join(root, f), { throwIfNoEntry: false })?.isFile()).sort(byName);
}

export function lineCount(text) {
  return text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

/** "it", "test" or "describe" when the callee is one of them, with its modifiers; null for anything else (test.info). */
function callKind(callee) {
  let node = callee;
  if (ts.isCallExpression(node)) node = node.expression; // it.each(cases)("name", …)
  const names = [];
  while (ts.isPropertyAccessExpression(node)) {
    names.unshift(node.name.text);
    node = node.expression;
  }
  if (!ts.isIdentifier(node)) return null;
  let kind = node.text;
  if (kind === "test" && names[0] === "describe") kind = names.shift();
  if (!RUNNERS.has(kind) && kind !== "describe") return null;
  if (names.some((n) => !MODIFIERS.has(n))) return null;
  const each = names.includes("each");
  if (each !== ts.isCallExpression(callee)) return null; // the inner it.each(cases) itself
  return { kind: kind === "describe" ? "group" : "test", each };
}

/** A test's name as text. Values filled in at run time show as the variable's name in braces, or as an ellipsis. */
function nameOf(arg) {
  if (!arg) return null;
  if (ts.isStringLiteralLike(arg)) return arg.text;
  if (!ts.isTemplateExpression(arg)) return null;
  const part = (s) => (ts.isIdentifier(s.expression) ? `{${s.expression.text}}` : "…") + s.literal.text;
  return arg.head.text + arg.templateSpans.map(part).join("");
}

/** The test names in a file, under their describe groups: [{ group, tests: [{ name, each }] }]. */
export function testNames(text, file = "x.ts") {
  const groups = new Map();
  const visit = (node, path) => {
    let next = path;
    if (ts.isCallExpression(node)) {
      const call = callKind(node.expression);
      const name = call && nameOf(node.arguments[0]);
      if (name && call.kind === "group") next = [...path, name];
      else if (name) {
        const key = path.join(": ");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ name: call.each ? name.replace(/%[sdifjo]/g, "…") : name, each: call.each });
      }
    }
    ts.forEachChild(node, (c) => visit(c, next));
  };
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), []);
  return [...groups].map(([group, tests]) => ({ group, tests }));
}

/** Title, number and date of the latest decision records, newest first. */
function decisions(root, files, limit) {
  return files
    .filter((f) => /^docs\/decisions\/\d{4}-[^/]+\.md$/.test(f))
    .sort((a, b) => byName(b, a))
    .slice(0, limit)
    .map((f) => {
      const text = readFileSync(join(root, f), "utf8");
      const title = text.match(/^#\s+(\d{4})\.?\s+(.+)$/m);
      if (!title) throw new Error(`no numbered title in ${f}`);
      return { file: f, id: title[1], title: title[2].trim().replace(/`/g, ""), date: text.match(/^Date: (\d{4}-\d{2}-\d{2})/m)?.[1] ?? "" };
    });
}

/** Everything the page shows, read from the tree at `root`. */
export function collectCodeMap(root, cfg) {
  const files = trackedFiles(root);
  const read = (f) => readFileSync(join(root, f), "utf8");
  const modules = files.filter((f) => SOURCE.test(f)).map((f) => ({ file: f, lines: lineCount(read(f)) }));
  const areas = cfg.areas.map((a) => ({ ...a, modules: modules.filter((m) => posix.dirname(m.file) === a.path) }));
  const placed = new Set(areas.flatMap((a) => a.modules.map((m) => m.file)));
  const lost = modules.filter((m) => !placed.has(m.file)).map((m) => m.file);
  if (lost.length) throw new Error(`no codeMap area in config/evidence.json for: ${lost.join(", ")}`);
  const tests = files.filter((f) => TEST.test(f)).map((f) => ({ file: f, groups: testNames(read(f), f) }));
  return { files, modules, areas, tests, decisions: decisions(root, files, cfg.decisions) };
}

const fold = (label, note, inner) =>
  `<details class="fold"><summary><code>${esc(label)}</code><span>${esc(note)}</span></summary>\n<div>${inner}</div></details>`;

function testList(groups) {
  return groups
    .map(({ group, tests }) => {
      const items = tests.map((t) => `<li>${esc(t.name)}${t.each ? ' <span class="quiet">(once per case)</span>' : ""}</li>`).join("\n");
      return `${group ? `<p><strong>${esc(group)}</strong></p>\n` : ""}<ul>\n${items}\n</ul>`;
    })
    .join("\n");
}

/** Nested lists for the files under one top-level folder. */
function tree(paths) {
  const dirs = new Map();
  const here = [];
  for (const p of paths) {
    const cut = p.indexOf("/");
    if (cut < 0) here.push(p);
    else dirs.set(p.slice(0, cut), [...(dirs.get(p.slice(0, cut)) ?? []), p.slice(cut + 1)]);
  }
  const sub = [...dirs].map(([d, inner]) => `<li>${esc(d)}/\n${tree(inner)}</li>`);
  return `<ul>\n${[...sub, ...here.map((f) => `<li>${esc(f)}</li>`)].join("\n")}\n</ul>`;
}

/** The page body for the evidence shell. */
export function codeMapBody(map, cfg) {
  const lines = (list) => list.reduce((n, m) => n + m.lines, 0);
  const named = (t) => t.groups.reduce((n, g) => n + g.tests.length, 0);
  const total = map.tests.reduce((n, t) => n + named(t), 0);
  const areas = map.areas
    .map((a) => {
      const rows = a.modules.map((m) => `<tr><td><code>${esc(posix.basename(m.file))}</code></td><td>${num(m.lines)}</td></tr>`).join("\n");
      const table = `<p>${esc(a.summary)}</p>\n<table class="count"><thead><tr><th>Module</th><th>Lines</th></tr></thead><tbody>\n${rows}\n</tbody></table>`;
      return fold(a.path, `${count(a.modules.length, "module")}, ${count(lines(a.modules), "line")}`, table);
    })
    .join("\n");
  const tests = map.tests.map((t) => fold(t.file, count(named(t), "test"), testList(t.groups))).join("\n");
  const records = map.decisions.map((d) => `<li><strong>${esc(d.title)}</strong><p><code>${esc(d.file)}</code> <time>${esc(d.date)}</time></p></li>`).join("\n");
  const tops = new Map();
  for (const f of map.files) {
    const top = f.includes("/") ? f.slice(0, f.indexOf("/") + 1) : "";
    tops.set(top, [...(tops.get(top) ?? []), f.slice(top.length)]);
  }
  const folders = [...tops].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : byName(a, b)));
  const files = folders.map(([top, list]) => fold(top || "Top level", count(list.length, "file"), `<div class="tree">${tree(list)}</div>`)).join("\n");
  return `<main class="doc"><article class="prose">
<h1>${esc(cfg.title)}</h1>
<p>${esc(cfg.lede)}</p>
<ul>
<li><a href="#modules">Modules</a>: ${count(map.modules.length, "source module")}, ${count(lines(map.modules), "line")}, comments and blank lines included</li>
<li><a href="#tests">Tests</a>: ${count(total, "test")} in ${count(map.tests.length, "file")}; a test written for a list of cases counts once</li>
<li><a href="#decisions">Decisions</a>: the latest ${num(map.decisions.length)} records, newest first</li>
<li><a href="#files">Files</a>: ${count(map.files.length, "tracked file")}</li>
</ul>
<h2 id="modules">Modules</h2>
${areas}
<h2 id="tests">Tests</h2>
<p>${esc(cfg.tests)}</p>
${tests}
<h2 id="decisions">Decisions</h2>
<ul class="rows records">
${records}
</ul>
<h2 id="files">Files</h2>
${files}
<p><a href="./">All evidence</a></p>
</article></main>`;
}
