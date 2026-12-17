import { existsSync } from "node:fs";
import { resolve } from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { registerAdminGuard, type AdminCredentials } from "./admin-auth.js";
import { publicConfig, REPO_ROOT, type SesenConfig } from "./config.js";
import { dbHealthy, type Db } from "./db.js";
import { assertAdapterAllowed, type FiberAdapter } from "./fiber.js";
import { registerHeaders } from "./headers.js";
import { liveView } from "./live.js";
import { cachedNodeStatus } from "./node-status.js";
import { Onboarding } from "./onboarding.js";
import { loadQuiz, type Quiz } from "./quiz.js";
import { registerAdminRoutes } from "./routes-admin.js";
import { registerOnboardingRoutes } from "./routes-onboarding.js";
import { registerPilotRoutes } from "./routes-pilot.js";
import { registerRoutes } from "./routes.js";
import { registerRequesterRoutes } from "./routes-requester.js";
import { registerWorkerRoutes } from "./routes-wallet.js";
import { loadTemplates, type Template } from "./templates.js";
import type { CkbSeeder } from "./seeder.js";
import { DirectFunding } from "./direct-funding.js";
import { isPaused } from "./settings.js";

const ROUTES = new WeakMap<FastifyInstance, { method: string; url: string }[]>();

/** Every route the app registered (method + URL pattern), for tests that must cover the whole API surface. */
export function routesOf(app: FastifyInstance): readonly { method: string; url: string }[] {
  return ROUTES.get(app) ?? [];
}

export const DEFAULT_WEB_DIST = resolve(REPO_ROOT, "apps", "web", "dist");

export interface AppOptions {
  config: SesenConfig;
  db: Db;
  /** Built web app to serve. Missing folder = API only (tests). */
  webDist?: string;
  logger?: boolean;
  /** Platform Fiber node. Missing = task endpoints answer 503; a test stand-in is refused in production. */
  fiber?: FiberAdapter | undefined;
  /** Seed wallet (PRD 5.2). Missing = the seed endpoint answers 503; a test stand-in is refused in production. */
  seeder?: CkbSeeder | undefined;
  /** Eligibility quiz; read from config/kuiz-kelayakan.json when not given. */
  quiz?: Quiz;
  /** Task templates (practice quizzes); read from config/tugasan when not given. */
  templates?: ReadonlyMap<string, Template>;
  now?: () => number;
  /** Basic auth for /admin. Missing = /admin answers 503. */
  admin?: AdminCredentials | undefined;
}

export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const { config, db, webDist = DEFAULT_WEB_DIST, logger = false, fiber, seeder, now } = opts;
  assertAdapterAllowed(fiber);
  assertAdapterAllowed(seeder, process.env.NODE_ENV, "ccc");
  const quiz = opts.quiz ?? loadQuiz(undefined, config.kuiz.soalan);
  const templates = opts.templates ?? loadTemplates();
  const app = Fastify({ logger, trustProxy: true });
  const routes: { method: string; url: string }[] = [];
  ROUTES.set(app, routes);
  app.addHook("onRoute", (r) => {
    for (const method of [r.method].flat()) routes.push({ method, url: r.url });
  });
  registerHeaders(app, config);
  registerAdminGuard(app, opts.admin);

  // `ok` is the app and its database; the platform node is reported beside it and never turns the app unhealthy.
  const node = cachedNodeStatus(fiber, config.pantau.nod_status_cache_s, now);
  app.get("/api/health", async (_req, reply) => {
    const ok = dbHealthy(db);
    return reply
      .code(ok ? 200 : 503)
      .header("cache-control", "no-store")
      .send({ ok, mod: config.mod, rangkaian: config.rangkaian, node: await node() });
  });
  // The pause switch can change at run time (admin screen); everything else comes from the config file.
  app.get("/api/config", async () => ({ ...publicConfig(config), jeda: isPaused(db, config) }));
  app.get("/api/live", async (_req, reply) => reply.header("cache-control", "no-store").send(liveView(db, config)));
  registerRoutes(app, { config, db, fiber, ...(now ? { now } : {}) });
  registerWorkerRoutes(app, { config, db, templates, ...(now ? { now } : {}) });
  registerRequesterRoutes(app, { config, db, templates, fiber, ...(now ? { now } : {}) });
  const onboarding = new Onboarding({ db, config, quiz, seeder, fiber, ...(now ? { now } : {}) });
  const direct = new DirectFunding({ db, config, seeder, ...(now ? { now } : {}) });
  registerOnboardingRoutes(app, { db, quiz, onboarding, direct, hasFiber: !!fiber });
  registerPilotRoutes(app, { config, db, ...(now ? { now } : {}) });
  registerAdminRoutes(app, { config, db, fiber, seeder, ...(now ? { now } : {}) });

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
    // Static evidence pages (docs/decisions/0019): without the slash their relative links would resolve outside the folder.
    app.get("/evidence", async (_req, reply) => reply.redirect("/evidence/", 301));
  }

  app.setNotFoundHandler(async (req, reply) => {
    const wantsPage = (req.method === "GET" || req.method === "HEAD") && !req.url.startsWith("/api/") && !/\.[a-z0-9]+$/i.test(req.url.split("?")[0] ?? "");
    if (hasWeb && wantsPage) {
      // Single-page app: client routes render from index.html; unknown routes show the app's own not-found screen.
      return reply.header("cache-control", "no-cache").type("text/html").sendFile("index.html");
    }
    return reply.code(404).send({ error: "not_found" });
  });

  return app;
}
