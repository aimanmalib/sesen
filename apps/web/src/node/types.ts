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

/** The worker's side of the channel with the platform, as the node reports it (PRD 3.1 step 4). */
export interface ChannelBalance {
  channelId: string;
  state: string;
  /** What the worker can withdraw now, in shannons. */
  localShannons: bigint;
  /** Shannons held in a task lock that is not settled yet. */
  pendingShannons: bigint;
}

/** A lock script in Fiber's JSON-RPC form, as the seed wallet's lock comes from the API (S2). */
export interface RpcScript {
  code_hash: string;
  hash_type: string;
  args: string;
}

export interface CloseScript {
  code_hash: string;
  hash_type: string;
  args: string;
}

export interface WorkerNode {
  /** Starts the node with the keys kept on this device (made on the first visit). */
  start(ckbRpcUrl: string, patienceMs: number): Promise<{ pubkey: string; fundingLock: FundingLock }>;
  connect(address: string): Promise<void>;
  hasPeer(pubkey: string): Promise<boolean>;
  channelWith(pubkey: string): Promise<NodeChannel | null>;
  openChannel(pubkey: string, fundingShannons: bigint): Promise<void>;
  /**
   * Opens the channel with external funding (PRD 3.4 S2): the node builds the funding transaction from `fundingLock`'s
   * cells (the platform's seed wallet) and returns it unsigned; its own lock receives the balance when it closes.
   */
  openFunded(pubkey: string, fundingShannons: bigint, fundingLock: RpcScript): Promise<{ channelId: string; unsignedTx: unknown }>;
  /** Hands the node the funding transaction the seed wallet signed; the node broadcasts it. */
  submitFunding(channelId: string, signedTx: unknown): Promise<void>;
  /**
   * Drops a channel with this peer that never became ready, so a fresh one can be opened. With `channelId`, only that
   * channel (the one the caller opened itself); without it, the peer's first unready channel.
   */
  abandon(pubkey: string, channelId?: string): Promise<void>;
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
  /** Balance of the open (or closing) channel with this peer; null when there is none. */
  balance(pubkey: string): Promise<ChannelBalance | null>;
  /** Closes the channel cooperatively; the worker's balance goes on-chain to `closeScript`. */
  withdraw(pubkey: string, closeScript: CloseScript, feeRateShannonsPerKb: number): Promise<void>;
}
