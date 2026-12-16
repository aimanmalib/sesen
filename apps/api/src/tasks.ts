import { createHash, randomBytes, randomInt } from "node:crypto";
import { checkTask } from "./check.js";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { logEvent } from "./events.js";
import type { FiberAdapter, PaymentStatus } from "./fiber.js";
import { account, balance, post, transfer } from "./ledger.js";
import { skillsOf } from "./practice.js";
import { pickTask } from "./task-pick.js";
import { isPaused } from "./settings.js";
import { assertTransition, type TaskState } from "./task-state.js";

/** Fiber invoice currency code per network. */
const CURRENCY = { testnet: "Fibt" } as const;

export type TaskErrorCode =
  | "paused"
  | "active_task_exists"
  | "no_task_available"
  | "not_found"
  | "wrong_state"
  | "expired"
  | "invoice_mismatch"
  | "insufficient_funds"
  | "payment_not_accepted"
  | "worker_unreachable"
  | "bad_answers"
  | "practice_required";

/** fnn's words when it has no channel it can pay the worker over (fiber 0.x send_payment). */
const NO_ROUTE = /Failed to build route|outbound liquidity/i;

export class TaskError extends Error {
  override name = "TaskError";
  constructor(
    readonly code: TaskErrorCode,
    message: string,
    /** For practice_required: the task kind whose practice quiz comes first. */
    readonly kind?: string,
  ) {
    super(message);
  }
}

interface TaskRow {
  id: number;
  batch_id: number;
  worker_id: number;
  status: TaskState;
  payment_hash: string;
  preimage: string;
  amount: number;
  fee: number;
  requested_at: number;
  expires_at: number;
  locked_at: number | null;
  decided_at: number | null;
  paid_at: number | null;
  refunded_at: number | null;
  reason: string | null;
}

/** What a worker may see of a task. The preimage appears only once the task has passed. */
export interface TaskView {
  id: number;
  /** Template id of the task's batch (config/tugasan). */
  template: string;
  /** Task kind (PRD 7), which tells the browser how to show the items. */
  kind: string;
  status: TaskState;
  /** True while pay + fee sit locked for this task (the hold invoice is not yet settled or cancelled). */
  held: boolean;
  paymentHash: string;
  amount: number;
  expiresAt: number;
  lockedAt: number | null;
  decidedAt: number | null;
  paidAt: number | null;
  refundedAt: number | null;
  reason: string | null;
  items: { id: number; content: unknown }[];
  preimage?: string;
}

export interface AnswerInput {
  itemId: number;
  value: unknown;
  ms: number;
}

export interface TaskServiceDeps {
  db: Db;
  config: SesenConfig;
  fiber: FiberAdapter;
  now?: () => number;
  /** 32 random bytes per call; injectable for tests. */
  random32?: () => Buffer;
  randomInt?: (n: number) => number;
}

export class TaskService {
  private readonly db: Db;
  private readonly config: SesenConfig;
  private readonly fiber: FiberAdapter;
  private readonly now: () => number;
  private readonly random32: () => Buffer;
  private readonly randomInt: (n: number) => number;

  constructor(deps: TaskServiceDeps) {
    this.db = deps.db;
    this.config = deps.config;
    this.fiber = deps.fiber;
    this.now = deps.now ?? Date.now;
    this.random32 = deps.random32 ?? (() => randomBytes(32));
    this.randomInt = deps.randomInt ?? ((n) => randomInt(n));
  }

  /**
   * Step 1 (PRD 5.3): pick a task, make a fresh preimage and hand the browser its hash. `kind` asks for one task
   * kind; tasks come only from kinds whose practice quiz the worker passed, else practice_required names the kind.
   */
  request(workerId: number, kind?: string): TaskView {
    if (isPaused(this.db, this.config)) throw new TaskError("paused", "new tasks are paused");
    this.expireDue();
    const at = this.now();
    return this.db.transaction(() => {
      const active = this.db
        .prepare("select id from tasks where worker_id = ? and status in ('requested', 'locked', 'submitted')")
        .get(workerId);
      if (active) throw new TaskError("active_task_exists", "finish or leave your current task first");
      const pickFrom = (kinds: readonly string[] | null) =>
        pickTask(this.db, workerId, this.config.pertimbangan_setiap_tugasan, this.config.yuran_platform_peratus, this.randomInt, kinds);
      const skills = skillsOf(this.db, workerId);
      const wanted = kind ? [kind] : null;
      const pick = pickFrom(wanted ? wanted.filter((k) => skills.includes(k)) : skills);
      if (!pick) {
        const untried = pickFrom(wanted);
        if (untried) throw new TaskError("practice_required", `pass the ${untried.kind} practice quiz first`, untried.kind);
        throw new TaskError("no_task_available", "no task is available right now");
      }
      const preimage = this.random32();
      if (preimage.length !== 32) throw new Error("preimage must be 32 bytes");
      const hash = "0x" + createHash("sha256").update(preimage).digest("hex");
      const id = Number(
        this.db
          .prepare(
            `insert into tasks (batch_id, worker_id, status, payment_hash, preimage, amount, fee, requested_at, expires_at)
             values (?, ?, 'requested', ?, ?, ?, ?, ?, ?)`,
          )
          .run(pick.batchId, workerId, hash, "0x" + preimage.toString("hex"), pick.pay, pick.fee, at, at + this.config.had_masa_tugasan_s * 1000)
          .lastInsertRowid,
      );
      const ins = this.db.prepare("insert into task_items (task_id, item_id, position) values (?, ?, ?)");
      pick.itemIds.forEach((itemId, i) => ins.run(id, itemId, i));
      logEvent(this.db, "task.requested", `task:${id}`, at, { worker: workerId, batch: pick.batchId, hash });
      return this.view(this.row(id, workerId));
    })();
  }

  /** Step 2: check the worker's invoice against the task, then pay (lock) it from the platform node. */
  async attachInvoice(workerId: number, taskId: number, invoice: string): Promise<TaskView> {
    this.expireDue();
    const t = this.row(taskId, workerId);
    if (t.status !== "requested") throw new TaskError(t.status === "expired" ? "expired" : "wrong_state", `task is ${t.status}`);
    const parsed = await this.fiber.parseInvoice(invoice).catch(() => null);
    const worker = this.db.prepare("select node_pubkey from workers where id = ?").get(workerId) as { node_pubkey: string };
    if (
      !parsed ||
      parsed.amount !== t.amount ||
      parsed.paymentHash.toLowerCase() !== t.payment_hash ||
      parsed.payeePubkey.toLowerCase().replace(/^0x/, "") !== worker.node_pubkey ||
      parsed.currency !== CURRENCY[this.config.rangkaian]
    ) {
      throw new TaskError("invoice_mismatch", "invoice does not match this task (amount, hash, payee or currency)");
    }
    const requesterId = this.requesterOf(t.batch_id);
    this.reserve(t, requesterId, invoice);
    let sent: { status: PaymentStatus };
    try {
      sent = await this.fiber.sendPayment(invoice);
    } catch (err) {
      // The node may or may not have taken the payment; release only when it says it has none (or it failed).
      const known = await this.fiber.getPayment(t.payment_hash).catch(() => undefined);
      if (known === null || known?.status === "Failed") {
        this.release(t, requesterId, "send_error");
        // No route to the worker: fnn sees no usable channel, which is what a dropped link looks like (ADR 0028).
        // The task stays requested, so the browser can connect again and send the same invoice.
        if (NO_ROUTE.test(String((err as Error)?.message))) throw new TaskError("worker_unreachable", "no route to the worker's node");
      }
      throw err;
    }
    // fnn reports "Created" while it starts routing (measured on testnet, spike/p0/results), then Inflight/Success.
    if (sent.status === "Failed") {
      this.release(t, requesterId, sent.status);
      throw new TaskError("payment_not_accepted", `platform node reported ${sent.status}`);
    }
    const at = this.now();
    this.db.transaction(() => {
      // Funds were reserved before the payment; the task may have expired or been left meanwhile, and reconcile
      // returns the reservation once the node reports the payment Failed.
      const cur = this.row(taskId, workerId);
      if (cur.status === "requested") {
        assertTransition("requested", "locked");
        this.db.prepare("update tasks set status = 'locked', locked_at = ? where id = ?").run(at, taskId);
      }
      logEvent(this.db, "task.locked", `task:${taskId}`, at, { status: sent.status });
    })();
    return this.view(this.row(taskId, workerId));
  }

  /** Step 3: record the answers, run the K-8 check and decide. The preimage leaves the server only on a pass. */
  submit(workerId: number, taskId: number, answers: readonly AnswerInput[]): TaskView {
    this.expireDue();
    const at = this.now();
    return this.db.transaction(() => {
      const t = this.row(taskId, workerId);
      if (t.status !== "locked") throw new TaskError(t.status === "expired" ? "expired" : "wrong_state", `task is ${t.status}`);
      const items = this.db
        .prepare("select i.id as itemId, i.gold_answer as goldAnswer from task_items ti join items i on i.id = ti.item_id where ti.task_id = ? order by ti.position")
        .all(taskId) as { itemId: number; goldAnswer: string | null }[];
      const known = new Set(items.map((i) => i.itemId));
      const seen = new Set<number>();
      for (const a of answers) {
        if (!known.has(a.itemId) || seen.has(a.itemId)) throw new TaskError("bad_answers", "answers must name this task's items once each");
        if (!Number.isSafeInteger(a.ms) || a.ms < 0) throw new TaskError("bad_answers", "ms must be a whole number of milliseconds");
        seen.add(a.itemId);
      }
      const ins = this.db.prepare("insert into answers (task_id, item_id, value, ms) values (?, ?, ?, ?)");
      const stored = answers.map((a) => ({ itemId: a.itemId, value: JSON.stringify(a.value ?? null) }));
      answers.forEach((a, i) => ins.run(taskId, a.itemId, stored[i]?.value, a.ms));
      this.move(t, "submitted", at);
      const result = checkTask({ items, answers: stored, lockedAt: t.locked_at as number, submittedAt: at, minSeconds: this.config.masa_minimum_tugasan_s });
      if (result.pass) {
        this.move(t, "passed", at);
      } else {
        this.move(t, "failed", at, result.reason);
      }
      return this.view(this.row(taskId, workerId));
    })();
  }

  /** The worker left (page hidden, or chose to) or its time ran out: the browser cancels its invoice; nothing is paid. */
  abandon(workerId: number, taskId: number): TaskView {
    const at = this.now();
    return this.db.transaction(() => {
      const t = this.row(taskId, workerId);
      if (t.status !== "requested" && t.status !== "locked") throw new TaskError("wrong_state", `task is ${t.status}`);
      this.move(t, t.expires_at <= at ? "expired" : "abandoned", at, t.expires_at <= at ? "timeout" : "left");
      return this.view(this.row(taskId, workerId));
    })();
  }

  /** Marks requested or locked tasks past their deadline as expired. Returns how many changed. */
  expireDue(): number {
    const at = this.now();
    return this.db.transaction(() => {
      const due = this.db
        .prepare("select * from tasks where status in ('requested', 'locked') and expires_at <= ?")
        .all(at) as TaskRow[];
      for (const t of due) this.move(t, "expired", at, "timeout");
      return due.length;
    })();
  }

  /**
   * Makes the ledger follow the platform node: Success = pay the worker and the fee, Failed = return pay + fee to the
   * requester. A task still locked whose payment failed was cancelled by the worker, so it becomes abandoned.
   */
  async reconcile(taskId: number): Promise<TaskView> {
    const t = this.db.prepare("select * from tasks where id = ?").get(taskId) as TaskRow | undefined;
    if (!t) throw new TaskError("not_found", "no such task");
    const held = balance(this.db, account.lock(taskId));
    if (held === 0) return this.view(t);
    const payment = await this.fiber.getPayment(t.payment_hash);
    const at = this.now();
    this.db.transaction(() => {
      const cur = this.row(taskId, t.worker_id);
      if (balance(this.db, account.lock(taskId)) === 0) return;
      if (payment?.status === "Success") {
        if (cur.status !== "passed") logEvent(this.db, "invariant.settled_without_pass", `task:${taskId}`, at, { status: cur.status });
        post(this.db, "task.paid", `task:${taskId}`, [
          { account: account.lock(taskId), amount: -(cur.amount + cur.fee) },
          { account: account.worker(cur.worker_id), amount: cur.amount },
          { account: account.fee, amount: cur.fee },
        ], at);
        this.db.prepare("update tasks set paid_at = ? where id = ?").run(at, taskId);
        logEvent(this.db, "task.paid", `task:${taskId}`, at, { ms: cur.locked_at === null ? null : at - cur.locked_at });
      } else if (payment?.status === "Failed") {
        if (cur.status === "locked") this.move(cur, "abandoned", at, "cancelled");
        transfer(this.db, "task.refund", `task:${taskId}`, account.lock(taskId), account.requester(this.requesterOf(cur.batch_id)), cur.amount + cur.fee, at);
        this.db.prepare("update tasks set refunded_at = ? where id = ?").run(at, taskId);
        logEvent(this.db, "task.refunded", `task:${taskId}`, at);
      }
    })();
    return this.view(this.row(taskId, t.worker_id));
  }

  get(workerId: number, taskId: number): TaskView {
    return this.view(this.row(taskId, workerId));
  }

  /**
   * The worker's unfinished task, if any: one still open, or one decided whose locked funds the browser has not
   * yet released (settle on a pass, cancel otherwise). A page that reloads uses it to finish what it started.
   */
  current(workerId: number): TaskView | null {
    this.expireDue();
    const rows = this.db
      .prepare("select * from tasks where worker_id = ? order by id desc limit 5")
      .all(workerId) as TaskRow[];
    const t = rows.find((r) => ["requested", "locked", "submitted"].includes(r.status) || balance(this.db, account.lock(r.id)) !== 0);
    return t ? this.view(t) : null;
  }

  /**
   * Claims the task for one payment and moves pay + fee from the requester into the task's lock, atomically and
   * before any call to the node. A second invoice for the same task, or a task the requester can no longer cover,
   * is refused here, so concurrent requests can never lock the same task twice or spend the same balance twice.
   */
  private reserve(t: TaskRow, requesterId: number, invoice: string): void {
    const at = this.now();
    this.db.transaction(() => {
      const claimed = this.db
        .prepare("update tasks set invoice = ? where id = ? and status = 'requested' and invoice is null")
        .run(invoice, t.id).changes;
      if (claimed !== 1) throw new TaskError("wrong_state", "this task already has an invoice being paid");
      if (balance(this.db, account.lock(t.id)) !== 0) throw new TaskError("wrong_state", "this task already holds locked funds");
      if (balance(this.db, account.requester(requesterId)) < t.amount + t.fee) {
        throw new TaskError("insufficient_funds", "the requester's balance cannot cover this task");
      }
      transfer(this.db, "task.lock", `task:${t.id}`, account.requester(requesterId), account.lock(t.id), t.amount + t.fee, at);
    })();
  }

  /** Undoes reserve() when the node refused the payment: funds go back and the task may take a new invoice. */
  private release(t: TaskRow, requesterId: number, why: string): void {
    const at = this.now();
    this.db.transaction(() => {
      const held = balance(this.db, account.lock(t.id));
      if (held !== 0) transfer(this.db, "task.unreserve", `task:${t.id}`, account.lock(t.id), account.requester(requesterId), held, at);
      this.db.prepare("update tasks set invoice = null where id = ? and status = 'requested'").run(t.id);
      logEvent(this.db, "task.unreserved", `task:${t.id}`, at, { why });
    })();
  }

  private move(t: TaskRow, to: TaskState, at: number, reason: string | null = null): void {
    const from = (this.db.prepare("select status from tasks where id = ?").get(t.id) as { status: TaskState }).status;
    assertTransition(from, to);
    const decided = to === "submitted" ? null : at;
    this.db
      .prepare("update tasks set status = ?, decided_at = coalesce(?, decided_at), reason = coalesce(?, reason) where id = ?")
      .run(to, decided, reason, t.id);
    logEvent(this.db, `task.${to}`, `task:${t.id}`, at, reason ? { reason } : {});
  }

  private requesterOf(batchId: number): number {
    return (this.db.prepare("select requester_id from batches where id = ?").get(batchId) as { requester_id: number }).requester_id;
  }

  private row(taskId: number, workerId: number): TaskRow {
    const t = this.db.prepare("select * from tasks where id = ? and worker_id = ?").get(taskId, workerId) as TaskRow | undefined;
    if (!t) throw new TaskError("not_found", "no such task for this worker");
    return t;
  }

  private view(t: TaskRow): TaskView {
    const items = (
      this.db
        .prepare("select i.id, i.content from task_items ti join items i on i.id = ti.item_id where ti.task_id = ? order by ti.position")
        .all(t.id) as { id: number; content: string }[]
    ).map((i) => ({ id: i.id, content: JSON.parse(i.content) as unknown }));
    const batch = this.db.prepare("select template, kind from batches where id = ?").get(t.batch_id) as { template: string; kind: string };
    const v: TaskView = {
      id: t.id,
      template: batch.template,
      kind: batch.kind,
      status: t.status,
      held: balance(this.db, account.lock(t.id)) !== 0,
      paymentHash: t.payment_hash,
      amount: t.amount,
      expiresAt: t.expires_at,
      lockedAt: t.locked_at,
      decidedAt: t.decided_at,
      paidAt: t.paid_at,
      refundedAt: t.refunded_at,
      reason: t.reason,
      items,
    };
    if (t.status === "passed") v.preimage = t.preimage;
    return v;
  }
}
