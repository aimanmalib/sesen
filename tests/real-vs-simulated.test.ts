import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../apps/web/src/locales/en.json";
import realStatus from "../apps/web/src/content/real-status.json";

// The real/simulated split is published four times (site /real and /live, README, docs/REAL-VS-SIMULATED.md and the
// submission texts in docs/hantar/SUBMISSION.md).
// The site text is the source; the two documents must carry its rows word for word and in the same order.
const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const split = Object.values(en.realPage.rows).map((r) => `| ${r.real} | ${r.sim} |`);
const state = Object.keys(realStatus.rows).map((k) => {
  const r = en.real.rows[k as keyof typeof en.real.rows];
  return `| ${r.part} | ${r.state} |`;
});

const inOrder = (doc: string, rows: string[]) => {
  let at = -1;
  for (const row of rows) {
    const i = doc.indexOf(row);
    expect(i, `missing row: ${row}`).toBeGreaterThan(-1);
    expect(i, `row out of order: ${row}`).toBeGreaterThan(at);
    at = i;
  }
};

describe("real and simulated tables", () => {
  it("docs/REAL-VS-SIMULATED.md matches the site: declared split and deployed state", () => {
    const doc = read("docs/REAL-VS-SIMULATED.md");
    inOrder(doc, split);
    inOrder(doc, state);
  });

  it("README carries the declared split", () => {
    inOrder(read("README.md"), split);
  });

  it("the submission texts carry the declared split", () => {
    inOrder(read("docs/hantar/SUBMISSION.md"), split);
  });
});
