import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import measured from "../apps/web/src/content/measured.json";
import { exampleBatch, formatRinggit } from "../apps/web/src/lib/pricing";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const results = read("docs/TEST-RESULTS.md");
const config = JSON.parse(read("config/sesen.json")) as {
  harga_kerja: { sen_setiap_tugasan: number; contoh_butir: number; contoh_pertimbangan: number };
  pertimbangan_setiap_tugasan: number;
  yuran_platform_peratus: number;
};

describe("landing page figures", () => {
  const figures = Object.entries(measured).filter(([, v]) => typeof v === "object") as [string, { value: number; source: string }][];

  it("every measured figure quotes a line that is still in docs/TEST-RESULTS.md and holds the figure", () => {
    expect(figures.length).toBeGreaterThanOrEqual(6);
    for (const [name, f] of figures) {
      expect(results.includes(f.source), `${name}: source text not in TEST-RESULTS.md`).toBe(true);
      expect(f.source.includes(String(f.value)), `${name}: ${f.value} not in its source text`).toBe(true);
    }
  });

  it("links point at evidence pages or files that exist in the build", () => {
    const local = ["howMeasured", "market"].map((k) => String(measured[k as keyof typeof measured]));
    for (const href of local) {
      const [path, anchor] = href.split("#");
      const page = read(`apps/web/public${path}`);
      if (anchor) expect(page, href).toContain(`id="${anchor}"`);
    }
    expect(read("config/evidence.json")).toContain(`"page": "${measured.film.replace("/evidence/", "")}"`);
  });
});

describe("requester price example", () => {
  it("works the example batch out from config, the same sum docs/MARKET.md writes", () => {
    const b = exampleBatch({ ...config.harga_kerja, pertimbangan_setiap_tugasan: config.pertimbangan_setiap_tugasan, yuran_platform_peratus: config.yuran_platform_peratus });
    expect(b.tasks).toBe(Math.ceil((b.items * b.judgments) / b.perTask));
    expect(b.totalSen).toBe(b.workersSen + b.feeSen);
    const market = read("docs/MARKET.md");
    expect(market).toContain(`${b.items.toLocaleString("en-GB")} items × ${b.judgments} judgments ÷ ${b.perTask} judgments per task = ${b.tasks.toLocaleString("en-GB")} tasks`);
    expect(market).toContain(`= ${formatRinggit(b.totalSen, "en")}`);
  });

  it("rounds the platform fee to the sen and changes with config", () => {
    const b = exampleBatch({ sen_setiap_tugasan: 25, contoh_butir: 10, contoh_pertimbangan: 3, pertimbangan_setiap_tugasan: 4, yuran_platform_peratus: 15 });
    expect(b).toMatchObject({ tasks: 8, workersSen: 200, feeSen: 30, totalSen: 230 });
    expect(formatRinggit(39600, "en")).toBe("RM 396");
    expect(formatRinggit(33, "en")).toBe("RM 0.33");
    expect(formatRinggit(123456, "ms")).toBe("RM 1,234.56");
  });
});
