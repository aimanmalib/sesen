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
}
