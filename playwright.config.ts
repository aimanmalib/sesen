import { defineConfig, devices } from "@playwright/test";
import { E2E_ADMIN } from "./e2e/admin-login";

const PORT = Number(process.env.E2E_PORT ?? 47821);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? [["list"]] : [["line"]],
  // The PWA service worker would fetch API calls itself, past the stubs specs set with page.route (seen in WebKit:
  // a stubbed worker got the real server's 401 after the worker installed). No spec tests the service worker.
  // A step that cannot happen names its locator instead of ending as a bare "Test timeout".
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "off", serviceWorkers: "block", actionTimeout: 15_000 },
  projects: [
    { name: "chromium-1440", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "webkit-iphone13", use: { ...devices["iPhone 13"] } },
  ],
  webServer: {
    // The real API serving the real build, on a throwaway in-memory database.
    // SESEN_FAKE_NODE=1 builds the web app with the stand-in Fiber node from e2e/fakes (never in production builds).
    command: "npm run build && node apps/api/dist/server.js",
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { PORT: String(PORT), HOST: "127.0.0.1", SESEN_DB: ":memory:", SESEN_LOG: "0", SESEN_FAKE_NODE: "1", SESEN_ADMIN_USER: E2E_ADMIN.user, SESEN_ADMIN_PASSWORD: E2E_ADMIN.password },
  },
});
