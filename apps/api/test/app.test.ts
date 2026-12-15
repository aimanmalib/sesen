import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadConfig, type SesenConfig } from "../src/config.js";
import { openDb } from "../src/db.js";

const base = loadConfig();
let web: string;

beforeAll(() => {
  web = mkdtempSync(join(tmpdir(), "sesen-web-"));
  mkdirSync(join(web, "assets"));
  writeFileSync(join(web, "index.html"), "<!doctype html><title>t</title>");
  writeFileSync(join(web, "assets", "app-abc123.js"), "console.log(1)");
  mkdirSync(join(web, "evidence"));
  writeFileSync(join(web, "evidence", "index.html"), "<!doctype html><title>Judging criteria</title>");
  writeFileSync(join(web, "evidence", "market.html"), "<!doctype html><title>Market</title>");
});
afterAll(() => rmSync(web, { recursive: true, force: true }));

const make = (over: Partial<SesenConfig> = {}) => buildApp({ config: { ...base, ...over }, db: openDb(":memory:"), webDist: web });

describe("http surface", () => {
  it("sends cross-origin isolation headers on pages, assets and API (K-12)", async () => {
    const app = await make();
    for (const url of ["/", "/work", "/assets/app-abc123.js", "/api/health", "/api/nope"]) {
      const res = await app.inject({ url });
      expect(res.headers["cross-origin-opener-policy"], url).toBe("same-origin");
      expect(res.headers["cross-origin-embedder-policy"], url).toBe("require-corp");
    }
    await app.close();
  });

  it("asks search engines to stay away until public launch, and stops asking after", async () => {
    const hidden = await make({ pelancaran_awam: false });
    expect((await hidden.inject({ url: "/" })).headers["x-robots-tag"]).toBe("noindex");
    await hidden.close();
    const open = await make({ pelancaran_awam: true });
    expect((await open.inject({ url: "/" })).headers["x-robots-tag"]).toBeUndefined();
    await open.close();
  });

  it("serves the app shell for client routes but 404s unknown API paths and missing files", async () => {
    const app = await make();
    const page = await app.inject({ url: "/work" });
    expect(page.statusCode).toBe(200);
    expect(page.headers["content-type"]).toMatch(/text\/html/);
    expect((await app.inject({ url: "/api/nope" })).statusCode).toBe(404);
    expect((await app.inject({ url: "/missing.png" })).statusCode).toBe(404);
    await app.close();
  });

  it("answers HEAD on client routes like GET, so link checkers see the page", async () => {
    const app = await make();
    const head = await app.inject({ method: "HEAD", url: "/real" });
    expect(head.statusCode).toBe(200);
    expect(head.headers["content-type"]).toMatch(/text\/html/);
    expect(head.headers["cross-origin-embedder-policy"]).toBe("require-corp");
    expect((await app.inject({ method: "HEAD", url: "/api/nope" })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: "/real" })).statusCode).toBe(404);
    await app.close();
  });

  it("caches hashed assets forever and the shell never", async () => {
    const app = await make();
    expect((await app.inject({ url: "/assets/app-abc123.js" })).headers["cache-control"]).toMatch(/immutable/);
    expect((await app.inject({ url: "/" })).headers["cache-control"]).toBe("no-cache");
    await app.close();
  });

  it("reports health from the database and exposes only the public config", async () => {
    const app = await make();
    const health = await app.inject({ url: "/api/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ ok: true, rangkaian: "testnet" });
    const cfg = (await app.inject({ url: "/api/config" })).json() as Record<string, unknown>;
    expect(Object.keys(cfg)).not.toContain("benih_had_setiap_ip_sehari");
    expect(Object.keys(cfg)).not.toContain("benih_had_sehari");
    // The worker's browser node reads the public testnet CKB RPC from here (ADR 0007).
    expect(cfg).toHaveProperty("ckb_rpc_url");
    expect(cfg).toHaveProperty("bayaran_tugasan_ckb");
    // The landing page prices its example batch from these (ADR 0020).
    expect(cfg).toHaveProperty("harga_kerja.sen_setiap_tugasan");
    expect(cfg).toHaveProperty("yuran_platform_peratus");
    await app.close();
  });

  it("serves the static evidence pages, not the app shell, with or without the trailing slash", async () => {
    const app = await make();
    for (const url of ["/evidence/", "/evidence/index.html", "/evidence/market.html"]) {
      const res = await app.inject({ url });
      expect(res.statusCode, url).toBe(200);
      expect(res.body, url).not.toContain("<title>t</title>");
    }
    expect((await app.inject({ url: "/evidence/" })).body).toContain("Judging criteria");
    const bare = await app.inject({ url: "/evidence" });
    expect(bare.statusCode).toBe(301);
    expect(bare.headers.location).toBe("/evidence/");
    await app.close();
  });
});
