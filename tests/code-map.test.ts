import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain ES module script without type declarations
import { codeMapBody, collectCodeMap, lineCount, testNames, trackedFiles } from "../scripts/code-map.mjs";

// The code map page (docs/decisions/0023) on small made-up trees. tests/evidence-pages.test.ts checks the committed page.
const temps: string[] = [];
afterAll(() => temps.forEach((d) => rmSync(d, { recursive: true, force: true })));
afterEach(() => vi.unstubAllEnvs());

function treeOf(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "sesen-code-map-"));
  temps.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

/** Git on a made-up tree, never on the repository whose hook may be running these tests. */
function git(dir: string, ...args: string[]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  execFileSync("git", ["-C", dir, ...args], { env, stdio: "ignore" });
}

const cfg = { title: "Code map", lede: "Lede", tests: "Tests", decisions: 2, areas: [{ path: "apps/x/src", summary: "Server" }] };
const FILES = {
  ".gitignore": "state/\nnode_modules/\n",
  "state/key": "secret-file",
  "node_modules/p/index.js": "1",
  "apps/x/src/a.ts": "const SECRET_SOURCE = 1;\n\n// end\n",
  "apps/x/test/a.test.ts": 'describe("pay", () => { it("settles <once>", () => {}); });\n',
  "docs/decisions/0001-first.md": "# 0001. First\n\nDate: 2026-01-01 · Status: accepted\n",
  "docs/decisions/0002-second.md": "# 0002 Second `x`\n\nDate: 2026-01-02 · Status: accepted\n",
  "docs/decisions/0003-third.md": "# 0003. Third\n\nDate: 2026-01-03 · Status: accepted\n",
  "README.md": "# R\n",
};
const LISTED = Object.keys(FILES).filter((f) => !/^(state|node_modules)\//.test(f)).sort();

describe("tracked files", () => {
  it("are the same list in a checkout and in a copy without .git", () => {
    const dir = treeOf(FILES);
    expect(trackedFiles(dir)).toEqual(LISTED);
    git(dir, "init", "-q");
    git(dir, "add", "-A");
    writeFileSync(join(dir, "draft.txt"), "not added");
    expect(trackedFiles(dir)).toEqual(LISTED);
  });

  it("leave out a linked node_modules folder, which the pattern `node_modules/` does not match", () => {
    const dir = treeOf({ ".gitignore": "node_modules/\n", "a.txt": "a" });
    symlinkSync(tmpdir(), join(dir, "node_modules"));
    expect(trackedFiles(dir)).toEqual([".gitignore", "a.txt"]);
  });

  it("ignore the git variables a hook sets for another repository", () => {
    const dir = treeOf(FILES);
    const other = treeOf({ "other.txt": "x" });
    for (const d of [dir, other]) {
      git(d, "init", "-q");
      git(d, "add", "-A");
    }
    vi.stubEnv("GIT_DIR", join(other, ".git"));
    vi.stubEnv("GIT_INDEX_FILE", join(other, ".git/index"));
    expect(trackedFiles(dir)).toEqual(LISTED);
  });
});

describe("test names", () => {
  it("come from it, test and describe calls, with run-time values shown as names", () => {
    const src = `
      // it("in a comment", () => {})
      describe("outer", () => {
        describe("inner", () => {
          it("plain", () => {});
          it.each([1, 2])("case %s of %d", () => {});
        });
        test(\`state \${state} and \${a.b}\`, () => {});
      });
      test.describe("group", () => { test.only("in group", () => {}); });
      test.describe.configure({ mode: "serial" });
      test("last", async () => { test.info(); const s = 'it("in a string")'; });
      test.skip(slow, "not a test");
    `;
    expect(testNames(src)).toEqual([
      { group: "outer: inner", tests: [{ name: "plain", each: false }, { name: "case … of …", each: true }] },
      { group: "outer", tests: [{ name: "state {state} and …", each: false }] },
      { group: "group", tests: [{ name: "in group", each: false }] },
      { group: "", tests: [{ name: "last", each: false }] },
    ]);
  });
});

describe("the code map page", () => {
  it("counts lines the way wc does, and a last line without a newline", () => {
    expect([lineCount(""), lineCount("a\n"), lineCount("a\n\n"), lineCount("a\nb")]).toEqual([0, 1, 2, 2]);
  });

  it("lists modules, tests, the latest decisions and files, and no source text", () => {
    const html = codeMapBody(collectCodeMap(treeOf(FILES), cfg), cfg) as string;
    expect(html).toContain("1 source module, 3 lines");
    expect(html).toContain("settles &lt;once&gt;");
    expect(html.indexOf("Third")).toBeLessThan(html.indexOf("Second x"));
    expect(html).not.toContain("<strong>First</strong>");
    expect(html).not.toMatch(/SECRET_SOURCE|secret-file|node_modules|state\//);
  });

  it("refuses a source folder that config/evidence.json does not describe", () => {
    const dir = treeOf({ ...FILES, "apps/x/src/new/b.ts": "1\n" });
    expect(() => collectCodeMap(dir, cfg)).toThrow(/apps\/x\/src\/new\/b\.ts/);
  });
});
