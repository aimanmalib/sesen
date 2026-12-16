# 0021. Seed limits for the judging period

Date: 2026-12-15 · Status: accepted · Changes the values set in ADR 0007, not the mechanism

## Context

Each new worker gets a channel funded on testnet, limited per rolling 24 hours and per client network. The limits
were 40 per day and 4 per network. In the 24 hours before this change the live server sent 24 seeds, 23 of them
for our own checks and film recording (counted by invite label), so a few judges and a pilot group on the same day could reach 40. Four per
network is also too low for judges or students behind one shared address.

## Decision

- `benih_had_sehari` 40 → 120 and `benih_had_setiap_ip_sehari` 4 → 12 in `config/sesen.json`.
- Invite codes stay on (`gerbang_jemputan: true`). Judges use the judge code in the submission's testing
  instructions, so open public traffic cannot spend the daily funding.
- The seed wallet was topped up from the treasury so that it lasts as long as the treasury does: 100 cells of 250 CKB
  (tx `0x6b0bd9d102cfc55cee8a2fc74907c3dd58b4fe85ac613f909d6e5fd76f46ca9b`).

Measured on 2026-12-15 at 16:43 UTC with `scripts/treasury.mjs show` and `scripts/seed-wallet.mjs show`, after the
top-up:

| Wallet | Balance (CKB, testnet) | Per worker | Workers |
|---|---|---|---|
| Treasury (platform side of each channel) | 225,513 | 600 | 375 |
| Seed wallet (worker side, direct funding) | 38,059 | 101 | 376 |

A worker who falls back to the separate seed (ADR 0007) takes 163 CKB from the seed wallet instead of 101. If the new
daily limit were reached every day, the balances would last about three days; the limit is a ceiling, not an expected
rate. Check both balances during judging (`docs/RUNBOOK.md`, section 3).

## Undo

Set the two values back to 40 and 4 and deploy. The top-up can stay: both wallets belong to the platform.

## Amendment, 2026-12-16: an invite code lifts the per-network limit

A tester on one network was refused with `seed_limit_ip` only after typing a name, an invite code and four quiz
answers. Judges on one campus or office network share one address, and twelve setups per address is not enough
for a class or a judging room.

- A worker who joined with an invite code that exists skips `benih_had_setiap_ip_sehari`
  (`checkSeedLimits` in `apps/api/src/onboarding.ts`, used by the seed and by direct funding). The code's own
  use count is the limit for those workers. `benih_had_sehari` and the pause switch still hold for everyone, and
  seeds sent with a code still count towards the per-network limit of workers without one.
- `GET /api/setup/room?invite=<code>` says whether one more worker from this network can be set up now. The start
  form on `/work` asks it when the page opens and again on "Start setup", before registering, and says in plain
  words (EN and BM) why it cannot go on: paused, the day's setups used, or a busy network without a usable code.
- `invite-cli.js add <code> <uses>` adds uses to an existing code (capped at 1,000), for a pilot group that grew.

Undo: drop the `invited` argument from `checkSeedLimits` (always check the network), remove the route and the
form check, and deploy. Codes keep the uses they were given.
