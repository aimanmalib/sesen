import { KINDS, type Kind } from "./task";

/**
 * A requester's batch link (`/work?batch=<id>&kind=<T1|T2|T3>`, JR2b). The page keeps it for this tab in
 * sessionStorage, so it survives the wallet setup and a reload; each task request then names the batch, and the server
 * serves that batch first while it runs and has work (ADR 0030). An id that is not a running batch is ignored there.
 */
const KEY = "sesen.batch";

export interface BatchLink {
  batch: number;
  kind: Kind | null;
}

export function parseBatchLink(search: string): BatchLink | null {
  const q = new URLSearchParams(search);
  const batch = Number(q.get("batch"));
  if (!Number.isSafeInteger(batch) || batch <= 0) return null;
  const kind = q.get("kind");
  return { batch, kind: (KINDS as readonly string[]).includes(kind ?? "") ? (kind as Kind) : null };
}

/** Reads the link from the address bar into this tab's storage; returns the link this tab works from, if any. */
export function rememberBatchLink(search: string): BatchLink | null {
  const fromUrl = parseBatchLink(search);
  try {
    if (fromUrl) sessionStorage.setItem(KEY, JSON.stringify(fromUrl));
    const saved = sessionStorage.getItem(KEY);
    return fromUrl ?? (saved ? (JSON.parse(saved) as BatchLink) : null);
  } catch {
    return fromUrl;
  }
}
