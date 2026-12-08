import type { NodeChannel, WorkerNode } from "../../apps/web/src/node/types";

/**
 * Stand-in for the worker's in-browser Fiber node, used only by browser tests (vite alias when SESEN_FAKE_NODE=1).
 * It walks the same states as fiber-js: no peer -> peer -> channel negotiating -> ChannelReady, a little at a time.
 */
const PUBKEY = "03" + "5e".repeat(32);
export const FAKE_FUNDING_TX = "0x" + "fd".repeat(32);

export function createWorkerNode(): WorkerNode {
  let peer = false;
  let polls = -1;
  // Hold invoices: Open until the first status read (the stubbed platform "pays" it), then Received.
  const invoices = new Map<string, string>();
  return {
    async start() {
      await new Promise((r) => setTimeout(r, 150));
      return {
        pubkey: PUBKEY,
        fundingLock: { codeHash: "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8", hashType: "type", args: "0x" + "c7".repeat(20) },
      };
    },
    async connect() {
      peer = true;
    },
    async hasPeer() {
      return peer;
    },
    async channelWith(): Promise<NodeChannel | null> {
      if (polls < 0) return null;
      polls += 1;
      return { channelId: "0xc4", state: polls >= 2 ? "ChannelReady" : "AwaitingChannelReady", fundingTxHash: polls >= 1 ? FAKE_FUNDING_TX : null };
    },
    async openChannel() {
      polls = 0;
    },
    async holdInvoice(paymentHash) {
      invoices.set(paymentHash, "Open");
      return `fibt-test-${paymentHash.slice(2, 10)}`;
    },
    async invoiceStatus(paymentHash) {
      const s = invoices.get(paymentHash) ?? null;
      if (s === "Open") invoices.set(paymentHash, "Received");
      return s;
    },
    async settle(paymentHash) {
      if (invoices.get(paymentHash) !== "Received") throw new Error("invoice is not received");
      invoices.set(paymentHash, "Paid");
    },
    async cancel(paymentHash) {
      if (invoices.get(paymentHash) === "Paid") throw new Error("invoice is paid");
      invoices.set(paymentHash, "Cancelled");
    },
  };
}
