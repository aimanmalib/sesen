import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error plain ES module script without type declarations
import { proofsBody, readProofs } from "../scripts/proofs-page.mjs";

// Payment proofs page (docs/decisions/0037): rows come only from the export, each with a 32-byte hash and preimage.
const CFG = { data: "proofs.json", title: "Payment proofs", lede: "Lede" };
const temps: string[] = [];
afterAll(() => temps.forEach((d) => rmSync(d, { recursive: true, force: true })));

function exportDir(data: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "sesen-proofs-"));
  temps.push(dir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "proofs.json"), JSON.stringify(data));
  return dir;
}
const pre = "0x" + "11".repeat(32);
const hash = "0x" + createHash("sha256").update(Buffer.from(pre.slice(2), "hex")).digest("hex");
const proof = { paymentHash: hash, preimage: pre, amount: 2e8, kind: "T2", paidAt: Date.UTC(2026, 11, 17, 9, 30), automated: true };

describe("payment proofs page", () => {
  it("renders one row per exported payment with both values in full and the export time", () => {
    const data = readProofs("", exportDir({ exportedAt: Date.UTC(2026, 11, 18, 2, 0), count: 1, proofs: [proof] }), CFG);
    const html = proofsBody(data, CFG) as string;
    expect(html.match(/<tr data-hash=/g)).toHaveLength(1);
    expect(html).toContain(`data-preimage="${pre}"`);
    expect(html).toContain(`<code>${hash}</code>`);
    expect(html).toContain("2026-12-18 02:00 UTC");
    expect(html).toContain("scripted");
    expect(html).toContain("2 CKB");
  });

  it("refuses an export whose count does not match or whose row is not a 32-byte hash and preimage", () => {
    expect(() => readProofs("", exportDir({ exportedAt: 0, count: 2, proofs: [proof] }), CFG)).toThrow(/count/);
    expect(() => readProofs("", exportDir({ exportedAt: 0, count: 1, proofs: [{ ...proof, preimage: "0x12" }] }), CFG)).toThrow(/32-byte/);
  });

  it("says so when there is no export yet", () => {
    const dir = mkdtempSync(join(tmpdir(), "sesen-proofs-"));
    temps.push(dir);
    expect(readProofs("", dir, CFG)).toBeNull();
    expect(proofsBody(null, CFG)).toContain("No export yet.");
  });
});
