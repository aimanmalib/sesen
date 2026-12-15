import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The first three roadmap steps each have one pass condition, written in the roadmap and in the submission form. The
// pilot targets come from the pilot page and the price from config, so changing one place alone fails here.
const ROOT = join(__dirname, "..");
const read = (file: string) => readFileSync(join(ROOT, file), "utf8").replace(/\s+/g, " ");
const first = (text: string, re: RegExp): string => {
  const m = re.exec(text);
  expect(m, String(re)).not.toBeNull();
  return m![1]!;
};

const pilot = read("docs/research/PILOT.md");
const people = first(pilot, /\| People outside the team who finished at least one paid task \| ≥ (\d+) \|/);
const judgments = first(pilot, /\| Judgments by pilot workers \| ≥ (\d+) \|/);
const interviews = first(pilot, /\| Short interviews \| ≥ (\d+) \|/);

const config = JSON.parse(readFileSync(join(ROOT, "config/sesen.json"), "utf8")) as {
  harga_kerja: { sen_setiap_tugasan: number };
  yuran_platform_peratus: number;
};
const worker = config.harga_kerja.sen_setiap_tugasan;
const price = Math.round(worker * (1 + config.yuran_platform_peratus / 100));

describe("roadmap pass conditions", () => {
  it("the roadmap uses the pilot page's targets and the price in config", () => {
    const text = read("docs/GTM-ROADMAP.md");
    expect(text).toContain(`≥ ${people} people outside the team each finish at least one paid task`);
    expect(text).toContain(`≥ ${judgments} judgments and ≥ ${interviews} short interviews`);
    expect(text).toContain(`agrees to ${price} sen a task (${worker} to the worker, ${price - worker} to Sesen)`);
    expect(text).toMatch(/exit code 0 while task pay is switched from CKB to SUSD/);
  });

  it.each(["docs/hantar/SUBMISSION.md", "docs/hantar/SUBMISSION-NOLINKS.md"])("%s gives the same three", (file) => {
    const text = read(file);
    expect(text).toContain(`at least ${people} people outside the team each finish a paid task`);
    expect(text).toContain(`${judgments} judgments and ${interviews} short interviews`);
    expect(text).toContain(`agrees in writing to ${price} sen a task`);
    expect(text).toMatch(/scripted live run passes with task pay in SUSD/);
  });
});
