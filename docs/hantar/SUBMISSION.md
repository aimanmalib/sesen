# Submission texts

The answers in the CKBoost submission form for **Show Me the Use Case: Fiber Network Product Hackathon**, one section
per official field, in the order the announcement lists them. Every number comes from
[test results](../TEST-RESULTS.md), a sourced document in [docs/](..), or [config/sesen.json](../../config/sesen.json).
Word counts are checked by `tests/submission.test.ts`.

## Project summary

Sesen pays students in Malaysia for short Malay-language data tasks, one task at a time, over Fiber.
Clickworker and Prolific hold earnings until €10 or £6, because every payout has a fixed fee, and Prolific does not
accept workers from Malaysia. A task worth a few sen cannot be paid on its own there.

In Sesen, a worker opens a link on a phone while the browser starts its own Fiber node and Sesen funds a channel to
it. No wallet, no sign-up. Before each task, its pay is locked to the worker with a hold invoice. When the automatic check passes, Sesen releases the preimage and the pay settles in the worker's
channel. When it fails, the lock is cancelled and nothing moves. On CKB testnet, 116 of 116 passed tasks were paid,
with a median of 1003 ms after the pass. No outside users have tried it yet.

## Target audience, market research, product-market fit and user acquisition strategy

**Who.** Workers are university students in Malaysia on their phones, with no crypto, who want to see the pay exists
before they start and want it without a minimum. Requesters are small language-model teams, ML teams and researchers
who need 100 to 5,000 Malay judgments and will not sign a vendor contract for that size.

**Market.** Open projects such as Mesolitica, Malaya, SEA-LION, Sailor and SEACrowd build or evaluate models for Malay
and Indonesian, and all of them need text that a native speaker has judged. The global data labelling market is
USD 2.61 billion in 2026 (Mordor Intelligence); the Malay share is not published. Small payouts are expensive today:
PayPal Malaysia charges 3.00 MYR to withdraw 400 MYR or less, and CHIP charges RM 1.00 per bank transfer.

**Fit, honestly.** Per-task payment works end to end on testnet. Whether students will do the tasks and whether
requesters will pay is not yet tested: outside users so far, none; outside requesters, none.

**Acquisition.** One student organiser per campus shares an invite code, and joins and paid tasks are counted per
code. Requesters bring their own audience by sharing batch links. Finished team batches become open Malay datasets
that link back.

Sources: [market notes](../MARKET.md), [pilot page](../research/PILOT.md), [roadmap](../GTM-ROADMAP.md).

## Team name and members

Team: **Sesen**. Members: Aiman Malib, Malaysia ([Sasa Teguh](https://sasateguh.com)). One-person team.

## Hosted product interface

<https://sesen.sasateguh.com> on CKB testnet. No wallet and no sign-up; about five minutes.

1. Choose «Try as a worker», pick a short name and answer four questions. Your browser starts its own Fiber node and
   Sesen funds a channel to it; each step links its testnet transaction.
2. Do one paid task: the card says «Locked for you» before you start, then «Paid» with the time in milliseconds.
   Then choose «Show me a failed check»: the lock is cancelled and nothing moves.
3. Open the proof wall, <https://sesen.sasateguh.com/live>: every payment with its hash and lock and settle times, and
   the transactions that funded each channel.

The requester side opens from «I need data» on the landing page: demo credit, batches, a board and export. The site
is in Malay and English and was tested in Chromium at 1440 px and in WebKit on an iPhone 13 profile.

## Video demonstration

A 93-second film with English narration and captions, recorded from the live site on CKB testnet: the payout problem,
a browser starting its own Fiber node with a funded channel, a task locked with a hold invoice, the same task paid
1750 ms after the check, a failed check with nothing moved, the requester workspace, and the proof wall. The file is
also in the repository as [video/demo.mp4](../../video/demo.mp4).

## Technical breakdown, including an explanation of how the project uses Fiber

**Two Fiber nodes per payment.** The platform runs `fnn` 0.10.1. Each worker runs `@nervosnetwork/fiber-js` 0.10.1 in
the browser; its keys are made in the browser, stored in IndexedDB and never sent to the server. The browser node
reaches the platform node over a P2P WebSocket; the node's JSON-RPC is not exposed outside the server.

**Onboarding.** One CKB transaction funds the worker and opens the channel: the browser node builds it from the
platform's seed wallet cells, the server signs only its own inputs and refuses anything above the configured amount
plus a fee cap. The platform node accepts the channel and adds its own capacity. The worker is ready only when the
platform node reports the channel ready.

**One task = one hold invoice.** The server makes a 32-byte preimage and keeps it. The worker's node creates a hold
invoice for the payment hash; the platform node pays it, so the pay is locked before work starts. The answers go
through a published check: every item answered, a minimum time, hidden gold items right. Pass: the server releases
the preimage and the worker's node settles the invoice. Fail, abandon or expiry: the worker's node cancels it and
nothing moves. Money leaves the task's lock in a double-entry ledger only when the platform node reports the payment
`Success` or `Failed`.

**Withdrawal** closes the channel cooperatively and pays the balance on chain to the address the worker types.

**Trust model.** A worker cannot claim pay without the preimage, and the platform cannot spend money locked to a
worker's invoice. The platform holds the preimage, so it decides pass or fail. This is not trustless escrow.

**Measured on CKB testnet** (2026-12-11): 116 of 116 passed tasks paid on the first attempt and 22 of 22 not-passed
tasks returned their lock; from pass to `Paid`, median 1003 ms and p95 2719 ms (n = 116); from the first click in an
empty browser to the first paid task, median 124.5 s (n = 4). Tests: 211 unit tests and 88 browser tests (Chromium at
1440 px and WebKit on an iPhone 13 profile).

| Real on testnet | Simulated or not built |
|---|---|
| The platform Fiber node, a Fiber node in each worker’s browser, channels, hold invoices locked, settled and cancelled, payment hashes | Requester demo credit: a testnet grant, not a payment |
| Starting balance sent on chain; withdrawal by closing the channel | No conversion to ringgit or rupiah; no on-ramp or off-ramp |
| Automatic checks, batches, export | Requester money is held by the platform, and the platform is the only judge |
| Trials with outside users: none yet | Testnet coins have no value; testers are not paid real money |

Details: [architecture](../ARCHITECTURE.md), [real and simulated](../REAL-VS-SIMULATED.md),
[test results](../TEST-RESULTS.md).

## Future roadmap and go-to-market strategy

Each step depends on the one before.

1. Pilot with 10 to 15 students on testnet, and publish what confused them.
2. One outside requester batch on testnet, with their own gold items.
3. Pay in a stable asset (RUSD over a UDT channel), so a task's pay does not move with the CKB price.
4. Mainnet with «first earnings become the reserve»: the worker's channel reserve comes from their first earnings
   instead of a treasury seed, which removes the main cost of starting a worker (101 CKB today).
5. Receive while offline, through a Fiber liquidity service in front of the platform node.
6. Indonesian tasks and interface: a third language file, no code change for text.
7. Cash out to a local e-wallet or bank through a licensed partner.

**Go-to-market.** Campus first, through student organisers with invite codes; requesters who share their own batch
links; open datasets as the public face. Sesen keeps a platform fee per task, 10 % in config today. What could stop
it: requesters may stay with existing vendors, students may not trust a new app, and local rules may require a
licensed partner before step 7. Plan and conditions: [roadmap](../GTM-ROADMAP.md).

## Limits

- No outside user or requester has used Sesen yet; the pilot page says so and will change only with real numbers.
- The first-click-to-paid time has n = 4, not the n = 10 we aimed for: the server funds at most 4 new workers per
  address per day.
- Everything runs on CKB testnet. Coins have no value, and there is no cash-out to ringgit.
- The platform holds the preimage and decides pass or fail with published rules.
