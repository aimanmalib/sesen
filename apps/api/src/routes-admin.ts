import type { FastifyInstance } from "fastify";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import type { FiberAdapter, NodeSummary } from "./fiber.js";
import { createInvite, INVITE_USES_MAX, listInvites } from "./invites.js";
import { computeMetrics } from "./metrics.js";
import type { CkbSeeder } from "./seeder.js";
import { isPaused, pauseSwitch, setPauseSwitch } from "./settings.js";

/**
 * Admin screen API (PRD 3.2 Admin), under /admin/api so the basic auth guard in admin-auth.ts covers it: node status,
 * seed wallet balance, channels, seeds in the last day, the pause switch, the config in force, the workers and the
 * invite codes. Read-only apart from the pause switch and new invite codes.
 */
export interface AdminRouteDeps {
  config: SesenConfig;
  db: Db;
  fiber?: FiberAdapter | undefined;
  seeder?: CkbSeeder | undefined;
  now?: () => number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WORKERS_SHOWN = 200;
const LABEL_MAX = 60;

async function nodeStatus(fiber: FiberAdapter | undefined): Promise<{ reachable: boolean; info: NodeSummary | null }> {
  if (!fiber?.nodeInfo) return { reachable: false, info: null };
  try {
    return { reachable: true, info: await fiber.nodeInfo() };
  } catch {
    return { reachable: false, info: null };
  }
}

async function seedBalance(seeder: CkbSeeder | undefined): Promise<string | null> {
  if (!seeder?.balance) return null;
  try {
    return (await seeder.balance()).toString();
  } catch {
    return null;
  }
}

export function registerAdminRoutes(app: FastifyInstance, { config, db, fiber, seeder, now = Date.now }: AdminRouteDeps): void {
  const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

  app.get("/admin/api/status", async () => {
    const at = now();
    const [node, balance] = await Promise.all([nodeStatus(fiber), seedBalance(seeder)]);
    const workers = db
      .prepare(
        `select w.id, w.pseudonym, w.created_at as createdAt, w.guest, coalesce(i.label, '') as invite,
           coalesce(i.pilot, 0) as pilot, w.consent_at as consentAt,
           exists(select 1 from survey_responses s where s.worker_id = w.id) as survey,
           (select count(*) from tasks t where t.worker_id = w.id and t.paid_at is not null) as paid,
           (select count(*) from tasks t where t.worker_id = w.id and t.status in ('failed', 'abandoned', 'expired') and t.locked_at is not null) as notPaid,
           (select group_concat(kind, ' ') from (select kind from worker_skills s where s.worker_id = w.id order by kind)) as skills
         from workers w left join invite_codes i on i.code = w.invite_code
         order by w.created_at desc limit ?`,
      )
      .all(WORKERS_SHOWN);
    const metrics = computeMetrics(db, config, at);
    return {
      node,
      seedWallet: { balance },
      channels: {
        ready: count("select count(*) as n from channels where status = 'ready'"),
        total: count("select count(*) as n from channels"),
      },
      seeds: { lastDay: count("select count(*) as n from seeds where status <> 'failed' and created_at > ?", at - DAY_MS), limit: config.benih_had_sehari },
      pause: { config: config.jeda, switch: pauseSwitch(db), paused: isPaused(db, config) },
      config,
      workers,
      invites: listInvites(db).map((r) => ({ code: r.code, label: r.label, usesLeft: r.uses_left, pilot: r.pilot === 1, createdAt: r.created_at })),
      pilot: { ...metrics.pilot, cohort: metrics.cohorts.pilot },
    };
  });

  app.post<{ Body: { paused: boolean } }>(
    "/admin/api/pause",
    { schema: { body: { type: "object", required: ["paused"], additionalProperties: false, properties: { paused: { type: "boolean" } } } } },
    async (req) => {
      setPauseSwitch(db, req.body.paused, now());
      return { switch: pauseSwitch(db), paused: isPaused(db, config) };
    },
  );

  app.post<{ Body: { uses: number; label?: string; pilot?: boolean } }>(
    "/admin/api/invites",
    {
      schema: {
        body: {
          type: "object",
          required: ["uses"],
          additionalProperties: false,
          properties: { uses: { type: "integer", minimum: 1, maximum: INVITE_USES_MAX }, label: { type: "string", maxLength: LABEL_MAX }, pilot: { type: "boolean" } },
        },
      },
    },
    async (req, reply) => reply.code(201).send({ code: createInvite(db, req.body.uses, (req.body.label ?? "").trim(), now(), req.body.pilot === true) }),
  );
}
