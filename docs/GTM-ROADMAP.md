# Go-to-market and roadmap

What Sesen would do after the event, in order, and what each step depends on. Nothing here is built unless
[REAL-VS-SIMULATED.md](REAL-VS-SIMULATED.md) says so. Market facts and their sources: [MARKET.md](MARKET.md).
Rules that apply: [REGULATION.md](REGULATION.md).

## Who pays, who earns

- **Requesters** pay: language-model teams, ML teams and researchers who need a few hundred to a few thousand
  human judgements in Malay (including mixed Malay-English) to evaluate a model or build a small dataset, and who
  cannot or will not sign a contract with a large data vendor.
- **Workers** earn: university students in Malaysia on their phones, with no crypto and no minimum payout. Each task
  is about a minute and is paid the moment it is accepted.
- **Sesen** keeps a platform fee per task (`yuran_platform_peratus` in `config/sesen.json`, 10 % today).

## Unit economics today (testnet, from config)

Computed from `config/sesen.json`; these are testnet amounts, not prices.

| Item | Value | Source key |
|---|---|---|
| Pay per task | 2 CKB | `bayaran_tugasan_ckb` |
| Platform fee per task | 10 % of pay = 0.2 CKB | `yuran_platform_peratus` |
| Treasury spend to start one worker (direct funding) | 101 CKB, which becomes the worker's own channel balance | `dana_pekerja_ckb` |
| Platform capacity locked in each worker's channel | 600 CKB | `auto_terima.auto_accept_channel_ckb_funding_amount` |

The start cost and the locked capacity are the operator's capital cost per worker. They are the main thing the
roadmap below reduces.

## User acquisition

1. **Campus first.** One student organiser per campus shares an invite code with their own groups. Each worker record
   keeps the code it joined with, so joins and paid tasks can be counted per code; `scripts/pilot-metrics.sh`
   reports the pilot cohort as a whole today.
2. **Requesters share batch links.** A requester who needs judgements brings their own audience as well as their
   budget. Each launched batch shows a worker link (`/work?batch=<id>`); people who open it get that batch's
   sentences first while it has work. Live on CKB testnet since 2026-12-17 ([TEST-RESULTS](TEST-RESULTS.md)).
3. **Datasets as the calling card.** Team batches, once people have worked them, would be published as open Malay
   datasets that say how they were made and link back. None is published yet.

Pilot status on 2026-12-16 06:13 UTC: 3 worker accounts outside the team have each finished a paid task. Two came from
one network address, so they count as 2 people, against a target of 10
([research/PILOT.md](research/PILOT.md)). Until the pilot reaches its targets, the steps above are a plan, not a
result.

## Roadmap

Ordered by what unblocks the next step. Each one is conditional on the one before.

| Step | What | Depends on |
|---|---|---|
| 1 | Pilot with 10–15 students on testnet; publish what confused them | People who agree to try it |
| 2 | One outside requester batch on testnet, with their own gold items | A requester who agrees |
| 3 | Pay in a stable asset (RUSD over a UDT channel) instead of CKB, so a task's pay does not move with the CKB price | Stable-asset channels on the network Sesen runs on |
| 4 | Mainnet with «first earnings become the reserve»: the platform opens the channel to a new worker and the worker's reserve is taken from their first earnings, instead of a treasury seed | Fiber support for opening and funding channels this way on mainnet; step 3 |
| 5 | Receive while offline: a liquidity service in front of the platform node so a worker's phone need not be online at the moment of payment | A Fiber liquidity service (LSP) the platform can run or use |
| 6 | Indonesian: the same flow with Indonesian tasks and interface text (a third locale file; no code change for text) | A requester for Indonesian data |
| 7 | Cash out without crypto: worker balances to a local e-wallet or bank through a licensed partner | A licensed partner; see [REGULATION.md](REGULATION.md) |
| 8 | Audio tasks (listen and judge) | Steps 1–2 show the text tasks work |

### What passes each of the first three steps

A step is done when its result below is on record, not when the code for it exists. There are no dates: each step waits
for the one before it. None of the three has passed yet.

| Step | Passes when | Checked with |
|---|---|---|
| 1. Pilot | ≥ 10 people outside the team each finish at least one paid task, with ≥ 300 judgments and ≥ 5 short interviews in all | `scripts/pilot-metrics.sh`, with accounts from one network address counted once; interviews counted by hand. Same targets as the [pilot page](research/PILOT.md#target-and-result), where the current count is |
| 2. Outside requester | One batch is funded by a team outside Sesen that agrees to 33 sen a task (30 to the worker, 3 to Sesen) | The batch on the requester board, and the team's written yes to the price. Testnet coins have no value, so funding a batch here does not test the price by itself |
| 3. Stable asset | The scripted live run ends with exit code 0 while task pay is switched from CKB to SUSD, a test stable asset on CKB testnet that stands in for RUSD | `scripts/asap-hidup.mjs` on the live site: one task paid, one failed check with nothing moved. The switch is not built; today the run pays in CKB |

33 sen is the working price in [MARKET.md](MARKET.md), not a price anyone has paid. The pilot page also has smaller
targets for the days before the submission closes; passing those does not pass step 1.

Cross-chain payments (paying a requester's invoice from another network through a Fiber cross-chain hub) would let
requesters fund batches from where their money already is; it follows step 4.

## What would stop it

- Requesters may prefer existing vendors even at a higher price. Step 2 tests this.
- Students may not trust a new app with their time. The pilot question «trust the payment» (1–5) measures it.
- Local rules on digital assets and payouts (see [REGULATION.md](REGULATION.md)) may require a licensed partner
  before step 7.
