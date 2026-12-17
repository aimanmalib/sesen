import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ConfigError, DEFAULT_CONFIG_PATH, loadConfig, parseConfig } from "../src/config.js";

const raw = () => JSON.parse(readFileSync(DEFAULT_CONFIG_PATH, "utf8")) as Record<string, unknown>;

describe("config/sesen.json", () => {
  it("loads and carries every key PRD 6.3 names", () => {
    const c = loadConfig();
    for (const key of ["mod", "benih_ckb", "dana_pekerja_ckb", "gerbang_jemputan", "pelancaran_awam", "jeda"]) {
      expect(c).toHaveProperty(key);
    }
    expect(c.rangkaian).toBe("testnet");
  });

  it.each([
    ["mainnet", { rangkaian: "mainnet" }, /testnet/],
    ["unknown level", { mod: "L9" }, /mod must be one of/],
    ["negative seed", { benih_ckb: -1 }, /benih_ckb/],
    ["zero task pay", { bayaran_tugasan_ckb: 0 }, /bayaran_tugasan_ckb/],
    ["switch as string", { jeda: "false" }, /jeda/],
    ["http explorer", { penjelajah_tx_url: "http://x" }, /https/],
    ["quiz threshold above questions", { kuiz: { soalan: 4, ambang_lulus: 5 } }, /ambang_lulus/],
    ["minimum time above limit", { masa_minimum_tugasan_s: 400 }, /masa_minimum/],
    ["time warning at or above limit", { amaran_masa_tugasan_s: 300 }, /amaran_masa/],
    ["channel reserve equal to the funding", { rizab_saluran_ckb: 101 }, /rizab_saluran_ckb/],
    ["channel reserve above the funding", { rizab_saluran_ckb: 150 }, /rizab_saluran_ckb/],
    ["seed leaves change below one cell", { benih_ckb: 160, dana_pekerja_ckb: 101 }, /change cell/],
    ["pilot question id with spaces", { pilot: { ...(raw().pilot as object), soalan_skala: ["easy start"] } }, /soalan_skala/],
    ["pilot id in both lists", { pilot: { ...(raw().pilot as object), soalan_terbuka: ["easyStart"] } }, /unique/],
    ["pilot scale of one", { pilot: { ...(raw().pilot as object), skala_maks: 1 } }, /skala_maks/],
  ])("rejects %s", (_name, patch, message) => {
    expect(() => parseConfig({ ...raw(), ...patch })).toThrow(ConfigError);
    expect(() => parseConfig({ ...raw(), ...patch })).toThrow(message);
  });

  it("names a missing file instead of crashing", () => {
    expect(() => loadConfig("/nonexistent/sesen.json")).toThrow(/cannot read config/);
  });
});

describe("eligibility quiz file", () => {
  it("loads, has as many questions as config says and every answer is an option", async () => {
    const { loadQuiz } = await import("../src/quiz.js");
    const { loadConfig } = await import("../src/config.js");
    const quiz = loadQuiz(undefined, loadConfig().kuiz.soalan);
    for (const q of quiz.soalan) expect(q.pilihan[q.jawapan]).toBeDefined();
  });
});
