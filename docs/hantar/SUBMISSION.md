# Submission texts

The answers for **Show Me the Use Case: Fiber Network Product Hackathon** on CKBoost, one `##` section per field, in
the order the two quests list them (campaign page read on 2026-12-12): «Share your project details» (15 fields) and
«Project submission» (4 fields). Every number comes from [test results](https://sesen.sasateguh.com/evidence/test-results.html), a sourced document on the
[evidence pages](https://sesen.sasateguh.com/evidence/), or `config/sesen.json`. `tests/submission.test.ts` checks the field order, the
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

Two people, Malaysia:

- Aiman Malib: product, the Fiber integration and the tests. I am a student myself, the same group Sesen is built for.
- Nur Arifah Hana: runs the pilot. She is a semester-2 student at Innovative University College (IUC). She set up her
  own wallet on her phone, did paid tasks, reported what confused her, and brought in the first family testers.

Sesen is a new product, built for this hackathon. The first commit is from 7 December 2026. Sasa Teguh
(https://sasateguh.com) is my company and only lends the domain.

The gap is real: we still need testers outside our own circle, and no requester has replied yet.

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

Sources: [market notes](https://sesen.sasateguh.com/evidence/market.html).

## Value proposition

For workers: the pay for a task is locked to you before you start. You see the amount, and it lands in your own
channel about a second after the check passes. There is no minimum payout, so even a 30 sen task is worth doing. If
the work fails, the card says which rule failed.

For requesters: you pay only for tasks that pass. A failed task gives back its pay and its fee. You can start with
eight sentences, see the cost before you launch, and download every vote with the majority answer and the agreement
for each sentence. There is no contract to sign.

## Target audience

**Workers:** university students in Malaysia, on their phones, without crypto, who want to know the pay exists before
they start and want it without a minimum.

**Requesters:** small language-model teams, ML teams and researchers who need 100 to 5,000 Malay judgments, including
mixed Malay-English, to evaluate a model or build a small dataset, and who will not sign a vendor contract for that
size.

**Not for:** large labelling programmes that need managed workforces, contracts and service-level agreements;
workers who need to be paid in ringgit today (Sesen runs on testnet and has no cash-out yet).

## Market research and size

Five teams publish Malay language models or Malay data today: the ILMU and MalayMMLU team at YTL, the SEA-LION team
in Singapore, Mesolitica, the Sailor team at Sea and SEACrowd. None is a customer; three have my email from 16
December and none has replied. What they pay elsewhere for one human judgement, from public pricing pages opened on 17
December 2026: Prolific charges a participant floor of USD 8 an hour plus a 42.8% fee, and does not take participants
from Malaysia. Amazon Bedrock charges USD 0.21 per completed human evaluation task before the workers are paid. The same
batch of 2,000 items with three judgements each costs about RM1,786 on Prolific at its floor, RM5,254 in Bedrock
charges alone, and RM495 on Sesen at my working price of 33 sen a task (not yet paid by anyone). Paying the worker is
the other half. Clickworker holds pay until €10, Prolific until £6 or USD 6, and a Malaysian bank payout on CHIP costs
RM1.00, three times a task. On Sesen I read the Fiber fee of all 197 paid tasks from the platform node: 0 for each
one on CKB testnet (8 to 17 December 2026), because each worker is paid over their own direct channel.

Year one, counted from the bottom, with the assumptions named: 2 of the 5 run paid batches (assumption), 4 batches each
(assumption), RM495 a batch. That is RM3,960 through the platform, RM360 to Sesen and 12,000 paid tasks. It is small. It
grows with the number of buyers, not the price: each extra team adds RM1,980 a year. Details and every source:
https://sesen.sasateguh.com/evidence/market.html

Workers are not the limit. The Ministry of Higher Education counts 1,367,929 students in Malaysian higher education in
2025, 710,395 of them at bachelor's level (Statistik Pendidikan Tinggi 2025, Table 1.1:
https://mohe.gov.my/en/download/statistics/2025-1-1/1851-bab-1-makro-2025-pdf/file). One batch is 37.5 hours of work.

Why now. Amazon Mechanical Turk "permanently closed on September 30, 2026", and Prolific is not open to Malaysia. A
team that needs Malay judgements has fewer places to go than a year ago.

Wider, from published datasets: Hugging Face has 2,658 datasets tagged Malay or Indonesian (16 December 2026). If one in
ten stands for a team buying two batches a year, Malay and Indonesian come to about RM260,000 a year. I start with Malay
because I can reach both sides myself. A new language needs new task files and an interface text file; the payment
side stays the same.

The global data labelling market is USD 2.61 billion in 2026 (Mordor Intelligence).

## Competition and differentiation

Workers today use Clickworker and Appen Experts. Prolific is not open to Malaysia, and Amazon Mechanical Turk
«permanently closed on September 30, 2026». The platforms that remain hold small earnings: Clickworker until €10,
Appen until a payment is worth more than its fees. Requesters use those platforms or managed vendors with contracts.

Sesen differs in two ways a judge can check on the live site. Each task is paid on its own, with no minimum. And the
pay is locked to the worker before the work starts: the worker's own node creates a hold invoice, the platform pays
it, and the payment hash shows on the task card and on the proof wall. Paying after approval is a different promise.
On Sesen the worker sees the money waiting before doing anything, and a published automatic check decides, so nobody
waits on a person.

Why now: Amazon's crowd-work platform has just closed, and Fiber lets a browser run its own node (fiber-js), so a
student can hold a channel without installing a wallet.

Hard to copy: not yet. The code can be copied. What builds up with use is the record per batch and workers with a
track record on hidden gold items. Today that is a plan, not a moat.

## Product-market fit

Shown today: per-task pay works end to end on CKB testnet. In scripted runs on 11, 12 and 14 December 2026, 116 of 116
passed tasks were paid on the first attempt.

Not shown yet: that students come back. 5 people outside the team have each finished a paid task (count of 16 December
2026, 17:18 UTC). 3 of them are my family, so this tests the setup more than the demand.

Not shown yet: that a requester will pay. Three teams have my email and none has replied. The price I want to test is
33 sen for a one-minute task: 30 sen to the worker, 3 sen to Sesen. At 40 tasks an hour the worker earns RM12, above
Malaysia's minimum wage of RM8.72.

Why I think it fits: a student will not start a 30 sen task when the money sits behind a €10 minimum, and a small team
will not sign a vendor contract for a test set of 2,000 sentences. Paying each task on its own fixes both.

I will know it is turning into a habit from three numbers per campus invite code: workers who return in a second week,
paid tasks per returning worker, and requesters who fund a second batch. There is no token and no reward beyond the
task pay, so none of that activity is bought.

## Validation and traction

Outside use so far is small, and most of it is close to home. I count strictly: worker accounts from one network
address count as one person, unless we know who they are. Hana, who is in the team, is not counted.

Workers. On 15 December 2026 I shared the pilot link in a test exchange with another hackathon team; on 16 December
Hana and I asked family. Count from the live database on 16 December 2026 at 17:18 UTC: 21 worker accounts joined
with a pilot code. 5 people outside the team finished a paid task: 2 from the test exchange (2 network addresses) and
3 family members on my home Wi-Fi. They did 6 paid tasks, with a median of 522 ms from check to «Paid»
(https://sesen.sasateguh.com/evidence/pilot.html). 11 accounts came from one other address within an hour and none was
paid. They look like a script, so I do not count them.

Survey: 3 answers. The one from outside my family gave 4 of 5 for easy to start, 4 for trust in the payment, 4 for
using it again and 3 for understanding «locked for you». The two family answers are 5 of 5 on everything, so I read
nothing into them. Hana told me the 4 setup questions were not clear to her at first.

Requesters. On 16 December 2026 I emailed three teams that build Malay language models or collect Southeast Asian
language data: the team behind ILMU at YTL, the SEA-LION team in Singapore, and SEACrowd. I offered each one a free
batch of about 50 items. None has replied yet. The first thing I want to test with them is the price, 33 sen for a
one-minute task.

What I could test alone, I tested on CKB testnet. Scripted workers are named `smoke-…` and are never counted as people.
116 of 116 passed tasks were paid on the first try. 22 of 22 failed tasks returned their lock. From «pass» to «Paid»
the median was 1003 ms and p95 2719 ms (n = 116, runs on 11, 12 and 14 December 2026). From an empty browser to the
first paid task the median was 115.0 s (n = 10). In WebKit on an iPhone 13 profile, run from machines outside my
server, 11 of 12 runs passed, and the one failure has no named cause yet. Live count on 16 December 2026 at 17:19 UTC:
180 paid tasks, 173 of them scripted.

Runs, dates and transaction hashes: https://sesen.sasateguh.com/evidence/test-results.html

## User experience, onboarding and go-to-market

**Onboarding:** open the link, pick a short name, answer four quick questions while the browser node starts and the
channel is funded on chain; each step shows its testnet transaction. Then four unpaid practice items and the first
paid task. The interface is in Malay and English and was tested in Chromium at 1440 px and in WebKit on an iPhone 13
profile.

**Easy to use:** no wallet and no seed phrase to start; the task card says «Locked for you» with the amount before the
work, and a failed check says which rule failed.

**Reach:** campus first, through one student organiser per campus with an invite code (joins and paid tasks are
counted per code); requesters who share their own batch links; finished team batches published as open Malay
datasets that link back. Plan and conditions: [roadmap](https://sesen.sasateguh.com/evidence/gtm-roadmap.html).

## Revenue model and sustainability

Sesen keeps a 10% platform fee on every paid task. The requester pays it on top of the worker's pay. A failed task
returns pay and fee to the requester.

Working price for mainnet: 30 sen to the worker for a one-minute task and 3 sen to Sesen. A task holds five
judgments, and one of them is a hidden check. So an evaluation batch of 2,000 items with three judgments each is
1,500 tasks: RM495 from the requester, RM450 to workers, RM45 to Sesen.

Cost to start a worker: one on-chain transaction and 101 CKB that becomes the worker's channel balance, about 55 sen
at the CKB price on 16 December 2026 (CoinGecko). The fee on 19 paid tasks covers it. A channel for 100 tasks needs
about RM30 of Sesen's money parked in it, and what is not paid out comes back when the channel closes. A paid task has
no on-chain fee.

Fixed cost: one 4 GB server, about RM100 a month (USD 24 at DigitalOcean). The fee on about 3,340 paid tasks covers
it, a little over two batches a month.

My first-year target, 30,000 tasks, brings RM900 in fees against about RM1,200 for the server, so 10% is too low at
that size. At 20% the same tasks bring RM1,800. The requester then pays 36 sen a task, about USD 3.45 an hour, against
Prolific's floor of USD 11.42. I will test both prices. Neither pays a salary in year one. No token incentives.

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
Details: [architecture](https://sesen.sasateguh.com/evidence/architecture.html).

## Technical implementation and roadmap

Stack: React, Vite and TypeScript as an installable web app; Fastify and SQLite for the API; Docker on one server. CKB
and Fiber tools: `fnn` 0.10.1 (platform node), `@nervosnetwork/fiber-js` 0.10.1 (worker node, WASM in the browser),
CKB testnet RPC and explorer. Tests: 333 unit tests and 126 browser tests (Chromium and WebKit), counted on
2026-12-16. Twenty-nine decision records say why each choice was made.

How a worker gets a channel: fiber-js builds the funding transaction with `openChannelWithExternalFunding`, the server
signs only the seed wallet's inputs, and the browser node broadcasts it. One transaction seeds the worker and opens
the channel. The worker's keys never leave the device.

Three things I learned on Fiber that may save the next team time:

1. When `fnn` 0.10.1 adds its side of a channel's funding it reads the genesis block (2.3 MB) and gives up after about ten seconds. From my server testnet.ckb.dev took 7 to more than 60 seconds for that block; testnet.ckbapp.dev took 0.8 to 3.6. That one setting decided whether funding worked.
2. A browser node that only receives over one private channel does not need the network graph. With graph sync on, setup stalled in WebKit; with it off, it passed.
3. Money should follow the node, not the app. Sesen moves a task's lock only when the platform node reports the payment Success or Failed, and a script compares the ledger with the node.

| Real on testnet | Simulated or not built |
|---|---|
| The platform Fiber node, a Fiber node in each worker’s browser, channels, hold invoices locked, settled and cancelled, payment hashes | Requester demo credit: a testnet grant, not a payment |
| Starting balance sent on chain; withdrawal by closing the channel | No conversion to ringgit or rupiah; no on-ramp or off-ramp |
| Automatic checks, batches, export | Requester money is held by the platform, and the platform is the only judge |
| Pilot with outside testers: started 15 Dec 2026, counts on the pilot page | Testnet coins have no value; testers are not paid real money |

Next, in order. The first three each have a pass condition; none is met yet.

1. Student pilot: at least 10 people outside the team each finish a paid task, with 300 judgments and 5 short interviews.
2. Requester: one batch funded by an outside team that agrees in writing to 33 sen a task.
3. Stable asset over a UDT channel: the scripted live run passes with task pay in SUSD, a testnet asset.

Then mainnet with «first earnings become the reserve»; receiving while offline through a Fiber liquidity service;
Indonesian tasks; cash-out through a licensed partner. Each step depends on the one before
(https://sesen.sasateguh.com/evidence/gtm-roadmap.html).

## Security, regulation and key risks

**Security.** The platform holds the preimage, so it decides pass or fail: this is not trustless escrow. Requester
money is held by the platform while a batch runs. One platform node is a single point of failure for payments. A
worker who loses browser data without the recovery file cannot claim the channel balance. Safeguards: worker keys
never leave the browser; the preimage is never sent before a pass (a test walks every route in every other state);
the node's RPC is not exposed; each worker has at most one task locked; seeds are limited per day and per address.

**Regulation** (sourced in [regulation notes](https://sesen.sasateguh.com/evidence/regulation.html); not reviewed by a lawyer). In Malaysia digital
assets are not legal tender and some are prescribed as securities by a 2019 Order. In Indonesia payments must be made
in rupiah. Before paying real money we need expert advice on paying workers in a digital asset in Malaysia, a
licensed partner for cash-out, and data protection for a mainnet launch. Sesen stores a pseudonym and a node public
key per worker, not a name, phone number or ID number.

# Quest: Project submission

## Project pitch

Sesen pays students in Malaysia for one-minute Malay-language data tasks, one task at a time, over Fiber. The pay is
locked to the worker with a hold invoice before the task starts and settles in their own browser channel about a
second after the task passes, with no wallet to install and no payout minimum. Language-model teams get native-speaker
judgments without a vendor contract.

## Demo video

The film: https://youtu.be/Ld5RXmeIQ_s (Unlisted). It shows one
recorded run on the live site on CKB testnet (WebKit, iPhone 13 profile, 15 December 2026) with the clock on screen:
first tap in an empty browser to «PAID» in 1 min 49.6 s; parts shown faster are labelled. The browser starts a
Fiber node; one transaction funds its channel (testnet explorer shown); a 2 CKB task is locked with a hold invoice
before work starts; five judgments; the check passes and the invoice settles 1100 ms later in this run (median over 116
scripted tasks on 11, 12 and 14 December: 1003 ms). Our node's get_payment says Success. A failed check cancels the
lock and nothing moves. A requester pastes eight sentences, launches a batch, two scripted workers finish it, and
the results file is downloaded, with no votes in it because scripted answers are left out. The last card says what is mocked: requester credit is a testnet demo grant;
testnet CKB has no value; no cash-out to ringgit. It was recorded before the pilot link was shared, so one caption
says «no outside users yet»; the pilot count is under «Validation and traction».

## Hosted demo (or interface) and testing instructions

https://sesen.sasateguh.com on CKB testnet. No wallet and no sign-up. About eight minutes.

Judge code: `D3AEWM`. Type it under «Invite code» on the first screen. The code keeps public traffic from using up the
daily testnet funding before you arrive.

1. Choose «Try as a worker», pick a short name and answer four questions. Your browser starts its own Fiber node and
   Sesen funds a channel to it. This waits for one CKB block, usually one to two minutes.
2. After four practice items, do one paid task. It asks you to tap every English word in a Malay sentence, so no
   Malay is needed. The card says «Locked for you» before you start, then «Paid» with the time in
   milliseconds. Then choose «Show me a failed check»: the lock is cancelled and nothing moves.
3. Open the proof wall, https://sesen.sasateguh.com/live, and find your payment hash.
4. Requester side, in the same browser: «I need data», open a workspace, add testnet credit, press «Load sample
   sentences», then «Launch». Open the batch link as a worker and do its two tasks. Your answers appear in the results
   table and in the download.

Setup starts again by itself when a step stalls. The browser node was tested in Chromium and WebKit (iPhone 13
profile), not on every phone.

Evidence (test results with transaction hashes, market notes, real versus simulated):
https://sesen.sasateguh.com/evidence/

Code: private repository aimanmalib/sesen. Send your GitHub username to my Telegram (handle in my registration); I add
you within a day.

## What works now and what comes next

Works today on CKB testnet. A worker with no wallet gets a funded channel to a Fiber node in their own browser, does
tasks whose pay is locked by a hold invoice before the work, sees a failed check cancel the lock, and withdraws by
closing the channel. A requester funds a workspace with a Fiber invoice or demo credit, launches a batch, watches the
board, downloads the results and withdraws unused balance over Fiber. The proof wall lists the latest payments with
their hashes.

Numbers. In scripted runs on 11, 12 and 14 December 2026, 116 of 116 passed tasks paid on the first attempt. From
«pass» to «Paid», median 1003 ms (n = 116). From the first click in an empty browser to the first «Paid», median 115.0
s (n = 10). Outside the team, 5 people had a paid task by 16 December; 3 of them are my family. Evidence pages with the test results and their sources
(https://sesen.sasateguh.com/evidence/).

Mocked or incomplete. Demo credit is a testnet grant. Pay is in testnet CKB, which moves in price and has no value
here. There is no cash-out to ringgit. The platform is the only judge of a task and holds requester money while a
batch runs. There is one platform node. In the film the downloaded results file is empty: the two workers were
scripts, and scripted answers are kept out of the data on purpose.

What broke this week and what I changed. On 16 December, after eight days up, the platform node ran out of memory and
had no connections for seven minutes. Hana was testing at that moment: setup got stuck, and one task expired before
its pay could be locked. The node now has twice the memory, and a script checks it every ten minutes and restarts it
when it is close to its limit. Setup now names each step with the time left and starts again by itself when a step
stalls. A comment from an outside tester led to two more changes: the card says before the tap that the first task of
each kind starts with unpaid practice, and the paid screen offers the failed check directly. The same tester ran out
of the five minutes on a first try and was told «you left the task», which was wrong. The app now says that the time
ran out, and warns when one minute is left.

Next I need people more than code. A pilot with 10 to 15 students on one campus. One batch for an outside requester,
to test the 33 sen price. Then pay in a stable asset over a UDT channel, and mainnet with «first earnings become the
reserve».
