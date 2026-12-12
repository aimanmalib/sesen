import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

// docs/hantar/SUBMISSION.md holds the text pasted into the submission form, one `## ` section per official field.
// These checks keep it pasteable: every field present, the summaries inside their word ranges, links that resolve,
// and no placeholder left behind.
const ROOT = join(__dirname, "..");
const FILE = "docs/hantar/SUBMISSION.md";
const text = readFileSync(join(ROOT, FILE), "utf8");

// The CKBoost quests «Share your project details» and «Project submission», fields in the order the campaign lists them.
const FIELDS = [
  "Team update",
  "Team name",
  "Project overview",
  "Problem or pain point",
  "Value proposition",
  "Target audience",
  "Market research and size",
  "Competition and differentiation",
  "Product-market fit",
  "Validation and traction",
  "User experience, onboarding and go-to-market",
  "Revenue model and sustainability",
  "Fiber use and system design",
  "Technical implementation and roadmap",
  "Security, regulation and key risks",
  "Project pitch",
  "Demo video",
  "Hosted demo (or interface) and testing instructions",
  "What works now and what comes next",
];

const section = (title: string): string => {
  const start = text.indexOf(`\n## ${title}\n`);
  expect(start, `missing section: ${title}`).toBeGreaterThan(-1);
  const body = text.slice(start + title.length + 5);
  const end = body.search(/\n#{1,2} /);
  return end === -1 ? body : body.slice(0, end);
};

// Words as a form counts them: prose only, without link targets or markdown marks.
const words = (s: string): number =>
  s
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/[*_`<>[\]]/g, " ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

describe("submission texts", () => {
  it("has one section per official field, in the announcement's order", () => {
    const at = FIELDS.map((f) => text.indexOf(`\n## ${f}\n`));
    at.forEach((i, n) => expect(i, `missing section: ${FIELDS[n]}`).toBeGreaterThan(-1));
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("keeps the project overview (the announcement's project summary) at 120 to 150 words", () => {
    const n = words(section("Project overview"));
    expect(n).toBeGreaterThanOrEqual(120);
    expect(n).toBeLessThanOrEqual(150);
  });

  it("keeps the market answer at about 200 words (at most 260)", () => {
    expect(words(section("Market research and size"))).toBeLessThanOrEqual(260);
  });

  it("keeps the project pitch at 2 to 3 sentences, as the form asks", () => {
    const sentences = section("Project pitch").trim().split(/(?<=[.!?])\s+/);
    expect(sentences.length).toBeGreaterThanOrEqual(2);
    expect(sentences.length).toBeLessThanOrEqual(3);
  });

  it("links only to files that exist", () => {
    const links = [...text.matchAll(/\]\(([^)#]+)(#[^)]*)?\)/g)].map((m) => m[1]).filter((l) => !/^https?:/.test(l));
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(existsSync(join(ROOT, dirname(FILE), l)), l).toBe(true);
  });

  it("leaves no placeholder", () => {
    expect(text).not.toMatch(/\bTODO\b|\bTBD\b|lorem|\[PEMILIK|XXX/i);
  });
});
