/**
 * What the API needs from the platform's Fiber node (P). The real implementation talks to fnn JSON-RPC; a stand-in
 * for tests lives under apps/api/test only. A production process refuses to start with anything but a real node.
 */
export type PaymentStatus = "Created" | "Inflight" | "Success" | "Failed";

export interface ParsedInvoice {
  /** Whole shannons. */
  amount: number;
  /** 0x-prefixed sha256 payment hash. */
  paymentHash: string;
  /** Compressed secp256k1 public key of the node that issued the invoice. */
  payeePubkey: string;
  /** "Fibt" on testnet. */
  currency: string;
}

export interface ChannelInfo {
  channelId: string;
  /** fnn state name, "ChannelReady" once both sides can pay. */
  state: string;
  /** 0x-prefixed CKB transaction hash that funded the channel; null before funding. */
  fundingTxHash: string | null;
  /** Shannons on the platform node's side. */
  localBalance: number;
  /** Shannons on the worker's side. */
  remoteBalance: number;
}

/** fnn invoice states (get_invoice). "Paid" is final; "Cancelled" and "Expired" mean nothing arrived. */
export type InvoiceStatus = "Open" | "Received" | "Paid" | "Cancelled" | "Expired";

export interface FiberAdapter {
  /** "fnn" for the real node; anything else is a test stand-in. */
  readonly kind: string;
  parseInvoice(invoice: string): Promise<ParsedInvoice>;
  /** Pays (locks) a hold invoice from the platform node. Resolves once the node has accepted the payment. */
  sendPayment(invoice: string): Promise<{ status: PaymentStatus }>;
  /** Status of the platform node's outgoing payment for this hash; null when the node has no such payment. */
  getPayment(paymentHash: string): Promise<{ status: PaymentStatus } | null>;
  /** The platform node's channel with this peer (a ready one first); null when there is none. */
  channelWith(peerPubkey: string): Promise<ChannelInfo | null>;
  /**
   * Issues an ordinary (not hold) invoice from the platform node, payable from any testnet Fiber node; it settles by
   * itself when paid. Used to add money to a requester workspace (PRD 3.2).
   */
  issueInvoice(p: { amount: number; description: string; expirySeconds: number }): Promise<{ invoice: string; paymentHash: string }>;
  /** State of an invoice the platform node issued; null when the node does not know the hash. */
  invoiceStatus(paymentHash: string): Promise<InvoiceStatus | null>;
  /** The node's own summary for the admin screen; optional so test stand-ins may leave it out. */
  nodeInfo?(): Promise<NodeSummary>;
}

export interface NodeSummary {
  version: string;
  channelCount: number;
  peersCount: number;
}

export class AdapterNotAllowedError extends Error {
  override name = "AdapterNotAllowedError";
}

/** Throws when a production process is handed a stand-in adapter (PRD 6.4): Fiber must be "fnn", the seed wallet "ccc". */
export function assertAdapterAllowed(adapter: { kind: string } | undefined, nodeEnv = process.env.NODE_ENV, real = "fnn"): void {
  if (adapter && adapter.kind !== real && nodeEnv === "production") {
    throw new AdapterNotAllowedError(`refusing to start: adapter "${adapter.kind}" is for tests only, not production`);
  }
}
