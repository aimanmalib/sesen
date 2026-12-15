import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The proof wall (/live, the landing page's proof section) and the worker wallet list only the latest payments
// (config/sesen.json dinding.bayaran_maks and dompet.bayaran_maks); their totals cover all of them. No text a judge
// reads or hears may say a list shows every payment (ADR 0018), including the video narration and its captions.
const ROOT = join(__dirname, "..");
const FILES = [
  "apps/web/src/locales/en.json",
  "apps/web/src/locales/ms.json",
  "README.md",
  "docs/hantar/SUBMISSION.md",
  "docs/hantar/SUBMISSION-NOLINKS.md",
  "docs/REAL-VS-SIMULATED.md",
  "docs/ARCHITECTURE.md",
  "deck/kandungan.json",
  "video/skrip.json",
  "video/demo.vtt",
  "video/index.html",
];
const CLAIM = /every payment|lists every|every one|every paid task|each payment|all payments|setiap bayaran|setiap satu|semua bayaran/i;

// Matches that are true and not about a cut list, each with the reason.
const TRUE_MATCHES: { file: string; text: string; why: string }[] = [
  { file: "apps/web/src/locales/ms.json", text: "Sehingga {max} butir, {chars} aksara setiap satu.", why: "character limit per item" },
  { file: "README.md", text: "kerana setiap bayaran PayPal atau bank ada kos tetap", why: "fixed cost of each bank or PayPal payout" },
  { file: "docs/hantar/SUBMISSION.md", text: "platform fee on every paid task", why: "the fee applies to every paid task" },
  { file: "docs/hantar/SUBMISSION-NOLINKS.md", text: "platform fee on every paid task", why: "generated copy of the line above" },
];

const strip = (file: string, text: string) =>
  TRUE_MATCHES.filter((m) => m.file === file).reduce((t, m) => t.split(m.text).join(""), text);

describe("proof wall and wallet claims", () => {
  it.each(FILES)("%s does not say a list shows every payment", (file) => {
    const text = strip(file, readFileSync(join(ROOT, file), "utf8"));
    const hits = text.split("\n").filter((line) => CLAIM.test(line));
    expect(hits).toEqual([]);
  });

  it("every allowed match still exists, so the list stays honest", () => {
    for (const m of TRUE_MATCHES) expect(readFileSync(join(ROOT, m.file), "utf8"), m.why).toContain(m.text);
  });
});
