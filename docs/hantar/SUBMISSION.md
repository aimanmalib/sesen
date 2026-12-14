# Submission texts

The answers for **Show Me the Use Case: Fiber Network Product Hackathon** on CKBoost, one `##` section per field, in
the order the two quests list them (campaign page read on 2026-12-12): «Share your project details» (15 fields) and
«Project submission» (4 fields). Every number comes from [test results](../TEST-RESULTS.md), a sourced document in
[docs/](..), or [config/sesen.json](../../config/sesen.json). `tests/submission.test.ts` checks the field order, the
word ranges and the links.

Where the announcement's list of submission items is answered:

| Announcement item | Field below |
|---|---|
| Project summary | Project overview; Project pitch |
| Target audience, market research, product-market fit and user acquisition strategy | Target audience; Market research and size; Product-market fit; User experience, onboarding and go-to-market |
| Team name and members | Team update; Team name |
| Hosted product interface | Hosted demo (or interface) and testing instructions |
| Video demonstration | Demo video |
| Technical breakdown, including an explanation of how the project uses Fiber | Fiber use and system design; Technical implementation and roadmap |
| Future roadmap and go-to-market strategy | Technical implementation and roadmap; User experience, onboarding and go-to-market; What works now and what comes next |

# Quest: Share your project details

## Team update

N/A. Single-person team: Aiman Malib, Malaysia ([Sasa Teguh](https://sasateguh.com)).

## Team name

Sesen

## Project overview

Sesen pays students in Malaysia for short Malay-language data tasks, one task at a time, over Fiber Network.
A worker opens a link on a phone. The browser starts its own Fiber node and Sesen funds a channel to it, so there is
no wallet to buy and no sign-up. Each task is five short language judgments and takes about a minute. Before it
starts, its pay is locked to the worker with a hold invoice. When the automatic check passes, Sesen releases the
preimage and the pay settles in the worker's own channel. When it fails, the lock is cancelled and nothing moves.

On the other side, language-model teams and researchers fund a batch, set the pay per task and export the labelled
results with agreement per item. A public proof wall lists the latest payments with their hashes. Everything runs on CKB
testnet today.

## Problem or pain point

Small online data work pays late and in lumps. Platforms hold earnings until a minimum payout because every PayPal or
bank payout has a fixed cost: Prolific needs £6 or $6 before a cash-out, Clickworker needs €10 for PayPal, and Appen
Experts holds a payment «where we know the payment is less than the fees». Prolific does not accept participants from
Malaysia or Indonesia at all. A one-minute task worth a few sen cannot be paid on its own on any of these rails: in
Malaysia, PayPal charges 3.00 MYR to withdraw 400 MYR or less, and CHIP charges RM 1.00 per bank transfer.

Late and cut pay is common in this work. Of 36 annotation workers in the Philippines interviewed by the Washington
Post, «all but two said they've had payments from the platform delayed, reduced or canceled after completing tasks.»

Sources: [market notes](../MARKET.md).

## Value proposition

Workers see their pay locked for them before they start a task, and it arrives within seconds of the task being
accepted, with no minimum payout. Requesters pay only for work that passes their check; a failed task costs nothing.

## Target audience

**Workers:** university students in Malaysia, on their phones, without crypto, who want to know the pay exists before
they start and want it without a minimum.

**Requesters:** small language-model teams, ML teams and researchers who need 100 to 5,000 Malay judgments, including
mixed Malay-English, to evaluate a model or build a small dataset, and who will not sign a vendor contract for that
size.

**Not for:** large labelling programmes that need managed workforces, contracts and service-level agreements;
workers who need to be paid in ringgit today (Sesen runs on testnet and has no cash-out yet).

## Market research and size

**Desk research** (every source opened on 2026-12-11, in the [market notes](../MARKET.md)): payout minimums and fees
of the platforms above; open projects that build or evaluate models for Malay and Indonesian, such as Mesolitica,
Malaya, SEA-LION, Sailor and SEACrowd, all of which need text a native speaker has judged.

**Research with potential users:** none yet. The pilot with students has not started
([pilot page](../research/PILOT.md)), and no outside requester has been asked.

- **TAM:** the global data labelling market, USD 2.61 billion in 2026 (Mordor Intelligence).
- **SAM:** Malay and Indonesian human judgments for language-model teams. No published figure gives the Malay share,
  and we have not invented one.
- **SOM:** not estimated. We will size it from the first outside requester batches (roadmap step 2): how many items a
  team buys and at what price per judgment.

## Competition and differentiation

Workers today use Prolific (not open to Malaysia), Clickworker and Appen Experts, all with payout minimums or held
payments. Amazon Mechanical Turk «permanently closed on September 30, 2026». Requesters use those platforms or managed
vendors.

Sesen differs in two ways a judge can check on the live site: each task is paid on its own with no minimum, and the
pay is locked to the worker before the work starts, with the payment hash shown on the task card and the proof wall.

Why now: Fiber lets a browser run its own node (fiber-js), so a worker can hold their own channel without installing
anything. Harder to copy: the published task sets and the dataset history per batch, once there are users. Today that
is not a moat; it is a plan.

## Product-market fit

Shown today: per-task payment works end to end on CKB testnet. Not shown: whether students will do the tasks and come
back, and whether requesters will pay. We will tell that it is becoming regular activity from three numbers per
campus invite code: workers who come back in a second week, tasks per returning worker, and requesters who fund a
second batch. The pilot survey asks, on a 1 to 5 scale, how easy it was to start and how much the worker trusts that
a passed task pays. Sesen pays no token incentive beyond the task pay.

## Validation and traction

No real-world testing with outside users yet: outside workers, none; outside requesters, none
([pilot page](../research/PILOT.md)).

Scripted runs on CKB testnet (2026-12-11, 2026-12-12 and 2026-12-14, workers named `smoke-…`, counted as automated): 116 of 116 passed tasks
paid on the first attempt; 22 of 22 not-passed tasks returned their lock; from «pass» to «Paid», median 1003 ms and
p95 2719 ms (n = 116); from the first click in an empty browser to the first paid task, median 115.0 s (n = 10)
([test results](../TEST-RESULTS.md)).

## User experience, onboarding and go-to-market

**Onboarding:** open the link, pick a short name, answer four quick questions while the browser node starts and the
channel is funded on chain; each step shows its testnet transaction. Then four unpaid practice items and the first
paid task. The interface is in Malay and English and was tested in Chromium at 1440 px and in WebKit on an iPhone 13
profile.

**Easy to use:** no wallet and no seed phrase to start; the task card says «Locked for you» with the amount before the
work, and a failed check says which rule failed.

**Reach:** campus first, through one student organiser per campus with an invite code (joins and paid tasks are
counted per code); requesters who share their own batch links; finished team batches published as open Malay
datasets that link back. Plan and conditions: [roadmap](../GTM-ROADMAP.md).

## Revenue model and sustainability

Sesen keeps a platform fee on every paid task, paid by the requester on top of the worker's pay: 10 % in config today
(`yuran_platform_peratus`), so 0.2 CKB on a 2 CKB task. A failed task returns pay and fee to the requester.

The main cost is starting a worker: the treasury sends 101 CKB that becomes the worker's channel balance, and the
platform locks 600 CKB of capacity in each channel. At today's testnet settings the fee from one worker covers that
start cost after 505 paid tasks (101 ÷ 0.2). Roadmap step 4 («first earnings become the reserve») removes the start
cost. Customer acquisition cost: not measured. No token incentives.

## Fiber use and system design

Fiber is the payment rail for every task. Payments of a few sen per task, with no minimum, are what card and bank
payouts cannot do; a hold invoice also lets the worker see the pay locked before working.

**Main flow.** (1) The worker's browser runs `@nervosnetwork/fiber-js` 0.10.1; its keys are made in the browser and
never sent to the server. (2) One CKB transaction funds the worker and opens a channel to the platform's `fnn` 0.10.1
node; the server signs only its own inputs. (3) For each task the server makes a preimage and keeps it; the worker's
node creates a hold invoice for its hash and the platform node pays it, so the pay is locked. (4) The answers go
through a published check: every item answered, a minimum time, hidden gold items right. Pass: the server releases
the preimage and the worker's node settles. Fail, abandon or expiry: the worker's node cancels and nothing moves.
(5) Withdraw closes the channel and pays the balance on chain to the worker's address.

**How the parts fit.** The API keeps a double-entry ledger; money leaves a task's lock only when the platform node
reports the payment `Success` or `Failed`. The node's JSON-RPC is reachable only inside the server's private network.
Details: [architecture](../ARCHITECTURE.md).

## Technical implementation and roadmap

**Stack:** React, Vite and TypeScript as an installable web app; Fastify and SQLite for the API; Docker on one server.
**CKB and Fiber tools:** `fnn` 0.10.1 (platform node), `@nervosnetwork/fiber-js` 0.10.1 (worker node in the browser),
CKB testnet RPC and explorer. Tests: 211 unit tests and 94 browser tests (Chromium and WebKit).

| Real on testnet | Simulated or not built |
|---|---|
| The platform Fiber node, a Fiber node in each worker’s browser, channels, hold invoices locked, settled and cancelled, payment hashes | Requester demo credit: a testnet grant, not a payment |
| Starting balance sent on chain; withdrawal by closing the channel | No conversion to ringgit or rupiah; no on-ramp or off-ramp |
| Automatic checks, batches, export | Requester money is held by the platform, and the platform is the only judge |
| Trials with outside users: none yet | Testnet coins have no value; testers are not paid real money |

**Next, in order:** a pilot with 10 to 15 students; one outside requester batch; pay in a stable asset (RUSD over a
UDT channel); mainnet with «first earnings become the reserve»; receiving while offline through a Fiber liquidity
service; Indonesian tasks; cash-out through a licensed partner. Each step depends on the one before
([roadmap](../GTM-ROADMAP.md)).

## Security, regulation and key risks

**Security.** The platform holds the preimage, so it decides pass or fail: this is not trustless escrow. Requester
money is held by the platform while a batch runs. One platform node is a single point of failure for payments. A
worker who loses browser data without the recovery file cannot claim the channel balance. Safeguards: worker keys
never leave the browser; the preimage is never sent before a pass (a test walks every route in every other state);
the node's RPC is not exposed; each worker has at most one task locked; seeds are limited per day and per address.

**Regulation** (sourced in [regulation notes](../REGULATION.md); not reviewed by a lawyer). In Malaysia digital
assets are not legal tender and some are prescribed as securities by a 2019 Order. In Indonesia payments must be made
in rupiah. Before paying real money we need expert advice on paying workers in a digital asset in Malaysia, a
licensed partner for cash-out, and data protection for a mainnet launch. Sesen stores a pseudonym and a node public
key per worker, not a name, phone number or ID number.

# Quest: Project submission

## Project pitch

Sesen pays students in Malaysia for one-minute Malay-language data tasks, one task at a time, over Fiber. The pay is
locked to the worker with a hold invoice before the task starts and settles in their own browser channel about a
second after the task passes. Language-model teams get native-speaker judgments without a vendor contract.

## Demo video

The YouTube link (Unlisted) goes in this field; the same 93-second film is [video/demo.mp4](../../video/demo.mp4) in
the repository. It follows one worker journey on the live site on CKB testnet: the browser starts its own Fiber node
and Sesen funds a channel to it; a task is locked with a hold invoice, with the amount and payment hash on the card;
the check passes and the worker's node settles the invoice (1750 ms after the check in the filmed run; the median
over 116 live tasks is 1003 ms); a failed check cancels the lock and nothing moves; the requester workspace; the proof wall. Mocked: the requester's credit is a testnet demo
grant, not a payment. Testnet CKB has no value.

## Hosted demo (or interface) and testing instructions

<https://sesen.sasateguh.com> on CKB testnet. No wallet and no sign-up; about five minutes.

Judge code: `D3AEWM`. Type it under «Invite code» on the first screen. The code keeps public traffic from using up the
daily testnet funding before you arrive.

1. Choose «Try as a worker», pick a short name and answer four questions. Your browser starts its own Fiber node and
   Sesen funds a channel to it; each step links its testnet transaction.
2. Do one paid task: the card says «Locked for you» before you start, then «Paid» with the time in milliseconds.
   Then choose «Show me a failed check»: the lock is cancelled and nothing moves.
3. Open the proof wall, <https://sesen.sasateguh.com/live>: it lists the latest payments with their hashes and lock
   and settle times, totals for all of them, and the transactions that funded the latest channels.

Requester side: «I need data» on the landing page opens a workspace with demo credit, batches, a board and export.
The browser node needs WASM and cross-origin isolation; it was tested in Chromium and in WebKit on an iPhone 13
profile, not on every phone.

## What works now and what comes next

**Works today on CKB testnet:** a worker starts with no wallet, gets a funded channel to their own browser node, does
paid tasks locked by hold invoices, sees failed checks cancel the lock, and withdraws by closing the channel.
Requesters fund batches with demo credit or a Fiber invoice, watch a board and export results. The proof wall lists
the latest payments with their hashes and totals for all of them.

**Mocked or incomplete:** requester demo credit is a testnet grant; no cash-out to ringgit; the platform is the only
judge and holds requester money; no stable-asset pay.

**Next:** a pilot with 10 to 15 students, one outside requester batch, then pay in RUSD and mainnet with «first
earnings become the reserve» ([roadmap](../GTM-ROADMAP.md)). Findings from user testing since the project details
quest: none, because there has been no outside user yet.
