import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ES module script without type declarations
import { bundleHasRoute, collect, extractUrls, pageUrls, problem, ruleFor, siteMentions } from "../scripts/check-links.mjs";

// The parts of the link check that need no network: which URLs are found, and what counts as the right document.
const ROOT = join(__dirname, "..");
const SITE = "https://example.test";
const cfg = { markers: { "https://other.test/a": "quoted words" }, websocket: ["https://node.test/"], json_rpc: ["https://rpc.test/"] };
const SHELL = '<title>App</title><div id="root"></div><script src="/assets/index-1.js"></script>';
const page = (text: string, status = 200, type = "text/html") => ({ status, type, text });

describe("finding links", () => {
  it("takes URLs out of Markdown, HTML and prose without the punctuation around them", () => {
    expect(extractUrls("See [a](https://a.test/x), (https://b.test/y). «https://c.test/z» https://d.test/w?q=1&amp;r=2, end")).toEqual([
      "https://a.test/x", "https://b.test/y", "https://c.test/z", "https://d.test/w?q=1&r=2",
    ]);
    expect(extractUrls("https://a.test/wiki/X_(y) and [t](https://a.test/wiki/X_(y)).")).toEqual(["https://a.test/wiki/X_(y)"]);
  });

  it("resolves relative links of an evidence page and the bare site name in the deck", () => {
    expect(pageUrls('<a href="market.html#size">m</a><a href="/live">l</a>', `${SITE}/evidence/index.html`)).toEqual([
      `${SITE}/evidence/market.html#size`, `${SITE}/live`,
    ]);
    expect(siteMentions("Live: example.test/live, node.example.test", SITE)).toEqual([`${SITE}/live`]);
  });

  it("reads all four sources", () => {
    const site = JSON.parse(readFileSync(join(ROOT, "config/evidence.json"), "utf8")).site as string;
    const sources = new Set([...(collect(site) as Map<string, string[]>).values()].flat());
    for (const s of ["docs/hantar/SUBMISSION.md", "README.md", "deck/kandungan.json", "apps/web/public/evidence/index.html"]) {
      expect(sources, s).toContain(s);
    }
  });

  it("finds no address with a backtick or other markup in it, prose included", () => {
    // 17 Dec 2026: a row that described a broken link wrote that link in full, and the check picked it up from the text.
    const site = JSON.parse(readFileSync(join(ROOT, "config/evidence.json"), "utf8")).site as string;
    for (const [u, from] of collect(site) as Map<string, string[]>) expect(u, `${u} in ${from.join(", ")}`).not.toMatch(/[`<>*|]|%60/i);
  });

  it("has a marker for every API address of the site that a judge can meet", () => {
    // An API answers JSON, never the app shell or a page title, so without a marker the check fails it (17 Dec 2026).
    const real = JSON.parse(readFileSync(join(ROOT, "config/links.json"), "utf8"));
    const site = JSON.parse(readFileSync(join(ROOT, "config/evidence.json"), "utf8")).site as string;
    const api = [...(collect(site) as Map<string, string[]>).keys()].filter((u) => u.startsWith(`${site}/api/`));
    expect(api.length).toBeGreaterThan(0);
    for (const u of api) expect(ruleFor(u, site, real), u).toMatchObject({ kind: "marker" });
  });
});

describe("judging an answer", () => {
  const evidence = ruleFor(`${SITE}/evidence/market.html`, SITE, cfg);

  it("does not accept the app shell, whatever the status", () => {
    expect(problem(evidence, page(SHELL))).toMatch(/shell/);
    expect(problem(ruleFor("https://else.test/", SITE, cfg), page(SHELL))).toMatch(/shell/);
  });

  it("wants the committed page's title, and the section the link names", () => {
    const title = /<title>[^<]*/.exec(readFileSync(join(ROOT, "apps/web/public/evidence/market.html"), "utf8"))![0];
    const url = `${SITE}/evidence/market.html#size`;
    expect(problem(evidence, page(`${title}</title><h2 id="size">`), url)).toBeNull();
    expect(problem(evidence, page(`${title}</title>`), url)).toMatch(/#size/);
    expect(problem(evidence, page("<title>Other</title>"))).toMatch(/not found/);
  });

  it("fails an evidence address that the repository does not have", () => {
    const rule = ruleFor(`${SITE}/evidence/tiada.html`, SITE, cfg);
    expect(existsSync(join(ROOT, "apps/web/public/evidence/tiada.html"))).toBe(false);
    expect(problem(rule, page("<title>Fine</title>"))).toMatch(/no such evidence page/);
  });

  it("checks files by content type and outside pages by quoted words or a real title", () => {
    const pdf = ruleFor(`${SITE}/evidence/deck.pdf`, SITE, cfg);
    expect(problem(pdf, page("", 200, "application/pdf"))).toBeNull();
    expect(problem(pdf, page(SHELL))).toMatch(/content type/);
    const quoted = ruleFor("https://other.test/a", SITE, cfg);
    expect(problem(quoted, page("<title>T</title> quoted words"))).toBeNull();
    expect(problem(quoted, page("<title>T</title>"))).toMatch(/not found/);
    const outside = ruleFor("https://else.test/", SITE, cfg);
    expect(problem(outside, page("<title>\n Real page </title>"))).toBeNull();
    expect(problem(outside, page("<title>Just a moment...</title>"))).toMatch(/title/);
    expect(problem(outside, page("<title>Real page</title>", 404))).toBe("status 404");
  });

  it("knows an app page only when the bundle has it in its page table", () => {
    const js = 'x={"/":a,"/live":b};y={href:`/ghost`}';
    expect(bundleHasRoute(js, "/live")).toBe(true);
    expect(bundleHasRoute(js, "/ghost")).toBe(false);
  });
});

describe("what the documents say about the gate", () => {
  it.each(["README.md", "CONTRIBUTING.md", "deck/kandungan.json", "deck/index.html", "docs/hantar/SUBMISSION.md"])("%s does not claim a run on every push", (f) => {
    expect(readFileSync(join(ROOT, f), "utf8")).not.toMatch(/(on|in CI on) every (push|commit)/i);
  });
});
