import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { preimageMatches, sha256Hex } from "../apps/web/src/lib/preimage";

// The proof wall's Check button (ADR 0037): sha256(preimage) computed with Web Crypto must equal the payment hash.
const pair = () => {
  const pre = randomBytes(32);
  return { preimage: "0x" + pre.toString("hex"), hash: "0x" + createHash("sha256").update(pre).digest("hex") };
};

describe("preimage check", () => {
  it("hashes the preimage bytes, not its hex text", async () => {
    const { preimage, hash } = pair();
    expect(await sha256Hex(preimage)).toBe(hash);
  });

  it("passes for a real pair and fails when one character of either side changes", async () => {
    for (let n = 0; n < 5; n++) {
      const { preimage, hash } = pair();
      expect(await preimageMatches(preimage, hash)).toBe(true);
      expect(await preimageMatches(preimage, hash.toUpperCase().replace("0X", "0x"))).toBe(true);
      const at = 2 + Math.floor(Math.random() * 64);
      const flip = (s: string) => s.slice(0, at) + (s[at] === "0" ? "1" : "0") + s.slice(at + 1);
      expect(await preimageMatches(flip(preimage), hash)).toBe(false);
      expect(await preimageMatches(preimage, flip(hash))).toBe(false);
    }
  });

  it("answers false for a value that is not hex", async () => {
    expect(await preimageMatches("0xzz", "0x00")).toBe(false);
    expect(await preimageMatches("", "0x00")).toBe(false);
    expect(await preimageMatches("0xabc", "0x00")).toBe(false);
  });
});
