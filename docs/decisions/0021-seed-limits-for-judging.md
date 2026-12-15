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
