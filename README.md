# Sesen

**Get paid for every task, the second it’s accepted.**

Sesen is a phone-first web app where university students in Malaysia do one-minute Malay language data tasks
and are paid for each task over [Fiber Network](https://www.fiber.world/) on CKB testnet. The pay for a task is
locked to the worker with a hold invoice before they start, and settles when the automatic check passes. If the
check fails, the lock is cancelled and nothing moves.

Built for **Show Me the Use Case: Fiber Network Product Hackathon** (Nervos Network, December 2026). Built
during the event: the first commit is `7911ac1` (2026-12-07, an empty repository).

> Status: built and running on CKB testnet at https://sesen.sasateguh.com. Working: the landing page and bilingual
> interface (Malay and English); the platform Fiber node (`fnn` v0.10.1, reachable by browsers at
> `wss://sesen-node.sasateguh.com`); worker onboarding at level L1 (a Fiber node in the browser, a starting balance,
> its own channel to the platform node); paid tasks, each locked to the worker with a hold invoice, then settled when
> the automatic check passes or cancelled when it fails; the worker wallet (balance, history, withdraw by closing the
> channel, recovery file); the requester workspace (funding by a Fiber invoice paid from another node, batches,
> board, export); team batches for task types T1, T2 and T3; the public proof wall at `/live`; the admin screen.
> Not done yet: trials with outside users (none so far). Measured runs with transaction and payment hashes:
> [test results](docs/TEST-RESULTS.md). The page [Real and simulated](https://sesen.sasateguh.com/real) lists what
> is real in the deployed build and is updated with every release.

## Real and simulated

| Real on testnet | Simulated or not built |
|---|---|
| The platform Fiber node, a Fiber node in each worker’s browser, channels, hold invoices locked, settled and cancelled, payment hashes | Requester demo credit: a testnet grant, not a payment |
| Starting balance sent on chain; withdrawal by closing the channel | No conversion to ringgit or rupiah; no on-ramp or off-ramp |
| Automatic checks, batches, export | Requester money is held by the platform, and the platform is the only judge |
| Trials with outside users: none yet | Testnet coins have no value; testers are not paid real money |

Details and the state of each part: [docs/REAL-VS-SIMULATED.md](docs/REAL-VS-SIMULATED.md). How it works:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it yourself

Requires Node 22.

```bash
npm ci
npm run build
npm start            # http://localhost:8787
```

Development: `npm run dev -w apps/web` (port 5173, proxies `/api` to a server started with `npm start`).

## Hosting

`deploy/deploy.sh` builds both images from the committed tree, checks the new app image before the swap, and rolls
back on a failed public check (`--rollback`, `--status`). Containers, network layout, keys and rollback:
[`docs/decisions/0003-hosting.md`](docs/decisions/0003-hosting.md). Measurements: [`docs/TEST-RESULTS.md`](docs/TEST-RESULTS.md).

## Tests

```bash
bash scripts/gerbang-ujian.sh
```

Runs lint, type checks, unit tests (Vitest) and browser tests (Playwright: Chromium at 1440 px and WebKit on an
iPhone 13 profile). The gate fails if a test runner reports zero tests or skips any.

## Layout

| Path | What it holds |
|---|---|
| `apps/web` | Vite + React + TypeScript installable web app; text in `src/locales/en.json` and `src/locales/ms.json` |
| `apps/api` | Fastify server: API, static files, cross-origin isolation headers |
| `config/sesen.json` | Every value that may change without a code change (amounts, limits, switches) |
| `docs/decisions` | Decision records, each with a way to undo it |
| `docs/DESIGN.md` | Design rules the interface follows |
| `e2e` | Playwright tests |

## Third-party code

See [THIRD_PARTY.md](THIRD_PARTY.md). No code was copied from other projects.

## Licence

All rights reserved, with permission for the event's judges to review and run it. See [LICENSE](LICENSE).

---

## Bahasa Melayu

**Dibayar setiap tugasan, sebaik ia diterima.**

Sesen ialah aplikasi web untuk telefon. Pelajar universiti di Malaysia membuat tugasan data bahasa Melayu
seminit dan dibayar bagi setiap tugasan melalui Fiber Network di CKB testnet. Bayaran dikunci untuk pekerja
(hold invoice) sebelum dia mula, dan dilepaskan bila semakan automatik lulus. Jika semakan gagal, kunci
dibatalkan dan tiada apa yang bergerak.

Dibina untuk Show Me the Use Case: Fiber Network Product Hackathon (Disember 2026), semasa acara. Berjalan di
CKB testnet: halaman utama dwibahasa, nod Fiber platform, onboarding pekerja dengan nod dalam pelayar, tugasan
berbayar dengan hold invoice, dompet pekerja (baki, sejarah, pengeluaran, fail pemulihan), ruang kerja peminta
(dana melalui invois Fiber, kelompok, papan, eksport), kelompok T1, T2 dan T3, dinding bukti `/live` dan skrin
pentadbir. Belum: percubaan dengan pengguna luar (tiada setakat ini). Ukuran: [keputusan ujian](docs/TEST-RESULTS.md).
