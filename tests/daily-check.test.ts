import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ES module script without type declarations
import { problems } from "../scripts/daily-check.mjs";

// The daily check must fail (exit 1, one sentence per problem) on low balances, many seeds or a failed smoke. The
// limits here are a fixed example, so changing config/sesen.json does not change these tests.
const config = {
  benih_had_sehari: 100,
  auto_terima: { auto_accept_channel_ckb_funding_amount: 600 },
  pantau: { dompet_benih_min_ckb: 2000, perbendaharaan_min_ckb: 60000, benih_amaran_peratus: 80, asap_had_s: 60, asap_cuba: 2 },
};
const good = { seed_wallet_ckb: 2000, treasury_ckb: 60000, seeds_24h: 79, smoke: { ok: true, tries: 1 } };

describe("daily check", () => {
  it("says nothing at the limits themselves", () => {
    expect(problems(config, good)).toEqual([]);
  });

  it.each([
    ["seed wallet below", { seed_wallet_ckb: 1999.9 }, "seed wallet holds 1999 CKB, below 2000"],
    ["treasury below", { treasury_ckb: 59999 }, "treasury holds 59999 CKB, below 60000; about 99 more workers"],
    ["seeds at the share", { seeds_24h: 80 }, "80 of 100 daily seeds used"],
    ["smoke failed", { smoke: { ok: false, tries: 2, error: "setup error at channel" } }, "live smoke failed 2 time(s): setup error at channel"],
    ["seed wallet unreadable", { seed_wallet_ckb: null }, "seed wallet balance could not be read"],
    ["treasury unreadable", { treasury_ckb: null }, "treasury balance could not be read"],
    ["seeds unreadable", { seeds_24h: null }, "could not be counted"],
  ])("reports: %s", (_name, change, text) => {
    const found = problems(config, { ...good, ...change });
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(text);
  });

  it("exits 1 with an ALERT line on a low balance and 0 when all is well", () => {
    const dir = mkdtempSync(join(tmpdir(), "sesen-daily-"));
    try {
      const run = (readings: object) => {
        writeFileSync(join(dir, "config.json"), JSON.stringify(config));
        writeFileSync(join(dir, "r.json"), JSON.stringify(readings));
        return spawnSync(process.execPath, [join(__dirname, "../scripts/daily-check.mjs"), "--readings", join(dir, "r.json")], {
          encoding: "utf8",
          env: { ...process.env, SESEN_CONFIG: join(dir, "config.json") },
        });
      };
      const low = run({ ...good, seed_wallet_ckb: 10 });
      expect([low.status, low.stdout]).toEqual([1, expect.stringContaining("ALERT: seed wallet holds 10 CKB")]);
      const ok = run(good);
      expect([ok.status, ok.stdout]).toEqual([0, expect.stringMatching(/\nOK\n$/)]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
