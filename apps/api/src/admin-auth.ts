import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";

/**
 * Basic auth for everything under /admin (PRD 3.2 Admin): the page and its API under /admin/api, so the browser
 * sends the credentials it was asked for once. Credentials come from the deployment's environment, never the repo.
 * Not configured = /admin answers 503 and nothing under it runs.
 */
export interface AdminCredentials {
  user: string;
  password: string;
}

const REALM = 'Basic realm="Sesen admin", charset="UTF-8"';
const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

export function adminCredentialsFromEnv(env: NodeJS.ProcessEnv = process.env): AdminCredentials | undefined {
  const user = env.SESEN_ADMIN_USER ?? "";
  const password = env.SESEN_ADMIN_PASSWORD ?? "";
  return user && password.length >= 12 ? { user, password } : undefined;
}

/** True when the Authorization header carries exactly these credentials (compared in constant time). */
export function basicAuthOk(header: string | undefined, creds: AdminCredentials): boolean {
  const m = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header ?? "");
  if (!m) return false;
  const decoded = Buffer.from(m[1] as string, "base64").toString("utf8");
  const sep = decoded.indexOf(":");
  if (sep < 0) return false;
  const userOk = timingSafeEqual(digest(decoded.slice(0, sep)), digest(creds.user));
  const passOk = timingSafeEqual(digest(decoded.slice(sep + 1)), digest(creds.password));
  return userOk && passOk;
}

export const isAdminPath = (url: string): boolean => /^\/admin(\/|\?|$)/.test(url);

export function registerAdminGuard(app: FastifyInstance, creds: AdminCredentials | undefined): void {
  app.addHook("onRequest", async (req, reply) => {
    if (!isAdminPath(req.url)) return;
    reply.header("cache-control", "no-store");
    if (!creds) return reply.code(503).send({ error: "admin_disabled" });
    if (!basicAuthOk(req.headers.authorization, creds)) {
      return reply.code(401).header("www-authenticate", REALM).send({ error: "unauthorized" });
    }
  });
}
