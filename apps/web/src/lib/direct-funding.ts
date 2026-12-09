import type { RpcScript, WorkerNode } from "../node/types";
import { api, ApiError } from "./api";
import { ensurePeer, type OnboardConfig } from "./onboard";

/**
 * Direct channel funding (PRD 3.4 S2, ADR 0015): the node opens its channel with external funding from the platform's
 * seed wallet, the API signs the seed wallet's share, the node broadcasts it. Seed and channel open are one
 * transaction. Returns that transaction's hash, or null when the separate seed should be used instead: the platform
 * gave the turn to someone else, this worker already has a seed, or any step here failed.
 */
type Offer = { mode: "direct"; fundingLock: RpcScript } | { mode: "seed" };
/** Errors that would stop the separate seed as well, so they are shown instead of falling back. */
const FINAL = new Set(["paused", "seed_limit_day", "seed_limit_ip", "no_session"]);

export async function fundDirect(node: WorkerNode, c: OnboardConfig, signal: AbortSignal): Promise<string | null> {
  let offer: Offer;
  try {
    offer = await api<Offer>("POST", "/api/workers/me/funding");
  } catch (e) {
    if (e instanceof ApiError && FINAL.has(e.code)) throw e;
    return null;
  }
  if (offer.mode !== "direct" || (await node.channelWith(c.nodePubkey))) return null;
  await ensurePeer(node, c, signal);
  let signed = false;
  try {
    const open = await node.openFunded(c.nodePubkey, c.channelShannons, offer.fundingLock);
    const s = await api<{ txHash: string; signedTx: unknown }>("POST", "/api/workers/me/funding/sign", { channelId: open.channelId, tx: open.unsignedTx });
    signed = true;
    await node.submitFunding(open.channelId, s.signedTx);
    return s.txHash;
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    await node.abandon(c.nodePubkey).catch(() => undefined);
    if (signed) await api("POST", "/api/workers/me/funding/abandon").catch(() => undefined);
    return null;
  }
}
