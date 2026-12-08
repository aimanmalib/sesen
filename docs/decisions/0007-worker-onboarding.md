# 0007. Worker onboarding: a separate seed wallet, the browser drives, the platform node confirms

Date: 2026-12-08 · Status: accepted

## Context

PRD 5.2 onboards a worker at level L1: the browser node starts, the platform sends an on-chain seed to the node's
address, the node opens a channel to the platform node (which auto-accepts), and the worker is ready once the
channel is ready. The platform node `fnn` funds the channels it accepts from the treasury key. The seed is a plain
CKB transfer the API builds with CCC. If both used the treasury key, a seed and a channel funding built at the same
moment could pick the same live cell, and one of the two transactions would be rejected as a double spend.

## Decision

- **Seed wallet.** The API sends seeds from its own key, `state/seeder.key` (0600, made by
  `node scripts/seed-wallet.mjs init`), mounted read-only into `sesen-app` only. The treasury key stays with
  `sesen-fnn` only. The seed wallet is filled from the treasury in many equal cells
  (`node scripts/seed-wallet.mjs fund <cells> <ckb>`) so several seeds can go out in the same block; sends run one
  at a time in the API process.
- **Only the standard lock is seeded.** The browser sends its node's funding lock script; the API derives the
  address and refuses any lock other than the secp256k1 single-key lock CCC reports for testnet.
- **Limits from config.** One live seed per worker (asking again returns the same seed; a failed send can be
  retried and does not count), `benih_had_sehari` per rolling 24 hours and `benih_had_setiap_ip_sehari` per client
  network. `jeda` stops new seeds.
- **The browser drives, the server confirms.** The browser polls the API for the seed transaction's status, then
  connects to the platform node over WSS and opens the channel itself (its keys never leave the device). The
  worker counts as ready only when the platform node reports `ChannelReady` for that peer (`list_channels` over the
  private RPC); the API records the channel and its funding transaction then.
- **Eligibility quiz.** Four questions in `config/kuiz-kelayakan.json` (Malay with an English gloss), answers kept
  on the server; the pass mark is `kuiz.ambang_lulus`. The result is stored on the worker (migration 2 adds one
  column; no table is rebuilt).
- **Browser tests** build the web app with `SESEN_FAKE_NODE=1`, which aliases the node module to a stand-in under
  `e2e/fakes/`; production builds never contain it. A production API refuses a stand-in seed wallet, as it already
  refuses a stand-in Fiber adapter.
- **Public config.** `/api/config` now also carries `ckb_rpc_url` (a public testnet endpoint the browser node must
  dial), `benih_ckb`, `dana_pekerja_ckb`, `nod` and the `onboarding` poll interval and patience. Seed limits stay
  server-only.
- **Invite codes** are made with `node apps/api/dist/invite-cli.js create <uses> [label]` inside the app container
  until the admin screen exists.

## Undo

Revert the commits that add this file. The seed wallet's remaining balance can be sent back to the treasury with
any CKB wallet; migration 2 only adds a nullable column, which older code ignores.
