# 0015. Direct channel funding: the seed wallet funds the worker's channel in one transaction (stretch S2)

Date: 2026-12-09 · Status: accepted

## Context

PRD 3.4 lists three stretch items, to be tried in the order S1 → S2 → S3 before the scope freeze. S1 (pay in RUSD
over a UDT channel) needs testnet RUSD, which the Fiber docs say is claimed "through a wallet" and then sent to the
node. That is a wallet step for the owner, and PRD Q3 allows S1 only without a new owner step, so S1 is not built.

S2 makes the seed and the channel open one transaction. Until now onboarding took two (ADR 0007): the seed wallet
sent `benih_ckb` to the worker's node, and after that transaction committed the node opened its channel with
`dana_pekerja_ckb`. fiber-js 0.10.1 has `openChannelWithExternalFunding` and `submitSignedFundingTx`: the node builds
the funding transaction from the cells of a lock it is given, the caller signs it without changing its structure,
and the node broadcasts it.

## Decision

- **Flow.** The browser asks `POST /api/workers/me/funding`. If it gets the turn, it receives the seed wallet's lock
  and opens the channel with external funding (`funding_lock_script` = seed wallet, `shutdown_script` = the worker's
  own lock, amount `dana_pekerja_ckb`). It sends the unsigned transaction to `/funding/sign`; the API signs only the
  seed wallet's inputs and returns the transaction; the node broadcasts it. The worker's keys never leave the device.
- **Signing cap.** The API refuses a transaction with none of the seed wallet's inputs, or one that takes more from it
  (inputs minus change back to it) than `dana_pekerja_ckb + dana_luar.yuran_maks_ckb`. A dishonest browser can get no
  more than the separate seed already gave it, and less: 101 CKB instead of 163.
- **One turn at a time.** The node picks the seed wallet's cells from the chain indexer, which does not see the
  mempool. So the turn goes to one worker at a time, for at most `dana_luar.sabar_s`, and only while no seed-wallet
  transaction is unconfirmed. Signing also marks the inputs as used in CCC's cache, so a separate seed sent next picks
  other cells.
- **Fallback.** Anyone who does not get the turn, and every failure before broadcast, takes the separate seed (ADR
  0007). The browser drops the half-open channel (`abandon_channel`) and gives a signed transaction back
  (`/funding/abandon`); a signed transaction the chain still does not know after `dana_luar.sabar_s` counts as failed.
- **Records.** Seed rows gain `kind` (`seed` or `channel`, migration 7 with a down step). Both kinds count against the
  seed limits; the pause switch stops both.
- **Switch.** `config/sesen.json` `dana_luar.aktif`; the browser sees only that flag.

The setup panel names the single transaction on both the "seed" and "channel" steps (Malay and English).

## Measured

Spike `spike/p0/s2.mjs` passed in Chromium and WebKit; the live app passed `scripts/asap-hidup.mjs` in both engines
with one committed transaction for both steps. Numbers and hashes: `docs/TEST-RESULTS.md`, "Direct channel funding".

## Not built

S1 (RUSD, reason above). S3 (requester withdraws unused balance by Fiber invoice) stays open for a later slice if it
fits before the freeze; otherwise it goes on the out-of-scope list at the freeze.

## Undo

Set `dana_luar.aktif` to `false` and redeploy: every worker takes the separate seed again; nothing else changes. To
remove the code, revert the commits that add this file; `deploy/deploy.sh --rollback` steps the schema down from 7
(drops `seeds.kind`) before it starts the older build.
