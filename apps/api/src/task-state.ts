/**
 * Task state machine (PRD 3.2, 5.3).
 *
 *   requested ──invoice paid by platform node──▶ locked ──answers in──▶ submitted ──check──▶ passed | failed
 *   requested | locked ──worker leaves or cancels──▶ abandoned
 *   requested | locked ──deadline passes──▶ expired
 *
 * Before the platform node is asked to pay, the task is claimed (its invoice column set while still `requested`) and
 * pay + fee move into the task's lock in the same DB transaction; a refused payment undoes both. A task therefore
 * takes at most one paid invoice and a requester's balance is never spent twice, however requests interleave.
 *
 * `passed`, `failed`, `abandoned` and `expired` are final. Money follows the chain, not the state: the ledger moves
 * locked funds only when the platform node reports the payment as Success (paid) or Failed (refunded).
 */
export const TASK_STATES = ["requested", "locked", "submitted", "passed", "failed", "abandoned", "expired"] as const;
export type TaskState = (typeof TASK_STATES)[number];

const NEXT: Record<TaskState, readonly TaskState[]> = {
  requested: ["locked", "abandoned", "expired"],
  locked: ["submitted", "abandoned", "expired"],
  submitted: ["passed", "failed"],
  passed: [],
  failed: [],
  abandoned: [],
  expired: [],
};

/** States that hold the worker's single active slot (one lock per worker). */
export const ACTIVE_STATES: readonly TaskState[] = ["requested", "locked", "submitted"];

export class TransitionError extends Error {
  override name = "TransitionError";
}

export function canTransition(from: TaskState, to: TaskState): boolean {
  return NEXT[from].includes(to);
}

export function assertTransition(from: TaskState, to: TaskState): void {
  if (!canTransition(from, to)) throw new TransitionError(`task cannot go from ${from} to ${to}`);
}

export function isFinal(s: TaskState): boolean {
  return NEXT[s].length === 0;
}
