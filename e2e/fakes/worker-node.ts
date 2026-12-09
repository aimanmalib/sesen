import { loadOrCreateKeys } from "../../apps/web/src/node/keystore";
import type { ChannelBalance, NodeChannel, WorkerNode } from "../../apps/web/src/node/types";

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
  const amounts = new Map<string, bigint>();
  // What the worker put into the channel when opening it (frozen fixture, shannons).
  let local = 100_00000000n;
  let closing = false;
  return {
    async start() {
      // Real keys in this browser's store, as the real node keeps them, so the recovery file has something to carry.
      const rand = () => crypto.getRandomValues(new Uint8Array(32));
      await loadOrCreateKeys(() => ({ fiberKey: rand(), ckbKey: rand() }));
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
    async openFunded(_pubkey, fundingShannons, fundingLock) {
      (globalThis as { __sesenFunded?: unknown }).__sesenFunded = { fundingShannons: String(fundingShannons), fundingLock };
      return { channelId: "0xc4", unsignedTx: { version: "0x0", inputs: [], outputs: [], witnesses: [] } };
    },
    async submitFunding(_channelId, signedTx) {
      (globalThis as { __sesenSubmitted?: unknown }).__sesenSubmitted = signedTx;
      polls = 0;
    },
    async abandon() {
      polls = -1;
    },
    async holdInvoice(paymentHash, amountShannons) {
      invoices.set(paymentHash, "Open");
      amounts.set(paymentHash, amountShannons);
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
      local += amounts.get(paymentHash) ?? 0n;
    },
    async cancel(paymentHash) {
      if (invoices.get(paymentHash) === "Paid") throw new Error("invoice is paid");
      invoices.set(paymentHash, "Cancelled");
    },
    async balance(): Promise<ChannelBalance | null> {
      if (polls < 0) return null;
      const pending = [...invoices].filter(([, st]) => st === "Received").reduce((sum, [h]) => sum + (amounts.get(h) ?? 0n), 0n);
      return { channelId: "0xc4", state: closing ? "ShuttingDown" : "ChannelReady", localShannons: local, pendingShannons: pending };
    },
    async withdraw(_pubkey, closeScript, feeRate) {
      if (polls < 0 || closing) throw new Error("no_channel");
      closing = true;
      // Tests read what the page asked the node to do.
      (globalThis as { __sesenWithdraw?: unknown }).__sesenWithdraw = { closeScript, feeRate };
    },
  };
}
