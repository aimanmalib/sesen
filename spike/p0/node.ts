// P0 spike, browser side (PRD 5.5): one in-browser Fiber node (fiber-js 0.10.1) that plays the worker W.
// The driver (run.mjs) calls the functions on window.p0 through Playwright. Keys are generated here and never leave the page.
import { Fiber, randomSecretKey } from "@nervosnetwork/fiber-js";
import { parseDocument } from "yaml";

const fiber = new Fiber();
const hex = (n: bigint) => `0x${n.toString(16)}`;

async function start(ckbRpcUrl: string, dbPrefix: string) {
  const config = parseDocument(fiber.getDefaultConfig("testnet", ckbRpcUrl), { schema: "failsafe" });
  // A browser node cannot listen and cannot dial the TCP bootnodes; it dials the platform node explicitly.
  config.setIn(["fiber", "listening_addr"], "/ip4/127.0.0.1/tcp/8228");
  config.setIn(["fiber", "bootnode_addrs"], []);
  config.setIn(["fiber", "announce_listening_addr"], "false");
  // The worker's node only ever talks to the platform node over one direct channel, so it needs no network graph.
  // Syncing the testnet graph into IndexedDB stalled the node in WebKit before the channel's funding finished.
  config.setIn(["fiber", "sync_network_graph"], "false");
  await fiber.start(config.toString({ lineWidth: 0 }), randomSecretKey(), randomSecretKey(), undefined, "info", dbPrefix);
  return fiber.nodeInfo();
}

async function connect(address: string) {
  await fiber.connectPeer({ address });
}

async function peers() {
  return fiber.listPeers();
}

async function openChannel(pubkey: string, fundingShannon: string) {
  return fiber.openChannel({ pubkey, funding_amount: hex(BigInt(fundingShannon)), public: false });
}

// S2 (PRD 3.4): the channel is funded straight from the platform's seed wallet, so seed + channel open is one transaction.
// The node builds the funding transaction from the seed wallet's cells; the driver signs it outside the page.
type Script = { code_hash: string; hash_type: string; args: string };
async function openExternal(pubkey: string, fundingShannon: string, fundingLock: Script, shutdownLock: Script) {
  return fiber.openChannelWithExternalFunding({
    pubkey,
    funding_amount: hex(BigInt(fundingShannon)),
    public: false,
    funding_lock_script: fundingLock,
    shutdown_script: shutdownLock,
  } as never);
}

async function submitFunding(channelId: string, signedTx: unknown) {
  return fiber.submitSignedFundingTx({ channel_id: channelId, signed_funding_tx: signedTx } as never);
}

async function channels() {
  return fiber.listChannels({ include_closed: true } as never);
}

// Hold invoice (PRD 5.3): the page knows only the hash; the preimage stays with the platform until the check passes.
async function holdInvoice(paymentHash: string, amountShannon: string, expirySeconds: number, description: string) {
  return fiber.invokeCommand("new_invoice", [
    {
      amount: hex(BigInt(amountShannon)),
      currency: "Fibt",
      payment_hash: paymentHash,
      hash_algorithm: "sha256",
      expiry: hex(BigInt(expirySeconds)),
      description,
    },
  ]);
}

async function invoice(paymentHash: string) {
  return fiber.getInvoice({ payment_hash: paymentHash });
}

async function settle(paymentHash: string, preimage: string) {
  return fiber.invokeCommand("settle_invoice", [{ payment_hash: paymentHash, payment_preimage: preimage }]);
}

async function cancel(paymentHash: string) {
  return fiber.cancelInvoice({ payment_hash: paymentHash });
}

// Paying an ordinary invoice (the requester-funding check): W sends over its channel to the node that issued it.
async function pay(invoiceAddress: string) {
  return fiber.sendPayment({ invoice: invoiceAddress } as never);
}

async function payment(paymentHash: string) {
  return fiber.getPayment({ payment_hash: paymentHash } as never);
}

declare global {
  interface Window {
    p0: Record<string, (...args: never[]) => Promise<unknown>>;
  }
}

window.p0 = { start, connect, peers, openChannel, openExternal, submitFunding, channels, holdInvoice, invoice, settle, cancel, pay, payment } as Window["p0"];
document.getElementById("log")!.textContent += `\nready crossOriginIsolated=${String(globalThis.crossOriginIsolated)}`;
