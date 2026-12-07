import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Cross-origin isolation in dev and preview too, so the in-browser Fiber node behaves as in production (PRD K-12).
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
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
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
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
  build: { target: "es2022", sourcemap: false },
});
