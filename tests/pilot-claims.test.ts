import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The pilot opened on 2026-12-15 (docs/research/PILOT.md). Two kinds of sentence are wrong since then, in either
// language: «no outside users», and a count of people where pilot-metrics.sh counted worker accounts.
const ROOT = join(__dirname, "..");
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const FILES = [
  "README.md",
  "apps/web/src/locales/en.json",
  "apps/web/src/locales/ms.json",
  "docs/research/PILOT.md",
  "docs/MARKET.md",
  "docs/GTM-ROADMAP.md",
  "docs/REAL-VS-SIMULATED.md",
  "docs/hantar/SUBMISSION.md",
  "docs/hantar/SUBMISSION-NOLINKS.md",
  "deck/kandungan.json",
];
const NO_USERS = /no outside\s+(?:users?|testers?)|no pilot (?:users?|participants?)|(?:belum ada|tiada)\s+(?:pengguna|penguji)\s+luar/i;
const PEOPLE_COUNT = /(?:\d+|one|two|three)\s+(?:people|persons?|outside\s+testers?)\s+(?:have\s+|has\s+|had\s+)?(?:joined|finished)/i;

// The film was recorded before the pilot link was shared. REAL-VS-SIMULATED.md quotes its caption; the submission
// text only says the closing caption is out of date, so the form never repeats the old claim.
const QUOTED = /«no outside\s+users yet»/g;
const OUT_OF_DATE = /closing caption is out of date/;

describe("pilot claims", () => {
  it.each(FILES)("%s does not deny the pilot or count accounts as people", (file) => {
    const text = read(file).replace(QUOTED, "");
    expect(text.match(NO_USERS)?.[0]).toBeUndefined();
    expect(text.match(PEOPLE_COUNT)?.[0]).toBeUndefined();
  });

  it("explains the film's older caption for as long as the film carries it", () => {
    const filmSaysSo = NO_USERS.test(read("video/index.html"));
    expect(read("docs/REAL-VS-SIMULATED.md").search(QUOTED) >= 0, "docs/REAL-VS-SIMULATED.md").toBe(filmSaysSo);
    for (const file of ["docs/hantar/SUBMISSION.md", "docs/hantar/SUBMISSION-NOLINKS.md"]) {
      expect(OUT_OF_DATE.test(read(file)), file).toBe(filmSaysSo);
      expect(read(file).search(QUOTED), file).toBe(-1);
    }
  });
});
