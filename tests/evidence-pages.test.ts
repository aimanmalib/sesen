import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error plain ES module script without type declarations
import { check, generate, loadEvidenceConfig, resolveLink } from "../scripts/build-evidence.mjs";
// @ts-expect-error plain ES module script without type declarations
import { trackedFiles } from "../scripts/code-map.mjs";

// The static pages under apps/web/public/evidence are generated from the documents (docs/decisions/0019). These tests
// keep them in step with the documents, keep every criterion link pointing at something real, and keep the README table.
const ROOT = join(__dirname, "..");

interface Look { label: string; href: string }
interface Criterion { name: string; look: Look[] }
interface Doc { source: string; page: string; summary: string }
interface EvidenceConfig { site: string; documents: Doc[]; files: Doc[]; criteria: Criterion[] }

const cfg = loadEvidenceConfig(ROOT) as EvidenceConfig;
const pages = generate(ROOT) as Map<string, string>;

// The nine criteria in the event's announcement, in its order (fixed by the organiser, not product data).
const OFFICIAL = [
  "Functional completeness",
  "User flow and experience",
  "Relevance to Fiber Network and CKB",
  "Technical soundness",
  "User friendliness",
  "Market viability",
  "Documentation quality",
  "Practical usefulness",
  "Potential for further development",
];

const temps: string[] = [];
afterAll(() => temps.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A copy of the tracked tree without .git. The generator needs only the names of media files, so those are left empty. */
function copyInputs(): string {
  const dir = mkdtempSync(join(tmpdir(), "sesen-evidence-"));
  temps.push(dir);
  for (const p of trackedFiles(ROOT) as string[]) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    if (/\.(mp4|mp3|wav|png|jpe?g|webp|pdf|woff2?)$/.test(p)) writeFileSync(join(dir, p), "");
    else cpSync(join(ROOT, p), join(dir, p));
  }
  return dir;
}

describe("evidence pages", () => {
  it("are up to date with the documents (run `node scripts/build-evidence.mjs` after editing one)", () => {
    expect(check(ROOT)).toEqual([]);
  });

  it("turn stale when a document changes without a rebuild, and when a stray file sits in the folder", () => {
    const dir = copyInputs();
    expect(check(dir)).toEqual([]);
    const market = join(dir, "docs/MARKET.md");
    writeFileSync(market, readFileSync(market, "utf8") + "\nOne more line.\n");
    writeFileSync(join(dir, "apps/web/public/evidence/old.html"), "<p>old</p>");
    // The stray file is also a new name in the code map.
    expect(check(dir)).toEqual(["market.html", "code.html", "old.html (not generated)"]);
  });

  it("list the nine official criteria, in order, on the index page", () => {
    expect(cfg.criteria.map((c) => c.name)).toEqual(OFFICIAL);
    const index = pages.get("index.html") ?? "";
    expect(index).toContain("Judging criteria: where to look");
    let at = 0;
    for (const name of OFFICIAL) {
      const i = index.indexOf(`<strong>${name}</strong>`, at);
      expect(i, name).toBeGreaterThan(at);
      at = i;
    }
  });

  it("point every criterion at a generated page and heading, a copied file, or an app route", () => {
    const files = new Set(cfg.files.map((f) => f.page));
    for (const c of cfg.criteria) {
      expect(c.look.length, c.name).toBeGreaterThan(0);
      for (const { href } of c.look) {
        if (href.startsWith("/")) {
          expect(["/", "/live"], href).toContain(href);
          continue;
        }
        const [page, hash] = href.split("#") as [string, string | undefined];
        if (files.has(page)) continue;
        const html = pages.get(page);
        expect(html, href).toBeDefined();
        if (hash) expect(html, href).toContain(`id="${hash}"`);
      }
    }
  });

  it("copy the deck and the film from tracked files", () => {
    for (const f of cfg.files) expect(existsSync(join(ROOT, f.source)), f.source).toBe(true);
  });

  it("never link into the repository: documents become pages, everything else plain text", () => {
    const map = new Map([...cfg.documents, ...cfg.files].map((d) => [d.source, d.page]));
    expect(resolveLink("../MARKET.md#market-size", "docs/research/PILOT.md", map)).toEqual({ kind: "url", href: "market.html#market-size" });
    expect(resolveLink("decisions/0003-hosting.md", "docs/ARCHITECTURE.md", map)).toEqual({ kind: "text", path: "docs/decisions/0003-hosting.md" });
    for (const [name, html] of pages) {
      if (!name.endsWith(".html")) continue;
      const hrefs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1] as string);
      for (const h of hrefs) expect(h, `${name}: ${h}`).not.toMatch(/\.md(#|$)|^\.\.\/|github\.com\/[^/]+\/sesen/);
    }
  });

  it("never carry a backtick or other markup into a link address", () => {
    for (const [name, html] of pages) {
      if (!name.endsWith(".html")) continue;
      const hrefs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1] as string);
      for (const h of hrefs) expect(h, `${name}: ${h}`).not.toMatch(/[`<>*|]|%60/);
    }
  });

  it("are also in the README as a table with the absolute page addresses", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    const at = readme.indexOf("## Judging criteria: where to look");
    expect(at).toBeGreaterThan(-1);
    const section = readme.slice(at, readme.indexOf("\n## ", at + 5));
    for (const name of OFFICIAL) expect(section, name).toContain(`| ${name} |`);
    expect(section).toContain(`${cfg.site}/evidence/`);
  });
});
