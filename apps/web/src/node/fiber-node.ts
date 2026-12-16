import { Fiber, randomSecretKey } from "@nervosnetwork/fiber-js";
import { parseDocument } from "yaml";
import { loadOrCreateKeys } from "./keystore";
import type { FundingLock, NodeChannel, WorkerNode } from "./types";

/** Fixed per browser so a reload opens the same node store (PRD 5.1). */
const DB_PREFIX = "/sesen-w";
const hex = (n: bigint) => `0x${n.toString(16)}`;
const bare = (k: string) => k.toLowerCase().replace(/^0x/, "");

interface RawChannel {
  channel_id: string;
  channel_outpoint?: string | null;
  pubkey: string;
  state: { state_name: string };
  local_balance?: string;
  received_tlc_balance?: string;
}

/** Rejects with `node_timeout` when the node's workers give no answer in `ms`. */
function inTime<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("node_timeout")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Sizes of the two buffers the node shares with its store: fiber-js's own 50 MB, then smaller for phones short of memory. */
const BUFFER_BYTES = [50 << 20, 16 << 20];

/** A Fiber instance with the largest buffers this device can give; a phone that refuses them all gets the last error. */
function newFiber(): Fiber {
  let refused: unknown;
  for (const size of BUFFER_BYTES) {
    try {
      // Asked for first on their own: fiber-js starts its two workers before its buffers, and would leave them running.
      void new SharedArrayBuffer(2 * size);
      return new Fiber(size, size);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      refused = e;
    }
  }
  throw refused;
}

/** The real node: fiber-js 0.10.1 (WASM) with the same settings the P0 spike measured on testnet (ADR 0002, 0004). */
export function createWorkerNode(): WorkerNode {
  let fiber = newFiber();
  let started: Promise<{ pubkey: string; fundingLock: FundingLock }> | null = null;
  let ownLock: { code_hash: string; hash_type: string; args: string } | null = null;
  const boot = async (ckbRpcUrl: string) => {
    const keys = await loadOrCreateKeys(() => ({ fiberKey: randomSecretKey(), ckbKey: randomSecretKey() }));
    const config = parseDocument(fiber.getDefaultConfig("testnet", ckbRpcUrl), { schema: "failsafe" });
    // A browser node cannot listen or dial TCP bootnodes; it dials the platform node over WSS instead.
    config.setIn(["fiber", "listening_addr"], "/ip4/127.0.0.1/tcp/8228");
    config.setIn(["fiber", "bootnode_addrs"], []);
    config.setIn(["fiber", "announce_listening_addr"], "false");
    // One direct channel to the platform needs no network graph; syncing it stalled WebKit (ADR 0004).
    config.setIn(["fiber", "sync_network_graph"], "false");
    await fiber.start(config.toString({ lineWidth: 0 }), keys.fiberKey, keys.ckbKey, undefined, "error", DB_PREFIX);
    const info = (await fiber.nodeInfo()) as unknown as {
      pubkey: string;
      default_funding_lock_script: { code_hash: string; hash_type: string; args: string };
    };
    const l = info.default_funding_lock_script;
    ownLock = l;
    return { pubkey: bare(info.pubkey), fundingLock: { codeHash: l.code_hash, hashType: l.hash_type, args: l.args } };
  };
  /** The live channel with a peer: the ready one first, else any not yet closed. */
  const channels = async (pubkey: string): Promise<RawChannel[]> =>
    ((await fiber.listChannels({ pubkey: bare(pubkey) } as never)) as unknown as { channels: RawChannel[] }).channels.filter(
      (c) => bare(c.pubkey) === bare(pubkey) && c.state.state_name !== "Closed",
    );
  const channel = async (pubkey: string) => channels(pubkey).then((l) => l.find((x) => x.state.state_name === "ChannelReady") ?? l[0]);
  return {
    /** Starts once per page. fiber-js refuses a second start on one instance, so a failed or silent start gets a new one. */
    start(ckbRpcUrl, patienceMs) {
      started ??= inTime(boot(ckbRpcUrl), patienceMs).catch((e: unknown) => {
        started = null;
        void fiber.stop().catch(() => undefined); // frees the workers of the failed instance
        fiber = newFiber();
        throw e;
      });
      return started;
    },
    async connect(address) {
      await fiber.connectPeer({ address });
    },
    async hasPeer(pubkey) {
      const r = (await fiber.listPeers()) as unknown as { peers: { pubkey: string }[] };
      return r.peers.some((p) => bare(p.pubkey) === bare(pubkey));
    },
    async channelWith(pubkey): Promise<NodeChannel | null> {
      const c = await channel(pubkey);
      if (!c) return null;
      return { channelId: c.channel_id, state: c.state.state_name, fundingTxHash: c.channel_outpoint ? c.channel_outpoint.slice(0, 66) : null };
    },
    async openChannel(pubkey, fundingShannons) {
      await fiber.openChannel({ pubkey: bare(pubkey), funding_amount: hex(fundingShannons), public: false } as never);
    },
    // External funding as the S2 spike measured it (spike/p0/s2.mjs, ADR 0015).
    async openFunded(pubkey, fundingShannons, fundingLock) {
      if (!ownLock) throw new Error("node_not_started");
      const r = (await fiber.openChannelWithExternalFunding({
        pubkey: bare(pubkey),
        funding_amount: hex(fundingShannons),
        public: false,
        funding_lock_script: fundingLock,
        shutdown_script: ownLock,
      } as never)) as unknown as { channel_id: string; unsigned_funding_tx: unknown };
      return { channelId: r.channel_id, unsignedTx: r.unsigned_funding_tx };
    },
    async submitFunding(channelId, signedTx) {
      await fiber.submitSignedFundingTx({ channel_id: channelId, signed_funding_tx: signedTx } as never);
    },
    async abandon(pubkey, channelId) {
      const c = channelId ? (await channels(pubkey)).find((x) => x.channel_id === channelId) : await channel(pubkey);
      if (c && c.state.state_name !== "ChannelReady") await fiber.abandonChannel({ channel_id: c.channel_id } as never);
    },
    // Same calls the P0 spike measured (spike/p0/node.ts); settle_invoice has no wrapper in fiber-js 0.10.1.
    async holdInvoice(paymentHash, amountShannons, expirySeconds, description) {
      const r = (await fiber.invokeCommand("new_invoice", [
        {
          amount: hex(amountShannons),
          currency: "Fibt",
          payment_hash: paymentHash,
          hash_algorithm: "sha256",
          expiry: hex(BigInt(expirySeconds)),
          description,
        },
      ])) as { invoice_address: string };
      return r.invoice_address;
    },
    async invoiceStatus(paymentHash) {
      try {
        const r = (await fiber.getInvoice({ payment_hash: paymentHash } as never)) as unknown as { status: string };
        return r.status;
      } catch {
        return null;
      }
    },
    async settle(paymentHash, preimage) {
      await fiber.invokeCommand("settle_invoice", [{ payment_hash: paymentHash, payment_preimage: preimage }]);
    },
    async cancel(paymentHash) {
      await fiber.cancelInvoice({ payment_hash: paymentHash } as never);
    },
    async balance(pubkey) {
      const c = await channel(pubkey);
      if (!c) return null;
      return {
        channelId: c.channel_id,
        state: c.state.state_name,
        localShannons: BigInt(c.local_balance ?? "0x0"),
        pendingShannons: BigInt(c.received_tlc_balance ?? "0x0"),
      };
    },
    async withdraw(pubkey, closeScript, feeRate) {
      const c = await channel(pubkey);
      if (!c) throw new Error("no_channel");
      await fiber.shutdownChannel({ channel_id: c.channel_id, close_script: closeScript, fee_rate: hex(BigInt(feeRate)) } as never);
    },
  };
}
