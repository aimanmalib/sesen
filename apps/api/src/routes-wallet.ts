import type { FastifyInstance } from "fastify";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { gradePractice, practiceView } from "./practice.js";
import type { Template } from "./templates.js";
import { workerAuth } from "./workers.js";

export interface WorkerRouteDeps {
  config: SesenConfig;
  db: Db;
  templates: ReadonlyMap<string, Template>;
  now?: () => number;
}

const PAYMENTS_SHOWN = 50;
const kindParams = { type: "object", required: ["kind"], properties: { kind: { type: "string", enum: ["T1", "T2", "T3"] } } } as const;

/**
 * The worker's own records: practice quiz per task kind (PRD 7) and the payment history the wallet shows next to
 * the channel balance its node reports (PRD 3.1 step 4). Payment hashes are public proof; no preimage is listed.
 */
export function registerWorkerRoutes(app: FastifyInstance, { config, db, templates, now = Date.now }: WorkerRouteDeps): void {
  const auth = workerAuth(db);

  app.get<{ Params: { kind: string } }>("/api/practice/:kind", { schema: { params: kindParams } }, async (req, reply) => {
    if (!auth(req, reply)) return reply;
    return practiceView(templates, req.params.kind);
  });

  app.post<{ Params: { kind: string }; Body: { answers: unknown[] } }>(
    "/api/practice/:kind",
    {
      schema: {
        params: kindParams,
        body: { type: "object", required: ["answers"], additionalProperties: false, properties: { answers: { type: "array", maxItems: 20 } } },
      },
    },
    async (req, reply) => {
      const w = auth(req, reply);
      if (!w) return reply;
      return gradePractice(db, config, templates, w.id, req.params.kind, req.body.answers, now());
    },
  );

  app.get("/api/workers/me/payments", async (req, reply) => {
    const w = auth(req, reply);
    if (!w) return reply;
    const payments = db
      .prepare(
        `select t.id as taskId, b.kind as kind, t.amount as amount, t.payment_hash as paymentHash,
                t.locked_at as lockedAt, t.decided_at as decidedAt, t.paid_at as paidAt
         from tasks t join batches b on b.id = t.batch_id
         where t.worker_id = ? and t.status = 'passed' and t.paid_at is not null
         order by t.paid_at desc limit ?`,
      )
      .all(w.id, PAYMENTS_SHOWN);
    const total = db.prepare("select count(*) as n, coalesce(sum(amount), 0) as sum from tasks where worker_id = ? and status = 'passed' and paid_at is not null").get(w.id) as { n: number; sum: number };
    return { payments, count: total.n, totalShannons: total.sum };
  });
}
