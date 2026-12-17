import type { FastifyInstance, FastifyReply } from "fastify";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import type { FiberAdapter } from "./fiber.js";
import { ONBOARDING_STATUS, OnboardingError } from "./onboarding.js";
import { PracticeError } from "./practice.js";
import { KINDS } from "./templates.js";
import { TaskError, TaskService, type AnswerInput, type TaskErrorCode } from "./tasks.js";
import { registerWorker, WorkerError, workerAuth } from "./workers.js";

const TASK_STATUS: Record<TaskErrorCode, number> = {
  paused: 503,
  active_task_exists: 409,
  no_task_available: 404,
  not_found: 404,
  wrong_state: 409,
  expired: 410,
  invoice_mismatch: 422,
  insufficient_funds: 409,
  payment_not_accepted: 502,
  worker_unreachable: 503,
  bad_answers: 422,
  practice_required: 403,
};

const idParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "integer", minimum: 1 } },
} as const;

export interface RouteDeps {
  config: SesenConfig;
  db: Db;
  fiber?: FiberAdapter | undefined;
  now?: () => number;
}

/** Worker and task endpoints (PRD 5.3). The preimage is returned only in a passed task's view. */
export function registerRoutes(app: FastifyInstance, { config, db, fiber, now = Date.now }: RouteDeps): void {
  const tasks = fiber ? new TaskService({ db, config, fiber, now }) : null;

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof TaskError) return reply.code(TASK_STATUS[err.code]).send({ error: err.code, message: err.message, ...(err.kind ? { kind: err.kind } : {}) });
    if (err instanceof PracticeError) return reply.code(err.code === "unknown_kind" ? 404 : 422).send({ error: err.code });
    if (err instanceof OnboardingError) return reply.code(ONBOARDING_STATUS[err.code]).send({ error: err.code, message: err.message });
    if (err instanceof WorkerError) return reply.code(err.code === "pubkey_taken" ? 409 : 422).send({ error: err.code, message: err.message });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: "bad_request", message: (err as Error).message });
    app.log.error(err);
    return reply.code(500).send({ error: "internal" });
  });

  const auth = workerAuth(db);
  const service = (reply: FastifyReply): TaskService | null => {
    if (!tasks) void reply.code(503).send({ error: "fiber_unavailable", message: "the platform Fiber node is not connected" });
    return tasks;
  };

  app.post<{ Body: { pseudonym: string; nodePubkey: string; inviteCode?: string; consent?: boolean } }>(
    "/api/workers",
    {
      schema: {
        body: {
          type: "object",
          required: ["pseudonym", "nodePubkey"],
          additionalProperties: false,
          properties: { pseudonym: { type: "string" }, nodePubkey: { type: "string" }, inviteCode: { type: "string" }, consent: { type: "boolean" } },
        },
      },
    },
    async (req, reply) => reply.code(201).send(registerWorker(db, config, req.body, now())),
  );

  app.post("/api/tasks", async (req, reply) => {
    const w = auth(req, reply);
    const s = w && service(reply);
    if (!w || !s) return reply;
    // Paid work starts only after the eligibility quiz (PRD 3.1 step 2).
    if (w.quiz_passed_at === null) return reply.code(403).send({ error: "quiz_required", message: "pass the eligibility quiz first" });
    // Optional body {kind, batch}; older clients send none and get any kind they have practised. `batch` comes from a
    // requester's batch link (/work?batch=<id>): that batch first; an id that is not a whole number is ignored.
    const body = req.body as { kind?: unknown; batch?: unknown } | null | undefined;
    const kind = body?.kind;
    if (kind !== undefined && !(KINDS as readonly unknown[]).includes(kind)) return reply.code(400).send({ error: "bad_request", message: "unknown task kind" });
    const batch = Number(body?.batch);
    return reply.code(201).send(s.request(w.id, kind as string | undefined, Number.isSafeInteger(batch) && batch > 0 ? batch : null));
  });

  app.get("/api/tasks/current", async (req, reply) => {
    const w = auth(req, reply);
    const s = w && service(reply);
    if (!w || !s) return reply;
    return { task: s.current(w.id) };
  });

  app.get<{ Params: { id: number } }>("/api/tasks/:id", { schema: { params: idParams } }, async (req, reply) => {
    const w = auth(req, reply);
    const s = w && service(reply);
    if (!w || !s) return reply;
    return s.get(w.id, req.params.id);
  });

  app.post<{ Params: { id: number }; Body: { invoice: string } }>(
    "/api/tasks/:id/invoice",
    {
      schema: {
        params: idParams,
        body: { type: "object", required: ["invoice"], additionalProperties: false, properties: { invoice: { type: "string", maxLength: 4096 } } },
      },
    },
    async (req, reply) => {
      const w = auth(req, reply);
      const s = w && service(reply);
      if (!w || !s) return reply;
      return s.attachInvoice(w.id, req.params.id, req.body.invoice);
    },
  );

  app.post<{ Params: { id: number }; Body: { answers: AnswerInput[] } }>(
    "/api/tasks/:id/submit",
    {
      schema: {
        params: idParams,
        body: {
          type: "object",
          required: ["answers"],
          additionalProperties: false,
          properties: {
            answers: {
              type: "array",
              maxItems: 50,
              items: {
                type: "object",
                required: ["itemId", "value", "ms"],
                additionalProperties: false,
                properties: { itemId: { type: "integer" }, value: {}, ms: { type: "integer", minimum: 0 } },
              },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const w = auth(req, reply);
      const s = w && service(reply);
      if (!w || !s) return reply;
      return s.submit(w.id, req.params.id, req.body.answers);
    },
  );

  app.post<{ Params: { id: number } }>("/api/tasks/:id/abandon", { schema: { params: idParams } }, async (req, reply) => {
    const w = auth(req, reply);
    const s = w && service(reply);
    if (!w || !s) return reply;
    return s.abandon(w.id, req.params.id);
  });

  /** The browser settled or cancelled its invoice: ask the platform node and move the ledger to match. */
  app.post<{ Params: { id: number } }>("/api/tasks/:id/confirm", { schema: { params: idParams } }, async (req, reply) => {
    const w = auth(req, reply);
    const s = w && service(reply);
    if (!w || !s) return reply;
    s.get(w.id, req.params.id);
    return s.reconcile(req.params.id);
  });
}
