import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Dark is the designed default (PRD K-14); light is the visitor's choice. Both must keep every text pair readable.
const css = readFileSync(join(__dirname, "..", "apps", "web", "src", "styles", "tokens.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const dark = block(":root");
const themes = { dark, light: { ...dark, ...block(':root[data-theme="light"]') } };

describe("colour tokens: text contrast in both themes", () => {
  for (const [name, t] of Object.entries(themes)) {
    for (const text of ["ink", "ink-quiet"]) {
      for (const ground of ["bg", "surface", "accent-soft"]) {
        it(`${name}: ${text} on ${ground} is at least 4.5:1`, () => {
          expect(contrast(t[text], t[ground])).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
    it(`${name}: text on the accent is at least 4.5:1`, () => {
      expect(contrast(t["on-accent"], t.accent)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("a pair below 4.5:1 fails (the check is not vacuous)", () => {
    expect(contrast("#a7b0ae", "#fffcf6")).toBeLessThan(4.5);
  });
});
