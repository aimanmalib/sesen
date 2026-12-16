import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import measured from "../apps/web/src/content/measured.json";
import { costPreview } from "../apps/api/src/requesters";
import type { SesenConfig } from "../apps/api/src/config";
import { exampleBatch, formatRinggit, paidPerTask } from "../apps/web/src/lib/pricing";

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
    expect(b.perTask).toBe(config.pertimbangan_setiap_tugasan - 1);
    expect(b.itemsPerTask).toBe(config.pertimbangan_setiap_tugasan);
    expect(b.tasks).toBe(Math.ceil((b.items * b.judgments) / b.perTask));
    expect(b.totalSen).toBe(b.workersSen + b.feeSen);
    const market = read("docs/MARKET.md");
    expect(market).toContain(`${b.items.toLocaleString("en-GB")} items × ${b.judgments} judgments ÷ ${b.perTask} paid judgments per task = ${b.tasks.toLocaleString("en-GB")} tasks`);
    expect(market).toContain(`= ${formatRinggit(b.totalSen, "en")}`);
  });

  it("counts tasks the way the server's cost preview does: one item of each task is the hidden check", () => {
    const server = costPreview(config as unknown as SesenConfig, config.harga_kerja.contoh_butir, 1, config.harga_kerja.contoh_pertimbangan);
    const b = exampleBatch({ ...config.harga_kerja, pertimbangan_setiap_tugasan: config.pertimbangan_setiap_tugasan, yuran_platform_peratus: config.yuran_platform_peratus });
    expect(b.tasks).toBe(server.tasks);
    // Fixed inputs, not the owner's config: 2,000 items × 3 judgments, five items per task, 30 sen, 10 % fee.
    const fixed = exampleBatch({ sen_setiap_tugasan: 30, contoh_butir: 2000, contoh_pertimbangan: 3, pertimbangan_setiap_tugasan: 5, yuran_platform_peratus: 10 });
    expect(fixed).toMatchObject({ perTask: 4, itemsPerTask: 5, tasks: 1500, workersSen: 45000, feeSen: 4500, totalSen: 49500 });
    expect(formatRinggit(fixed.totalSen, "en")).toBe("RM 495");
    expect(paidPerTask({ pertimbangan_setiap_tugasan: 1 })).toBe(1);
  });

  it("rounds the platform fee to the sen and changes with config", () => {
    const b = exampleBatch({ sen_setiap_tugasan: 25, contoh_butir: 10, contoh_pertimbangan: 3, pertimbangan_setiap_tugasan: 4, yuran_platform_peratus: 15 });
    expect(b).toMatchObject({ tasks: 10, workersSen: 250, feeSen: 38, totalSen: 288 });
    expect(formatRinggit(49500, "en")).toBe("RM 495");
    expect(formatRinggit(33, "en")).toBe("RM 0.33");
    expect(formatRinggit(123456, "ms")).toBe("RM 1,234.56");
  });
});
