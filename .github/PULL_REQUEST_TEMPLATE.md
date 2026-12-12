## What and why

## How I tested it

- [ ] `bash scripts/gerbang-ujian.sh` (lint, type checks, Vitest, Playwright in Chromium 1440 and WebKit iPhone 13)
- [ ] If this changes text on screen: the same keys in `apps/web/src/locales/en.json` and `ms.json`
- [ ] If this changes a value that may change again (pay, fee, limit, list): it lives in `config/`, not in code
- [ ] If this touches locks, settles, cancels or the ledger: a test that fails without this change
- [ ] If this is a decision worth keeping: a record in `docs/decisions/` with a way to undo it
