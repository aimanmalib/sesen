import { createHash } from "node:crypto";
import { FundingRefusedError, LockNotAllowedError, type CkbSeeder, type FundingLock, type RpcScript, type SeedTxStatus, type SignedFunding } from "../../src/seeder.js";

/** Test stand-in for the seed wallet: records sends, answers with deterministic hashes, never touches a chain. */
export const GOOD_LOCK: FundingLock = {
  codeHash: "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8",
  hashType: "type",
  args: "0x" + "c7".repeat(20),
};

export class FakeSeeder implements CkbSeeder {
  readonly kind = "fake";
  readonly sent: { lock: FundingLock; shannons: bigint; txHash: string }[] = [];
  readonly status = new Map<string, SeedTxStatus>();
  failNext = false;
  sendDelayMs = 0;

  async addressOf(lock: FundingLock): Promise<string> {
    if (lock.codeHash !== GOOD_LOCK.codeHash || lock.hashType !== "type") throw new LockNotAllowedError("not the standard lock");
    return `ckt1qfake${lock.args.slice(2, 12)}`;
  }

  async send(lock: FundingLock, shannons: bigint): Promise<string> {
    await this.addressOf(lock);
    if (this.sendDelayMs) await new Promise((r) => setTimeout(r, this.sendDelayMs));
    if (this.failNext) {
      this.failNext = false;
      throw new Error("rpc refused");
    }
    const txHash = "0x" + createHash("sha256").update(`${lock.args}:${this.sent.length}`).digest("hex");
    this.sent.push({ lock, shannons, txHash });
    this.status.set(txHash, "pending");
    return txHash;
  }

  /** What a signed funding takes from the seed wallet; set above the cap to see a refusal. */
  fundingSpend = 0n;
  readonly signedFunding: { tx: unknown; maxSpend: bigint; txHash: string }[] = [];

  async fundingLock(): Promise<RpcScript> {
    return { code_hash: GOOD_LOCK.codeHash, hash_type: "type", args: "0x" + "5e".repeat(20) };
  }

  async signFunding(tx: unknown, maxSpend: bigint): Promise<SignedFunding> {
    const spend = this.fundingSpend || maxSpend - 1000n;
    if (spend > maxSpend) throw new FundingRefusedError(`would take ${spend}`);
    const txHash = "0x" + createHash("sha256").update(`funding:${this.signedFunding.length}:${JSON.stringify(tx)}`).digest("hex");
    this.signedFunding.push({ tx, maxSpend, txHash });
    return { txHash, signedTx: { ...(tx as object), witnesses: ["0xsigned"] }, spend };
  }

  async txStatus(txHash: string): Promise<SeedTxStatus> {
    return this.status.get(txHash) ?? "unknown";
  }
}
