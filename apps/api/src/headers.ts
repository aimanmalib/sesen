import type { FastifyInstance } from "fastify";
import type { SesenConfig } from "./config.js";

/**
 * Cross-origin isolation (COOP + COEP) on every response: the in-browser Fiber node needs SharedArrayBuffer.
 * All assets are self-hosted, so require-corp blocks nothing we serve.
 * Search engines stay out (X-Robots-Tag) until the public launch switch is on; link preview bots are not blocked.
 */
export function isolationHeaders(config: Pick<SesenConfig, "pelancaran_awam">): Record<string, string> {
  const h: Record<string, string> = {
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
    "cross-origin-resource-policy": "same-origin",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
  };
  if (!config.pelancaran_awam) h["x-robots-tag"] = "noindex";
  return h;
}

export function registerHeaders(app: FastifyInstance, config: Pick<SesenConfig, "pelancaran_awam">): void {
  const headers = isolationHeaders(config);
  app.addHook("onSend", async (_req, reply, payload) => {
    for (const [k, v] of Object.entries(headers)) reply.header(k, v);
    return payload;
  });
}
