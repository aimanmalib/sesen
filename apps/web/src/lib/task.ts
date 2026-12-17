import type { WorkerNode } from "../node/types";
import { api, ApiError, session } from "./api";
import { pause, until } from "./onboard";

/**
 * One paid task in the browser (PRD 5.3). The platform hands over a payment hash; this device's node makes a hold
 * invoice for it and the platform pays (locks) it. After the answers, a pass brings the preimage and the node
 * settles; anything else cancels the invoice and nothing moves. Every state shown comes from the node or the API.
 */
/** Task kinds (PRD 7): T1 more natural translation, T2 tap the English words, T3 message intent. */
export const KINDS = ["T2", "T1", "T3"] as const;
export type Kind = (typeof KINDS)[number];

export type ItemContent = { tokens: string[] } | { en: string; a: string; b: string } | { teks: string; niat: string[] };
export interface TaskItem {
  id: number;
  content: ItemContent;
}
/** T2: tapped word positions; T1: "a" | "b" | "same"; T3: an intent id. null = not answered yet. */
export type ItemAnswer = number[] | string | null;

export interface TaskView {
  id: number;
  template: string;
  kind: Kind;
  status: "requested" | "locked" | "submitted" | "passed" | "failed" | "abandoned" | "expired";
  held: boolean;
  paymentHash: string;
  /** Whole shannons. */
  amount: number;
  expiresAt: number;
  lockedAt: number | null;
  decidedAt: number | null;
  paidAt: number | null;
  refundedAt: number | null;
  reason: string | null;
  items: TaskItem[];
  preimage?: string;
}

export interface Answer {
  itemId: number;
  value: ItemAnswer;
  ms: number;
}

/** Whether an item may be left as it is: a T2 sentence may hold no English word; T1 and T3 need a choice. */
export const answered = (kind: Kind, v: ItemAnswer): boolean => (kind === "T2" ? Array.isArray(v) : typeof v === "string");
export const emptyAnswer = (kind: Kind): ItemAnswer => (kind === "T2" ? [] : null);

export interface TaskConfig {
  pollMs: number;
  patienceMs: number;
  /** Hold invoice expiry, the task's time limit. */
  expirySeconds: number;
  /** Sesen's node. A phone drops its link when the screen sleeps; without the link Sesen cannot pay (ADR 0028). */
  peer?: { pubkey: string; address: string };
}

/** Connects this node to Sesen's node again when the link dropped, before anything needs a payment to cross it. */
export async function reconnect(node: WorkerNode, c: TaskConfig, signal: AbortSignal, force = false): Promise<void> {
  const peer = c.peer;
  if (!peer || (!force && (await node.hasPeer(peer.pubkey)))) return;
  await node.connect(peer.address);
  await until(async () => ((await node.hasPeer(peer.pubkey)) ? true : null), c, signal, "peer_timeout");
}

/** Errors the task card can explain; anything else shows the generic message. */
export const TASK_ERRORS = [
  "quiz_required",
  "practice_required",
  "no_task_available",
  "active_task_exists",
  "paused",
  "fiber_unavailable",
  "invoice_mismatch",
  "insufficient_funds",
  "payment_not_accepted",
  "expired",
  "lock_timeout",
  "release_timeout",
  "peer_timeout",
  "worker_unreachable",
  "unknown",
] as const;
export const taskErrorKey = (code: string): string => ((TASK_ERRORS as readonly string[]).includes(code) ? code : "unknown");
export const codeOf = (e: unknown): string => (e instanceof ApiError ? e.code : e instanceof Error ? e.message : "unknown");

const DONE_INVOICE = new Set(["Cancelled", "Expired"]);

/** Requests a task, makes its hold invoice and waits until this node sees the platform's payment arrive (locked). */
/** `batch`: the batch link this tab opened (lib/batch-link.ts); the server serves that batch first. */
export async function beginTask(node: WorkerNode, c: TaskConfig, signal: AbortSignal, kind?: Kind, batch?: number): Promise<TaskView> {
  await reconnect(node, c, signal);
  const body = { ...(kind ? { kind } : {}), ...(batch ? { batch } : {}) };
  const t = await api<TaskView>("POST", "/api/tasks", Object.keys(body).length ? body : undefined);
  try {
    const invoice = await node.holdInvoice(t.paymentHash, BigInt(t.amount), c.expirySeconds, `Sesen task ${t.id}`);
    const locked = await lock(node, c, signal, t.id, invoice);
    await until(
      async () => {
        const s = await node.invoiceStatus(t.paymentHash);
        if (s && DONE_INVOICE.has(s)) throw new Error("lock_timeout");
        return s === "Received" ? true : null;
      },
      c,
      signal,
      "lock_timeout",
    );
    return locked;
  } catch (e) {
    // Leave nothing half-open: the task is given back and any payment that did arrive is released.
    if (!signal.aborted) await leaveTask(node, c, t, signal).catch(() => undefined);
    throw e;
  }
}

/** How many times the same invoice is sent again after Sesen found no route to this node, and the wait between. */
const RELINK_TRIES = 3;
const RELINK_WAIT_POLLS = 5;

/**
 * Asks Sesen to pay (lock) the invoice. When Sesen finds no route to this node, the link can be dead even though this
 * node still lists the peer (a phone that slept), so it dials again and sends the same invoice (ADR 0028).
 */
async function lock(node: WorkerNode, c: TaskConfig, signal: AbortSignal, id: number, invoice: string): Promise<TaskView> {
  for (let i = 0; ; i++) {
    try {
      return await api<TaskView>("POST", `/api/tasks/${id}/invoice`, { invoice });
    } catch (e) {
      if (codeOf(e) !== "worker_unreachable" || !c.peer || i >= RELINK_TRIES) throw e;
      await reconnect(node, c, signal, true);
      await pause(c.pollMs * RELINK_WAIT_POLLS, signal);
    }
  }
}

/** Dials Sesen's node when this node no longer lists it as a peer; a failed dial is tried again on a later poll. */
async function redial(node: WorkerNode, c: TaskConfig): Promise<void> {
  const peer = c.peer;
  if (!peer || (await node.hasPeer(peer.pubkey).catch(() => true))) return;
  await node.connect(peer.address).catch(() => undefined);
}

/** Sends the answers; the platform checks them and the result is released on this node. */
export async function submitTask(node: WorkerNode, c: TaskConfig, t: TaskView, answers: Answer[], signal: AbortSignal): Promise<TaskView> {
  let decided: TaskView;
  // The settle after a pass also crosses the link; a reconnect that fails here must not lose the answers.
  await reconnect(node, c, signal).catch(() => undefined);
  try {
    decided = await api<TaskView>("POST", `/api/tasks/${t.id}/submit`, { answers });
  } catch (e) {
    if (codeOf(e) !== "expired") throw e;
    decided = await api<TaskView>("GET", `/api/tasks/${t.id}`);
  }
  return releaseTask(node, c, decided, signal);
}

/** The worker leaves (or the page closes): the task is given back and its invoice cancelled. */
export async function leaveTask(node: WorkerNode, c: TaskConfig, t: TaskView, signal: AbortSignal): Promise<TaskView> {
  let cur = t;
  if (t.status === "requested" || t.status === "locked") {
    cur = await api<TaskView>("POST", `/api/tasks/${t.id}/abandon`).catch(() => api<TaskView>("GET", `/api/tasks/${t.id}`));
  }
  return releaseTask(node, c, cur, signal);
}

/**
 * Makes the node match a decided task: settle with the preimage on a pass, cancel otherwise, then wait until the
 * platform has moved its ledger (paid or refunded).
 */
export async function releaseTask(node: WorkerNode, c: TaskConfig, t: TaskView, signal: AbortSignal): Promise<TaskView> {
  const status = await node.invoiceStatus(t.paymentHash);
  if (t.status === "passed" && t.preimage) {
    if (status === "Received") await node.settle(t.paymentHash, t.preimage);
    let polls = 0;
    await until(
      async () => {
        if ((await node.invoiceStatus(t.paymentHash)) === "Paid") return true;
        // The settle crosses the link too. Sesen's node cannot dial this one, so when it restarted after the answers
        // were sent, this node dials it again; the channel then finishes the settle (node kill test, ADR 0036).
        if (++polls % RELINK_WAIT_POLLS === 0) await redial(node, c);
        return null;
      },
      c,
      signal,
      "release_timeout",
    );
  } else if (status === "Received" || status === "Open") {
    await node.cancel(t.paymentHash);
  }
  if (!t.held && t.status !== "passed") return t;
  return until(
    async () => {
      const v = await api<TaskView>("POST", `/api/tasks/${t.id}/confirm`);
      return !v.held ? v : null;
    },
    c,
    signal,
    "release_timeout",
  );
}

/** A reloaded page finishes the task it left behind; returns that task once released, or null. */
export async function resumeTask(node: WorkerNode, c: TaskConfig, signal: AbortSignal): Promise<TaskView | null> {
  const { task } = await api<{ task: TaskView | null }>("GET", "/api/tasks/current");
  if (!task) return null;
  if (task.status === "submitted") return releaseTask(node, c, await api<TaskView>("GET", `/api/tasks/${task.id}`), signal);
  return leaveTask(node, c, task, signal);
}

/**
 * The page is going away mid-task: cancel the invoice on the node and tell the platform, without waiting.
 * keepalive lets the request outlive the page; the next visit's resumeTask finishes anything left.
 */
export function leaveOnHide(node: WorkerNode, t: TaskView): void {
  void node.cancel(t.paymentHash).catch(() => undefined);
  const token = session();
  void fetch(`/api/tasks/${t.id}/abandon`, {
    method: "POST",
    keepalive: true,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  }).catch(() => undefined);
}

/** Settle time the worker sees: from the platform's decision to the payment it confirmed (ms). */
export const payMs = (t: TaskView): number | null => (t.paidAt !== null && t.decidedAt !== null ? t.paidAt - t.decidedAt : null);
