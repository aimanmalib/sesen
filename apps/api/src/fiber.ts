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

export interface FiberAdapter {
  /** "fnn" for the real node; anything else is a test stand-in. */
  readonly kind: string;
  parseInvoice(invoice: string): Promise<ParsedInvoice>;
  /** Pays (locks) a hold invoice from the platform node. Resolves once the node has accepted the payment. */
  sendPayment(invoice: string): Promise<{ status: PaymentStatus }>;
  /** Status of the platform node's outgoing payment for this hash; null when the node has no such payment. */
  getPayment(paymentHash: string): Promise<{ status: PaymentStatus } | null>;
}

export class AdapterNotAllowedError extends Error {
  override name = "AdapterNotAllowedError";
}

/** Throws when a production process is handed a stand-in Fiber adapter (PRD 6.4). */
export function assertAdapterAllowed(adapter: FiberAdapter | undefined, nodeEnv = process.env.NODE_ENV): void {
  if (adapter && adapter.kind !== "fnn" && nodeEnv === "production") {
    throw new AdapterNotAllowedError(`refusing to start: Fiber adapter "${adapter.kind}" is for tests only, not production`);
  }
}
