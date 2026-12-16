import type { WorkerNode } from "../node/types";
import { api, ApiError, saveSession, session } from "./api";
import { fundDirect } from "./direct-funding";

/**
 * Worker onboarding at level L1 (PRD 5.2): start the node on this device, register, receive the seed, open the
 * channel to the platform node, and have the platform confirm it. Every step reports what really happened,
 * with transaction hashes, so the progress panel shows the chain and not an animation.
 */
export type StepId = "node" | "seed" | "channel" | "ready";
export const STEP_IDS: readonly StepId[] = ["node", "seed", "channel", "ready"];
/** Errors the setup panel can explain; anything else shows the generic message. */
export const ERROR_CODES = [
  "no_session",
  "node_unsupported",
  "node_failed",
  "invite_required",
  "invite_invalid",
  "consent_required",
  "pubkey_taken",
  "paused",
  "seed_limit_day",
  "seed_limit_ip",
  "seed_failed",
  "seed_wallet_unavailable",
  "fiber_unavailable",
  "seed_timeout",
  "peer_timeout",
  "channel_timeout",
  "confirm_timeout",
  "unknown",
] as const;
export const errorKey = (code: string): string => ((ERROR_CODES as readonly string[]).includes(code) ? code : "unknown");

export type StepState = "waiting" | "working" | "done";

export interface Progress {
  steps: Record<StepId, StepState>;
  /** "direct": the seed wallet funded the channel itself, one transaction for both steps (S2); null until known. */
  mode: "direct" | "seed" | null;
  seedTx: string | null;
  fundingTx: string | null;
  /** An error code for the failing step, shown with a retry button. */
  error: string | null;
  /** What the browser said when the node did not start, shown small so a worker can pass it on. */
  detail?: string | null;
  /** When the running step started, or when the error came (ms since epoch): time left and automatic retries (ADR 0025). */
  stepAt: number | null;
}

export interface OnboardConfig {
  ckbRpcUrl: string;
  nodePubkey: string;
  nodeAddress: string;
  channelShannons: bigint;
  pollMs: number;
  /** How long to wait for the seed and for the channel before giving up with a retry (ms). */
  patienceMs: number;
  /** How long the node may take to start before setup says so and tries a new instance (ms). */
  nodePatienceMs: number;
  /** Ask for direct channel funding first (config dana_luar.aktif, PRD 3.4 S2). */
  direct: boolean;
}

export const initialProgress = (): Progress => ({
  steps: { node: "waiting", seed: "waiting", channel: "waiting", ready: "waiting" },
  mode: null,
  seedTx: null,
  fundingTx: null,
  error: null,
  stepAt: null,
});

const aborted = () => new DOMException("aborted", "AbortError");

/** Waits `ms`, or rejects with AbortError at once when the run was already replaced or is replaced while waiting. */
export const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(aborted());
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(aborted());
      },
      { once: true },
    );
  });

/** A replaced run (automatic retry, ADR 0025) stops at the next await instead of acting on the node or the API. */
export const stopIfReplaced = (signal: AbortSignal): void => {
  if (signal.aborted) throw aborted();
};

/** Polls `probe` every `pollMs` until it returns a value; throws `timeoutCode` after `patienceMs`. */
export async function until<T>(
  probe: () => Promise<T | null>,
  c: { pollMs: number; patienceMs: number },
  signal: AbortSignal,
  timeoutCode: string,
): Promise<T> {
  const end = Date.now() + c.patienceMs;
  for (;;) {
    const v = await probe();
    stopIfReplaced(signal);
    if (v !== null) return v;
    if (Date.now() > end) throw new Error(timeoutCode);
    await pause(c.pollMs, signal);
  }
}

export interface Registration {
  pseudonym: string;
  inviteCode: string;
  /** The pilot consent screen was accepted (PRD 8.1). */
  consent?: boolean;
}

/** Connects the node to the platform node unless it already is. */
export async function ensurePeer(node: WorkerNode, c: OnboardConfig, signal: AbortSignal): Promise<void> {
  if (await node.hasPeer(c.nodePubkey)) return;
  stopIfReplaced(signal);
  await node.connect(c.nodeAddress);
  stopIfReplaced(signal);
  await until(async () => ((await node.hasPeer(c.nodePubkey)) ? true : null), c, signal, "peer_timeout");
}

export function hasSession(): boolean {
  return session() !== null;
}

class NodeFailure extends Error {
  constructor(readonly detail: string) {
    super("node_failed");
  }
}

/** Downloads and starts the node; whatever goes wrong there (memory, a broken download, silence) ends as `node_failed`. */
async function startNode(load: WorkerNode | (() => Promise<WorkerNode>), c: OnboardConfig) {
  try {
    const node = typeof load === "function" ? await load() : load;
    return { node, ...(await node.start(c.ckbRpcUrl, c.nodePatienceMs)) };
  } catch (e) {
    throw new NodeFailure((e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 160));
  }
}

export async function runOnboarding(
  load: WorkerNode | (() => Promise<WorkerNode>),
  c: OnboardConfig,
  who: Registration | null,
  onUpdate: (p: Progress) => void,
  signal: AbortSignal,
): Promise<void> {
  const p = initialProgress();
  const set = (patch: Partial<Progress>, steps: Partial<Record<StepId, StepState>> = {}) => {
    if (signal.aborted) return; // the panel belongs to the run that replaced this one
    Object.assign(p, patch);
    Object.assign(p.steps, steps);
    if (Object.values(steps).includes("working")) p.stepAt = Date.now();
    onUpdate({ ...p, steps: { ...p.steps } });
  };
  let current: StepId = "node";
  try {
    set({}, { node: "working" });
    const { node, pubkey, fundingLock } = await startNode(load, c);
    stopIfReplaced(signal);
    if (!session()) {
      if (!who) throw new Error("no_session");
      const r = await api<{ token: string }>("POST", "/api/workers", {
        pseudonym: who.pseudonym,
        nodePubkey: pubkey,
        ...(who.inviteCode ? { inviteCode: who.inviteCode } : {}),
        ...(who.consent ? { consent: true } : {}),
      });
      stopIfReplaced(signal);
      saveSession(r.token);
    }
    set({}, { node: "done", seed: "working" });

    current = "seed";
    const directTx = c.direct ? await fundDirect(node, c, signal) : null;
    stopIfReplaced(signal);
    if (directTx) {
      set({ mode: "direct", seedTx: directTx, fundingTx: directTx }, { seed: "done", channel: "working" });
      current = "channel";
    } else {
      set({ mode: "seed" });
      const seed = await api<{ txHash: string | null; status: string }>("POST", "/api/workers/me/seed", { fundingLock });
      stopIfReplaced(signal);
      set({ seedTx: seed.txHash });
      const confirmed = await until(
        async () => {
          const s = await api<{ txHash: string | null; status: string }>("GET", "/api/workers/me/seed");
          if (s.status === "failed") throw new Error("seed_failed");
          if (s.txHash && s.txHash !== p.seedTx) set({ seedTx: s.txHash });
          return s.status === "confirmed" ? s : null;
        },
        c,
        signal,
        "seed_timeout",
      );
      set({ seedTx: confirmed.txHash }, { seed: "done", channel: "working" });

      current = "channel";
      await ensurePeer(node, c, signal);
      const open = await node.channelWith(c.nodePubkey);
      stopIfReplaced(signal);
      if (!open) await node.openChannel(c.nodePubkey, c.channelShannons);
    }
    const ch = await until(
      async () => {
        const x = await node.channelWith(c.nodePubkey);
        if (x?.fundingTxHash && x.fundingTxHash !== p.fundingTx) set({ fundingTx: x.fundingTxHash });
        return x?.state === "ChannelReady" ? x : null;
      },
      c,
      signal,
      "channel_timeout",
    );
    set({ fundingTx: ch.fundingTxHash }, { channel: "done", ready: "working" });

    current = "ready";
    const confirmedChannel = await until(
      async () => {
        try {
          const r = await api<{ ready: boolean; fundingTxHash: string | null }>("POST", "/api/workers/me/channel");
          return r.ready ? r : null;
        } catch (e) {
          if (e instanceof ApiError && e.code === "no_channel") return null;
          throw e;
        }
      },
      c,
      signal,
      "confirm_timeout",
    );
    set({ fundingTx: confirmedChannel.fundingTxHash ?? p.fundingTx }, { ready: "done" });
  } catch (e) {
    if (signal.aborted || (e as Error).name === "AbortError") return;
    const code = e instanceof ApiError ? e.code : (e as Error).message || "unknown";
    const detail = e instanceof NodeFailure ? e.detail : null;
    set({ error: code, detail, stepAt: Date.now() }, { [current]: "waiting" });
  }
}
