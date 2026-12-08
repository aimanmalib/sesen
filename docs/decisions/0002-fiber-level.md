# 0002. Fiber level: L1 (the worker's browser node opens its own channel)

Date: 2026-12-08 · Status: accepted

## Context

The product needs every task to be paid with a hold invoice that the worker's own node receives. Three shapes were
decided in advance, from most to least self-custodial, with the rule that the first one that works on CKB testnet is
used:

- **L1**: the worker's node runs in the browser (`@nervosnetwork/fiber-js` 0.10.1). The platform sends it a small
  on-chain seed, the worker's node opens a private channel to the platform node, the platform node auto-accepts and
  adds inbound capacity.
- **L2**: the platform node opens a one-way channel to the worker's browser node instead.
- **L3**: a second, custodial server node holds worker balances; payments still go over a real channel.

Each level was given one build slot. L1 was tried first, with `spike/p0/run.mjs`: headless Chromium against the
live platform node (`sesen-node.sasateguh.com`, `fnn` 0.10.1) and CKB testnet.

## Decision

**L1.** `config/sesen.json` `mod` = `L1`. Measured in `docs/TEST-RESULTS.md` (section "Fiber level, P0"):
seed, WebSocket peer, channel open and auto-accept, one hold invoice settled (invoice `Paid`, platform payment
`Success`) and one cancelled (invoice `Cancelled`, platform payment `Failed`), twice, in Chromium.

Amounts, from the same runs:

- `dana_pekerja_ckb` = **101**. The opener's side of a channel keeps a reserve: funding 110 CKB left 10 CKB
  spendable, funding 100 CKB left 0, and the platform node refused to auto-accept it ("funding amount 0 is less
  than required auto-accept minimum"). 101 CKB leaves 1 CKB, the auto-accept minimum, and worked.
- `benih_ckb` = **163**. After funding 101 CKB the worker's address keeps 61.99999536 CKB of change, above the
  61 CKB minimum cell. The config loader now rejects a seed that is less than 61 CKB above the funding amount.
- Per worker the treasury spends 163 CKB on the seed and locks 600 CKB of platform capacity in the channel.

## Known limit

WebKit (Playwright WebKit, iPhone 13 profile) did not reach a ready channel in two attempts: both stopped at funding
negotiation (the platform node showed `NegotiatingFunding`). In the first attempt the platform node's own CKB RPC
calls failed with `error decoding response body` five times; in the second there was no error on the platform side
and no progress for 12 minutes. The cause is not known yet. Following the plan for this case, the next build step
investigates WebKit, and if it cannot be made to work, iPhone browsers get a clear message and a watch-only mode
while Chromium and Android browsers run the node.

## Undo

Set `mod` to `L2` or `L3` in `config/sesen.json` and build that level; nothing in the data model depends on L1
alone. The previous amounts were `benih_ckb` 200 and `dana_pekerja_ckb` 110 (also measured to work).
