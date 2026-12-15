# Contributing

Thanks for looking. Sesen is an entry in Show Me the Use Case: Fiber Network Product Hackathon. Until the judging ends,
issues are welcome; pull requests may wait until after the results so the judged code stays as submitted.

## Set up

Requires Node 22 (`.nvmrc`).

```bash
npm ci
npm run build
npm start                    # http://localhost:8787, app only, no payments
npm run dev -w apps/web      # port 5173, proxies /api to the server above
```

The full testnet stack (Sesen Fiber node, seed wallet, deploy) is in [docs/RUNBOOK.md](docs/RUNBOOK.md).
CKB testnet only: never use a mainnet key or address with this code.

## Before you open a pull request

```bash
bash scripts/gerbang-ujian.sh
```

The gate runs lint, type checks, Vitest and Playwright (Chromium at 1440 px and WebKit on an iPhone 13 profile) and
fails when a runner reports zero tests or skips any. A maintainer runs the same gate on a
clean remote machine before a change is accepted; nothing runs on push.

## House rules

- **Text on screen** lives in `apps/web/src/locales/en.json` and `ms.json`, with the same keys in both.
- **Values that may change** (pay, fee, limits, lists, switches) live in `config/sesen.json` or `config/tugasan/`,
  not in code.
- **Locks, settles, cancels and the ledger:** every change comes with a test that fails without it. The preimage
  must never leave the server before a task passes; `apps/api/test/preimage.test.ts` checks every route.
- **Decisions** worth keeping get a record in `docs/decisions/` with a way to undo it.
- **Numbers** in the README or docs come from `docs/TEST-RESULTS.md` (date, versions, n, method) or a source URL.
- Source files stay under 400 lines; dependencies are pinned to exact versions with `package-lock.json`.
- Workers' real names, phone numbers or ID numbers are never stored, and never put in task items or tests.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
