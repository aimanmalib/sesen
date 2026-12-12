import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// README links code by line ([`symbol`](path#Lnn)) and shows images by relative path. A code edit that moves a line, or
// a renamed image, would leave the README pointing at the wrong place while still looking fine; these tests catch it.
const ROOT = join(__dirname, "..");
const README = readFileSync(join(ROOT, "README.md"), "utf8");

const codeLinks = [...README.matchAll(/\[`([^`]+)`\]\(([^)#\s]+)#L(\d+)\)/g)].map((m) => ({
  symbol: m[1] as string,
  path: m[2] as string,
  line: Number(m[3]),
}));

// Relative targets of Markdown links and images, and of HTML src/href; external URLs and in-page anchors are skipped.
const relativeTargets = [
  ...[...README.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1] as string),
  ...[...README.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] as string),
]
  .filter((t) => !/^(https?:|mailto:|#)/.test(t))
  .map((t) => t.replace(/#.*$/, ""));

describe("README code links", () => {
  it("has the «Where we use Fiber» links", () => {
    expect(codeLinks.length).toBeGreaterThanOrEqual(10);
  });

  it.each(codeLinks)("$path line $line contains $symbol", ({ symbol, path, line }) => {
    const file = join(ROOT, path);
    expect(existsSync(file), `${path} is missing`).toBe(true);
    const lines = readFileSync(file, "utf8").split("\n");
    expect(line, `${path} has ${lines.length} lines`).toBeLessThanOrEqual(lines.length);
    // The last dotted part is the name that must be on that line (fiber.connectPeer -> connectPeer).
    const name = symbol.includes(" ") ? symbol : (symbol.split(".").pop() as string);
    expect(lines[line - 1], `${path}#L${line}`).toContain(name);
  });
});

describe("README relative links and images", () => {
  it("finds relative targets", () => {
    expect(relativeTargets.length).toBeGreaterThan(5);
  });

  it.each([...new Set(relativeTargets)])("%s exists", (target) => {
    expect(existsSync(join(ROOT, decodeURIComponent(target)))).toBe(true);
  });
});
