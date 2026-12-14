import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Cross-origin isolation in dev and preview too, so the in-browser Fiber node behaves as in production (PRD K-12).
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

// The worker's Fiber node. Browser tests build with SESEN_FAKE_NODE=1, which swaps in the stand-in under e2e/;
// the production build never contains it (PRD 6.4).
const workerNode = fileURLToPath(
  new URL(process.env.SESEN_FAKE_NODE === "1" ? "../../e2e/fakes/worker-node.ts" : "./src/node/fiber-node.ts", import.meta.url),
);

export default defineConfig({
  resolve: { alias: { "@sesen/worker-node": workerNode } },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      includeAssets: ["favicon.svg", "robots.txt"],
      manifest: {
        name: "Sesen",
        short_name: "Sesen",
        description: "One-minute Malay language tasks, each one paid over Fiber Network (CKB testnet).",
        start_url: "/",
        display: "standalone",
        background_color: "#0b1010",
        theme_color: "#0b1010",
        icons: [{ src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
      },
      workbox: {
        // /evidence/ holds static pages (docs/decisions/0019): the app shell must never stand in for them.
        navigateFallbackDenylist: [/^\/api\//, /^\/evidence(\/|$)/],
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
        // The Fiber node chunk (WASM inlined, several MB) is fetched on the worker page, not precached;
        // the evidence pages are read once by judges and stay out of the app's offline cache.
        globIgnores: ["**/fiber-node-*.js", "evidence/**"],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
    headers: isolation,
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
  preview: { headers: isolation },
  // The Fiber node chunk carries its WASM inline (about 17 MB, 7.5 MB gzipped); it loads only on /work.
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 20_000 },
});
