# 0001. Stack and what was taken from the starter kit

Date: 2026-12-07 · Status: accepted

## Decision

The product is built on Vite + React + TypeScript (strict, installable web app) for the interface and one
Node 22 + Fastify + better-sqlite3 server that serves both the API and the built interface. Tests are Vitest
and Playwright (Chromium at 1440 px and WebKit on an iPhone 13 profile). npm workspaces: `apps/web`, `apps/api`.

The team's own app starter kit is a Next.js template. Its code is **not** used, because:

- the official in-browser Fiber examples run on Vite + React, and the browser node is the core of the product;
- the browser node needs cross-origin isolation (COOP + COEP) on every page, which is simplest with one server
  we control end to end;
- one server process plus one Fiber node keeps the number of moving parts low enough for one person to rerun.

What was carried over from the kit, rewritten for this stack: the design rules (`docs/DESIGN.md`: one accent,
measured tokens, no colour literals outside the token file, no animated blur), the visual floor test (no
horizontal overflow at 320 px, every tappable thing at least 44 px, clean console, both languages), and the
two-language text files with identical keys.

## Other choices made where the product spec is silent

- Package versions are pinned exactly. TypeScript is 6.0.3 because the lint toolchain supports `< 6.1`.
- Client routing is a 40-line path switch (`apps/web/src/lib/route.tsx`) instead of a router package: the app
  has a handful of pages.
- The task pay, fee, minimum time, seed limits and demo credit limits in `config/sesen.json` are starting values
  chosen for the first build (pay 2 CKB per task, fee 10 %, minimum 15 s per task, 40 seeds per day, 2 per IP per
  day, 500 CKB demo credit). They are changed in that file, not in code, once the first testnet run is measured.
- `mod` is `unmeasured` until the first testnet run picks the Fiber level (see the level record when it exists).
- The test gate (`scripts/gerbang-ujian.sh`) fails when a test runner prints no summary line, reports zero
  passing tests, or reports any skipped test. An external strict wrapper can be plugged in with `UJIAN_KETAT`.

## Undo

Replace `apps/web` with another front end that keeps the same `/api/*` contract; the server, config and tests
of the API do not depend on the interface code.
