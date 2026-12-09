import type { FastifyInstance } from "fastify";
import type { SesenConfig } from "./config.js";
import type { Db } from "./db.js";
import { pilotStatus, submitSurvey, SurveyError, type SurveyAnswers } from "./pilot.js";
import { workerAuth } from "./workers.js";

const SURVEY_STATUS: Record<SurveyError["code"], number> = { not_pilot: 403, survey_not_due: 409, survey_done: 409, survey_invalid: 422 };

/** Pilot endpoints (PRD 8.1): the worker's pilot status and the five-question survey, answered once. */
export function registerPilotRoutes(app: FastifyInstance, { config, db, now = Date.now }: { config: SesenConfig; db: Db; now?: () => number }): void {
  const auth = workerAuth(db);

  app.get("/api/workers/me/pilot", async (req, reply) => {
    const w = auth(req, reply);
    if (!w) return reply;
    return pilotStatus(db, config, w.id);
  });

  app.post<{ Body: SurveyAnswers }>(
    "/api/workers/me/survey",
    {
      schema: {
        body: {
          type: "object",
          required: ["scale", "open"],
          additionalProperties: false,
          properties: {
            scale: { type: "object", maxProperties: 20, additionalProperties: { type: "integer" } },
            open: { type: "object", maxProperties: 20, additionalProperties: { type: "string", maxLength: 2000 } },
          },
        },
      },
    },
    async (req, reply) => {
      const w = auth(req, reply);
      if (!w) return reply;
      try {
        return reply.code(201).send(submitSurvey(db, config, w.id, req.body, now()));
      } catch (e) {
        if (e instanceof SurveyError) return reply.code(SURVEY_STATUS[e.code]).send({ error: e.code, message: e.message });
        throw e;
      }
    },
  );
}
