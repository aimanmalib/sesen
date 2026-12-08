import { ccc } from "@ckb-ccc/core";
import { describe, expect, it } from "vitest";
import { parseCkbAddress } from "../apps/web/src/lib/ckb-address";
import { makeRecoveryFile, readRecoveryFile } from "../apps/web/src/lib/recovery";
import { answered, emptyAnswer } from "../apps/web/src/lib/task";

// The wallet's pure parts: the withdraw address and the recovery file. CCC (the CKB SDK the API uses) is the
// reference for addresses; no network is touched.
const client = new ccc.ClientPublicTestnet();
const bytes = (n: number, seed: number) => "0x" + Array.from({ length: n }, (_, i) => ((i * 31 + seed * 7) % 256).toString(16).padStart(2, "0")).join("");

describe("CKB address to lock script", () => {
  it("matches CCC for full-format testnet addresses of every hash type and args length", () => {
    const hashTypes = ["type", "data", "data1", "data2"] as const;
    for (const [i, hashType] of hashTypes.entries()) {
      for (const argsLen of [0, 20, 32, 53]) {
        const script = ccc.Script.from({ codeHash: bytes(32, i), hashType, args: bytes(argsLen, argsLen) });
        const address = ccc.Address.fromScript(script, client).toString();
        expect(parseCkbAddress(address, "testnet")).toEqual({ script: { code_hash: script.codeHash, hash_type: hashType, args: script.args } });
        expect(parseCkbAddress(`  ${address.toUpperCase()}  `, "testnet")).toEqual(parseCkbAddress(address, "testnet"));
      }
    }
  });

  it("names what is wrong: a typo, the other network, a short-format address", () => {
    const script = ccc.Script.from({ codeHash: bytes(32, 1), hashType: "type", args: bytes(20, 2) });
    const address = ccc.Address.fromScript(script, client).toString();
    const typo = address.slice(0, 20) + (address[20] === "q" ? "p" : "q") + address.slice(21);
    expect(parseCkbAddress(typo, "testnet")).toEqual({ error: "not_bech32m" });
    expect(parseCkbAddress("hello", "testnet")).toEqual({ error: "not_bech32m" });
    expect(parseCkbAddress(address, "mainnet")).toEqual({ error: "wrong_network" });
    // Deprecated short format (RFC 0021 format type 0x01, bech32 not bech32m) is refused, not guessed.
    expect(parseCkbAddress("ckt1qyqrdsefa43s6m882pcj53m4gdnj4k440axqswmu83", "testnet")).toEqual({ error: "not_bech32m" });
  });
});

describe("recovery file", () => {
  const keys = { fiberKey: Uint8Array.from({ length: 32 }, (_, i) => i), ckbKey: Uint8Array.from({ length: 32 }, (_, i) => 255 - i) };
  const meta = { network: "testnet", nodePubkey: "03" + "5e".repeat(32), session: "tok-1", now: new Date("2026-12-08T00:00:00Z") };

  it("reads back the same keys and session it wrote", () => {
    const text = JSON.stringify(makeRecoveryFile(keys, meta));
    const r = readRecoveryFile(text, "testnet");
    if ("error" in r) throw new Error(r.error);
    expect(r.keys).toEqual(keys);
    expect(r.file.session).toBe("tok-1");
    expect(r.file.nodePubkey).toBe(meta.nodePubkey);
  });

  it("refuses other JSON, another network and damaged keys", () => {
    const file = makeRecoveryFile(keys, meta);
    expect(readRecoveryFile("{", "testnet")).toEqual({ error: "not_json" });
    expect(readRecoveryFile(JSON.stringify({ hello: 1 }), "testnet")).toEqual({ error: "not_recovery" });
    expect(readRecoveryFile(JSON.stringify(file), "mainnet")).toEqual({ error: "wrong_network" });
    expect(readRecoveryFile(JSON.stringify({ ...file, ckbKey: file.ckbKey.slice(2) }), "testnet")).toEqual({ error: "bad_key" });
  });
});

describe("when an item counts as answered", () => {
  it("lets a T2 sentence hold no English word but asks T1 and T3 for a choice", () => {
    expect(answered("T2", emptyAnswer("T2"))).toBe(true);
    expect(answered("T1", emptyAnswer("T1"))).toBe(false);
    expect(answered("T1", "same")).toBe(true);
    expect(answered("T3", emptyAnswer("T3"))).toBe(false);
    expect(answered("T3", "aduan")).toBe(true);
  });
});
