import type { FiberAdapter, NodeSummary } from "./fiber.js";

/** What the admin screen shows about the platform node: whether it answered, and its own summary when it did. */
export async function nodeStatus(fiber: FiberAdapter | undefined): Promise<{ reachable: boolean; info: NodeSummary | null }> {
  if (!fiber?.nodeInfo) return { reachable: false, info: null };
  try {
    return { reachable: true, info: await fiber.nodeInfo() };
  } catch {
    return { reachable: false, info: null };
  }
}

/** The public part of GET /api/health (docs/decisions/0036): no balance, address or key, only what anyone may see. */
export interface PublicNodeStatus {
  reachable: boolean;
  version: string | null;
  channels: number | null;
  peers: number | null;
  checkedAt: string;
}

/**
 * Asks the node at most once per `cacheS` seconds and shares the answer; calls in between get the last reading.
 * Concurrent calls wait for the same request, so a burst of health checks reaches the node once.
 */
export function cachedNodeStatus(fiber: FiberAdapter | undefined, cacheS: number, now: () => number = Date.now): () => Promise<PublicNodeStatus> {
  let last: { at: number; value: PublicNodeStatus } | null = null;
  let pending: Promise<PublicNodeStatus> | null = null;
  return async () => {
    const t = now();
    if (last && t - last.at < cacheS * 1000) return last.value;
    pending ??= nodeStatus(fiber)
      .then(({ reachable, info }) => {
        const value: PublicNodeStatus = {
          reachable,
          version: info?.version ?? null,
          channels: info?.channelCount ?? null,
          peers: info?.peersCount ?? null,
          checkedAt: new Date(t).toISOString(),
        };
        last = { at: t, value };
        return value;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}
