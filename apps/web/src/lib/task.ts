import type { WorkerNode } from "../node/types";
import { api, ApiError, session } from "./api";
import { until } from "./onboard";

/**
 * One paid task in the browser (PRD 5.3). The platform hands over a payment hash; this device's node makes a hold
 * invoice for it and the platform pays (locks) it. After the answers, a pass brings the preimage and the node
 * settles; anything else cancels the invoice and nothing moves. Every state shown comes from the node or the API.
 */
export interface TaskItem {
  id: number;
  content: { tokens: string[] };
}

export interface TaskView {
  id: number;
  template: string;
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
  value: number[];
  ms: number;
}

export interface TaskConfig {
  pollMs: number;
  patienceMs: number;
  /** Hold invoice expiry, the task's time limit. */
  expirySeconds: number;
}

/** Errors the task card can explain; anything else shows the generic message. */
export const TASK_ERRORS = [
  "quiz_required",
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
  "unknown",
] as const;
export const taskErrorKey = (code: string): string => ((TASK_ERRORS as readonly string[]).includes(code) ? code : "unknown");
export const codeOf = (e: unknown): string => (e instanceof ApiError ? e.code : e instanceof Error ? e.message : "unknown");

const DONE_INVOICE = new Set(["Cancelled", "Expired"]);

/** Requests a task, makes its hold invoice and waits until this node sees the platform's payment arrive (locked). */
export async function beginTask(node: WorkerNode, c: TaskConfig, signal: AbortSignal): Promise<TaskView> {
  const t = await api<TaskView>("POST", "/api/tasks");
  try {
    const invoice = await node.holdInvoice(t.paymentHash, BigInt(t.amount), c.expirySeconds, `Sesen task ${t.id}`);
    const locked = await api<TaskView>("POST", `/api/tasks/${t.id}/invoice`, { invoice });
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

/** Sends the answers; the platform checks them and the result is released on this node. */
export async function submitTask(node: WorkerNode, c: TaskConfig, t: TaskView, answers: Answer[], signal: AbortSignal): Promise<TaskView> {
  let decided: TaskView;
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
    await until(async () => ((await node.invoiceStatus(t.paymentHash)) === "Paid" ? true : null), c, signal, "release_timeout");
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
