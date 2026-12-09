import { readFileSync } from "node:fs";
import { ccc } from "@ckb-ccc/core";

/**
 * Sends the on-chain seed (PRD 5.2, K-5) from the platform's seed wallet to a worker's browser node.
 * The seed wallet is its own key (ADR 0007), separate from the key fnn uses to fund channels, so the two never race
 * for the same cells. Sends run one at a time. The key is read from a file and never logged or returned.
 */
export interface FundingLock {
  codeHash: string;
  hashType: string;
  args: string;
}

export type SeedTxStatus = "pending" | "committed" | "rejected" | "unknown";

export interface CkbSeeder {
  /** "ccc" for the real wallet; anything else is a test stand-in. */
  readonly kind: string;
  /** Testnet address of a worker's funding lock; throws when the lock is not the standard single-key lock. */
  addressOf(lock: FundingLock): Promise<string>;
  /** Sends `shannons` to the lock; resolves with the transaction hash once the CKB node accepted it. */
  send(lock: FundingLock, shannons: bigint): Promise<string>;
  txStatus(txHash: string): Promise<SeedTxStatus>;
  /** Shannons left in the seed wallet; optional so test stand-ins may leave it out. */
  balance?(): Promise<bigint>;
}

export class LockNotAllowedError extends Error {
  override name = "LockNotAllowedError";
}

const HEX32 = /^0x[0-9a-f]{64}$/;
const ARGS20 = /^0x[0-9a-f]{40}$/;

export class CccSeeder implements CkbSeeder {
  readonly kind = "ccc";
  private readonly client: ccc.Client;
  private readonly signer: ccc.SignerCkbPrivateKey;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(rpcUrl: string, keyFile: string) {
    const hex = readFileSync(keyFile, "utf8").trim().replace(/^0x/, "");
    if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("seed wallet key file is not a 32-byte hex key");
    this.client = new ccc.ClientPublicTestnet({ url: rpcUrl });
    this.signer = new ccc.SignerCkbPrivateKey(this.client, `0x${hex}`);
  }

  private async script(lock: FundingLock): Promise<ccc.Script> {
    const known = await this.client.getKnownScript(ccc.KnownScript.Secp256k1Blake160);
    const codeHash = lock.codeHash.toLowerCase();
    if (!HEX32.test(codeHash) || codeHash !== known.codeHash || lock.hashType !== known.hashType || !ARGS20.test(lock.args.toLowerCase())) {
      throw new LockNotAllowedError("only the standard secp256k1 single-key lock can receive a seed");
    }
    return ccc.Script.from({ codeHash, hashType: known.hashType, args: lock.args.toLowerCase() });
  }

  async addressOf(lock: FundingLock): Promise<string> {
    return ccc.Address.fromScript(await this.script(lock), this.client).toString();
  }

  send(lock: FundingLock, shannons: bigint): Promise<string> {
    const run = async () => {
      const tx = ccc.Transaction.from({ outputs: [{ lock: await this.script(lock), capacity: shannons }] });
      await tx.completeInputsByCapacity(this.signer);
      await tx.completeFeeBy(this.signer, 1000);
      // CCC's own Transaction type trips exactOptionalPropertyTypes against its *Like input type; the value is the same.
      return this.signer.sendTransaction(tx as unknown as ccc.TransactionLike);
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  async txStatus(txHash: string): Promise<SeedTxStatus> {
    const r = await this.client.getTransaction(txHash);
    if (!r) return "unknown";
    if (r.status === "committed") return "committed";
    if (r.status === "rejected") return "rejected";
    return "pending";
  }

  async balance(): Promise<bigint> {
    return this.signer.getBalance();
  }
}
