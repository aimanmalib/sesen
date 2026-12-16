import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "./db.js";
import type { DirectFunding } from "./direct-funding.js";
import { Onboarding } from "./onboarding.js";
import { skillsOf } from "./practice.js";
import { publicQuiz, type Quiz } from "./quiz.js";
import { workerAuth } from "./workers.js";

const hex = (n: number) => ({ type: "string", pattern: `^0x[0-9a-fA-F]{${n}}$` }) as const;

export interface OnboardingRouteDeps {
  db: Db;
  quiz: Quiz;
  onboarding: Onboarding;
  direct: DirectFunding;
  /** Whether the platform node is connected (channel checks need it). */
  hasFiber: boolean;
}

/** Onboarding endpoints (PRD 5.2): quiz, seed, channel check, and the worker's own status for resuming after reload. */
export function registerOnboardingRoutes(app: FastifyInstance, { db, quiz, onboarding, direct, hasFiber }: OnboardingRouteDeps): void {
  const auth = workerAuth(db);
  const unavailable = (reply: FastifyReply, what: string) =>
    reply.code(503).send({ error: `${what}_unavailable`, message: `the platform ${what} is not connected` });

  app.get("/api/quiz", async () => publicQuiz(quiz));

  // The first screen asks this before the name and the quiz, so a full day or a busy shared network is said at once.
  app.get<{ Querystring: { invite?: string } }>(
    "/api/setup/room",
    { schema: { querystring: { type: "object", additionalProperties: false, properties: { invite: { type: "string", maxLength: 32 } } } } },
    async (req) => onboarding.room(req.ip, req.query.invite ?? ""),
  );

  app.get("/api/workers/me", async (req, reply) => {
    const w = auth(req, reply);
    if (!w) return reply;
    const channel = db
      .prepare("select channel_id as channelId, funding_tx_hash as fundingTxHash from channels where worker_id = ? and status = 'ready' order by id desc limit 1")
      .get(w.id) as { channelId: string; fundingTxHash: string | null } | undefined;
    return {
      pseudonym: w.pseudonym,
      nodePubkey: w.node_pubkey,
      quizPassed: w.quiz_passed_at !== null,
      /** Task kinds whose practice quiz this worker passed. */
      skills: skillsOf(db, w.id),
      seed: await onboarding.seedStatus(w),
      channel: channel ?? null,
    };
  });

  app.post<{ Body: { fundingLock: { codeHash: string; hashType: string; args: string } } }>(
    "/api/workers/me/seed",
    {
      schema: {
        body: {
          type: "object",
          required: ["fundingLock"],
          additionalProperties: false,
          properties: {
            fundingLock: {
              type: "object",
              required: ["codeHash", "hashType", "args"],
              additionalProperties: false,
              properties: { codeHash: hex(64), hashType: { type: "string", maxLength: 8 }, args: hex(40) },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const w = auth(req, reply);
      if (!w) return reply;
      if (!onboarding.canSeed) return unavailable(reply, "seed_wallet");
      return reply.code(201).send(await onboarding.seed(w, req.body.fundingLock, req.ip));
    },
  );

  // Direct channel funding (PRD 3.4 S2, ADR 0015): ask for the turn, have the seed wallet sign, or give it back.
  app.post("/api/workers/me/funding", async (req, reply) => {
    const w = auth(req, reply);
    if (!w) return reply;
    return direct.offer(w, req.ip);
  });

  app.post<{ Body: { channelId: string; tx: object } }>(
    "/api/workers/me/funding/sign",
    {
      schema: {
        body: {
          type: "object",
          required: ["channelId", "tx"],
          additionalProperties: false,
          properties: { channelId: hex(64), tx: { type: "object" } },
        },
      },
    },
    async (req, reply) => {
      const w = auth(req, reply);
      if (!w) return reply;
      return direct.sign(w, req.ip, req.body.channelId, req.body.tx);
    },
  );

  app.post("/api/workers/me/funding/abandon", async (req, reply) => {
    const w = auth(req, reply);
    if (!w) return reply;
    return direct.abandon(w);
  });

  app.get("/api/workers/me/seed", async (req, reply) => {
    const w = auth(req, reply);
    if (!w) return reply;
    const seed = await onboarding.seedStatus(w);
    return seed ? seed : reply.code(404).send({ error: "no_seed" });
  });

  app.post("/api/workers/me/channel", async (req, reply) => {
    const w = auth(req, reply);
    if (!w) return reply;
    if (!hasFiber) return unavailable(reply, "fiber");
    const channel = await onboarding.channel(w);
    return channel ? channel : reply.code(404).send({ error: "no_channel" });
  });

  app.post<{ Body: { answers: Record<string, number> } }>(
    "/api/workers/me/quiz",
    {
      schema: {
        body: {
          type: "object",
          required: ["answers"],
          additionalProperties: false,
          properties: { answers: { type: "object", maxProperties: 20, additionalProperties: { type: "integer", minimum: 0, maximum: 20 } } },
        },
      },
    },
    async (req, reply) => {
      const w = auth(req, reply);
      if (!w) return reply;
      return onboarding.quiz(w, req.body.answers);
    },
  );
}
