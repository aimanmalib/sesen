import { existsSync } from "node:fs";
import { resolve } from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { publicConfig, REPO_ROOT, type SesenConfig } from "./config.js";
import { dbHealthy, type Db } from "./db.js";
import { registerHeaders } from "./headers.js";

export const DEFAULT_WEB_DIST = resolve(REPO_ROOT, "apps", "web", "dist");

export interface AppOptions {
  config: SesenConfig;
  db: Db;
  /** Built web app to serve. Missing folder = API only (tests). */
  webDist?: string;
  logger?: boolean;
}

export async function buildApp({ config, db, webDist = DEFAULT_WEB_DIST, logger = false }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger, trustProxy: true });
  registerHeaders(app, config);

  app.get("/api/health", async (_req, reply) => {
    const ok = dbHealthy(db);
    return reply.code(ok ? 200 : 503).send({ ok, mod: config.mod, rangkaian: config.rangkaian });
  });
  app.get("/api/config", async () => publicConfig(config));

  const hasWeb = existsSync(resolve(webDist, "index.html"));
  if (hasWeb) {
    await app.register(fastifyStatic, {
      root: webDist,
      wildcard: false,
      setHeaders(reply, path) {
        // Hashed build assets never change; the shell, manifest and service worker must always revalidate.
        const immutable = /[\\/]assets[\\/]/.test(path);
        reply.header("cache-control", immutable ? "public, max-age=31536000, immutable" : "no-cache");
      },
    });
  }

  app.setNotFoundHandler(async (req, reply) => {
    const wantsPage = req.method === "GET" && !req.url.startsWith("/api/") && !/\.[a-z0-9]+$/i.test(req.url.split("?")[0] ?? "");
    if (hasWeb && wantsPage) {
      // Single-page app: client routes render from index.html; unknown routes show the app's own not-found screen.
      return reply.header("cache-control", "no-cache").type("text/html").sendFile("index.html");
    }
    return reply.code(404).send({ error: "not_found" });
  });

  return app;
}
