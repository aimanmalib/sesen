/** The worker's in-browser Fiber node as the onboarding flow sees it (PRD 5.1, K-4). Keys never leave the device. */
export interface FundingLock {
  codeHash: string;
  hashType: string;
  args: string;
}

export interface NodeChannel {
  channelId: string;
  /** fnn state name; "ChannelReady" once payments can flow. */
  state: string;
  /** 0x-prefixed funding transaction hash, once the channel is funded. */
  fundingTxHash: string | null;
}

export interface WorkerNode {
  /** Starts the node with the keys kept on this device (made on the first visit). */
  start(ckbRpcUrl: string): Promise<{ pubkey: string; fundingLock: FundingLock }>;
  connect(address: string): Promise<void>;
  hasPeer(pubkey: string): Promise<boolean>;
  channelWith(pubkey: string): Promise<NodeChannel | null>;
  openChannel(pubkey: string, fundingShannons: bigint): Promise<void>;
  /**
   * Hold invoice for one task (PRD 5.3): the node knows only the payment hash; the preimage stays with the platform
   * until the check passes. Returns the encoded invoice.
   */
  holdInvoice(paymentHash: string, amountShannons: bigint, expirySeconds: number, description: string): Promise<string>;
  /** fnn invoice status ("Open", "Received", "Paid", "Cancelled", "Expired"); null when this node has no such invoice. */
  invoiceStatus(paymentHash: string): Promise<string | null>;
  /** Claims a received payment with the preimage the platform released. */
  settle(paymentHash: string, preimage: string): Promise<void>;
  /** Releases a received payment back to the platform; nothing moves. */
  cancel(paymentHash: string): Promise<void>;
}
