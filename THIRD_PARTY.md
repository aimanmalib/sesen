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
| @nervosnetwork/fiber-js | 0.10.1 | MIT | The worker's Fiber node, running in the browser (WASM) |
| yaml | 2.9.1 | ISC | Editing the browser node's configuration |
| @ckb-ccc/core | 1.24.0 | MIT | CKB testnet transfers from the treasury (seed) and addresses |
| `fnn` release binary | 0.10.1 | MIT | The platform Fiber node (container `sesen-fnn`, sha256 pinned) |

## Build and test only

marked 18.4.1 (MIT; turns the documents into the static evidence pages at build time), vite 8.4.1 (MIT), @vitejs/plugin-react 6.3.1 (MIT), vite-plugin-pwa 2.0.0 (MIT), typescript 6.0.3 (Apache-2.0),
eslint 10.16.0 (MIT), typescript-eslint 8.75.0 (MIT), vitest 5.1.2 (MIT), @playwright/test 1.65.2 (Apache-2.0).

## Demo film only (`video/`)

| Item | Licence | Used for |
|---|---|---|
| «Happy Beats / Business Moves» Vol. 11 by Sascha Ende ([ende.app](https://ende.app/en)) | [CC BY 4.0](https://ende.app/en/standard-license) | Music bed (`video/assets/music/bed.mp3`), one middle section repeated to fit the film; credited on the end card |
| Two sound effects from [Kenney](https://kenney.nl/) audio packs | CC0 | `video/assets/sfx/paid.mp3`, `video/assets/sfx/cancel.mp3` |
| GSAP 3.15.0 (loaded from jsDelivr when the film is rendered) | [GSAP standard licence](https://gsap.com/standard-license) | Timing of the film's scenes |
| Hyperframes 0.9.52 (run with `npx`, not shipped) | see its package | Rendering `video/index.html` to MP4 |
