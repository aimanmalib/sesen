# Third-party code

Every line in this repository was written for this entry during the event window, starting from an empty
repository (first commit `7911ac1`, 2026-12-07). No code was copied from other projects. The packages below are
used as dependencies, under their own licences; versions are pinned in `package-lock.json`.

## Shipped to the browser or the server

| Package | Version | Licence | Used for |
|---|---|---|---|
| react, react-dom | 19.3.1 | MIT | Web interface |
| @fontsource/figtree | 5.3.1 | OFL-1.1 | Interface typeface, self-hosted |
| @fontsource/geist-mono | 5.3.1 | OFL-1.1 | Typeface for amounts and hashes, self-hosted |
| workbox (through vite-plugin-pwa) | 7.4.1 | MIT | Service worker for the installable app |
| fastify | 5.12.8 | MIT | HTTP server |
| @fastify/static | 11.0.0 | MIT | Serving the built web app |
| better-sqlite3 | 13.2.0 | MIT | Local database |

## Build and test only

vite 8.4.1 (MIT), @vitejs/plugin-react 6.3.1 (MIT), vite-plugin-pwa 2.0.0 (MIT), typescript 6.0.3 (Apache-2.0),
eslint 10.16.0 (MIT), typescript-eslint 8.75.0 (MIT), vitest 5.1.2 (MIT), @playwright/test 1.65.2 (Apache-2.0).

## Planned (added in later commits, listed here when they arrive)

- `@nervosnetwork/fiber-js` 0.10.1 and the official `fnn` 0.10.1 binary (Fiber Network, MIT).
- A CKB transaction library for the on-chain seed transfer.
