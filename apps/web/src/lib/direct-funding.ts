import type { RpcScript, WorkerNode } from "../node/types";
import { api, ApiError } from "./api";
import { ensurePeer, stopIfReplaced, type OnboardConfig } from "./onboard";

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
  stopIfReplaced(signal);
  if (offer.mode !== "direct" || (await node.channelWith(c.nodePubkey))) return null;
  stopIfReplaced(signal);
  await ensurePeer(node, c, signal);
  // Only the channel this run opened is ever dropped here: an earlier run that was replaced (ADR 0025) can finish
  // late, and by then the channel with the platform peer may be the new run's.
  let channelId: string | undefined;
  let signed = false;
  let submitted = false;
  try {
    const open = await node.openFunded(c.nodePubkey, c.channelShannons, offer.fundingLock);
    channelId = open.channelId;
    stopIfReplaced(signal);
    const s = await api<{ txHash: string; signedTx: unknown }>("POST", "/api/workers/me/funding/sign", { channelId: open.channelId, tx: open.unsignedTx });
    signed = true;
    // Once the seed wallet has signed for this channel, the node gets the transaction even if this run was replaced
    // meanwhile: the seed row now waits for it, and the new run picks the channel up instead of timing out.
    await node.submitFunding(open.channelId, s.signedTx);
    submitted = true;
    stopIfReplaced(signal);
    return s.txHash;
  } catch (e) {
    if (signal.aborted) {
      // Replaced: drop only this run's own unfunded channel; the funding turn and the peer belong to the new run.
      if (channelId && !submitted) await node.abandon(c.nodePubkey, channelId).catch(() => undefined);
      throw e instanceof DOMException && e.name === "AbortError" ? e : new DOMException("aborted", "AbortError");
    }
    if ((e as Error).name === "AbortError") throw e;
    await node.abandon(c.nodePubkey, channelId).catch(() => undefined);
    if (signed) await api("POST", "/api/workers/me/funding/abandon").catch(() => undefined);
    return null;
  }
}
