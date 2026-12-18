# Changelog

All notable changes to Sesen. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions
follow [Semantic Versioning](https://semver.org/). Everything runs on CKB testnet. Measurements for each change are in
[docs/TEST-RESULTS.md](docs/TEST-RESULTS.md); decisions in [docs/decisions/](docs/decisions/).

## [Unreleased]

## [0.3.0] - 2026-12-18

The build judged at the close of the event. Search indexing is allowed from this release: `pelancaran_awam` is `true`, so
the `X-Robots-Tag: noindex` header is no longer sent.

### Added

- `GET /api/health` reports Sesen's own Fiber node (`node`: reachable, version, channels, peers, time of the reading,
  asked at most once per `pantau.nod_status_cache_s`), and the evidence index shows it as «Platform node now»;
  `scripts/node-kill-test.sh` kills the node during scripted payments and reconciles after each run
  ([ADR 0036](docs/decisions/0036-node-status-and-kill-test.md)). First result: 2 of 3 runs passed (TEST-RESULTS
  «Node kill test»).
- The batch form opens on the kind this browser already practised, else on `peminta.templat_lalai` («English words»),
  and lists it first ([ADR 0034](docs/decisions/0034-default-batch-template.md)).
- A batch kept for people: `batch-cli.js people` creates and launches a small batch of sample sentences that the
  scripted live check never takes and that people are served first; `batch-cli.js pause|resume|end` changes any
  batch's status ([ADR 0032](docs/decisions/0032-batch-kept-for-people.md)).
- The requester loop on screen: «Load 8 sample sentences» on the new-batch form (the template's own sentences, one
  worker per item, both from config), a worker link per batch with a copy button (`/work?batch=<id>&kind=<kind>`; the
  worker page keeps it through setup), and «Show answers», a table of each item with its answers, majority and
  agreement. Votes from the scripted live check are marked there and stay out of the file. «1 worker», not
  «1 workers». The judge guide has a fifth step on `/request`
  ([ADR 0031](docs/decisions/0031-requester-loop-screens.md)).
- `scripts/asap-peminta.mjs`, a live smoke of the requester loop (sample sentences, Launch, worker link, the batch's
  tasks, answers table, download); the worker steps it shares with `scripts/asap-hidup.mjs` live in
  `scripts/asap-worker.mjs`. First run on the live site from outside the host: 8 of 8 answered
  ([TEST-RESULTS](docs/TEST-RESULTS.md)).

### Changed

- Demo film, fourth cut (161 s): adds the requester results page and the pilot page from the live site on
  17 December 2026; the closing caption no longer says there are no outside users. Captions rebuilt for the new timing
  (TEST-RESULTS «demo film, fourth cut»).

### Fixed

- A worker's page waiting for a settle now dials Sesen's node again when the link is gone; before, a node restart
  between the answers and the settle left the page at «The release is taking longer than usual» (found by the node
  kill test, run 3).
- On a phone each step of setup, practice, the tasks and the requester workspace opens with its title at the top of the
  screen instead of cut off; the setup text is two sentences with the rest under «More», and the channel reserve sentence stays on the funding
  step itself; `/live` shows ten payments and
  ten funding transactions with a «Show more» button (new config key `dinding.papar_baris`)
  ([ADR 0033](docs/decisions/0033-phone-steps-and-short-wall.md)).
- A batch now finishes: when fewer than four sentences are left, the last task carries the sentences left at the
  same share of the pay, so 3 × 1 and 10 × 1 batches are judged in full and the charge stays within the cost shown
  before launch. `POST /api/tasks` takes an optional `batch` id from a requester's batch link and serves that batch
  first ([ADR 0030](docs/decisions/0030-short-last-task-and-batch-link.md)).
- Sesen's node is restarted once a day at a quiet hour, and only when no task is in progress; the 10-minute watch
  also waits for tasks before a memory restart ([ADR 0029](docs/decisions/0029-quiet-node-restart.md)).
- Setup and the wallet now say that part of the worker's channel funding stays in the channel as its reserve, belongs
  to the worker and comes back with the balance on withdraw (new config key `rizab_saluran_ckb`). After a wrong check
  sentence the task card says why the sentence is not shown and gives a reading tip for the task's kind. Both are
  outside testers' findings ([PILOT.md](docs/research/PILOT.md#tester-findings)).

- A task whose five minutes ran out is no longer reported as «you left the task»: the server records a task given back
  after its deadline as expired (timeout), the screen says the time ran out, and the task card warns when
  `amaran_masa_tugasan_s` (60) seconds are left. The invoice is still cancelled in the browser (an outside tester's
  finding, [PILOT.md](docs/research/PILOT.md#tester-findings)).

- Worker setup no longer refuses judges or a pilot group on one shared network after they typed everything: a worker
  with an invite code is not held to the per-network limit (the daily limit and the code's uses still are), and the
  first screen of `/work` says before the name and the quiz when setup is paused, the day is full, or the network is
  busy without a code ([ADR 0021](docs/decisions/0021-seed-limits-for-judging.md), amended). `invite-cli.js add`
  adds uses to an existing code.

- Sesen's node: a node watch (`scripts/node-watch.sh`, every 10 minutes) restarts it when its memory is near its
  limit, when it does not answer, or when it has no peers twice in a row; its limit is now 2 GiB. On 16 Dec it filled
  1 GiB after 8 days and dropped every peer while it still looked healthy.

- A paid task no longer stops at once after the phone's screen slept: the worker's node connects to Sesen's node again
  before a task is asked for ([ADR 0028](docs/decisions/0028-reconnect-before-a-task.md)).
- Worker setup no longer sits on «Waiting» without a word when the in-browser node cannot load or start: the panel says
  so with the browser's own reason, retries with a new node, and asks for smaller buffers on phones short of memory
  ([ADR 0027](docs/decisions/0027-node-start-failures.md)). The node file is sent compressed (16.7 MB → about 6–8 MB).

### Added

- Two changes from a pilot tester's comment: the task card says before «Start a paid task» that the first task of a
  kind starts with unpaid practice items, and the paid screen offers «Show me a failed check» directly
  ([PILOT.md](docs/research/PILOT.md#tester-findings)).

- Worker setup says which step runs and about how long is left, from typical step times measured on testnet
  (`onboarding.langkah_s`). A failed or stalled step starts setup again by itself, with the count shown and a
  «Try now» button, instead of asking the worker to reload the page ([ADR 0025](docs/decisions/0025-setup-clock-and-retries.md)).

- Evidence pages for judges at `/evidence/`: the nine judging criteria mapped to exact pages, and the test results,
  market, architecture, real and simulated split, go-to-market, regulation and pilot documents as web pages, plus the
  deck and the film. Generated from the documents by `scripts/build-evidence.mjs`; the README has the same table.
- Landing page: a row of measured results in the hero (116 of 116 paid, median 1003 ms, median 115 s to the first
  paid task), the film embedded from the evidence pages, a section for requesters with one evaluation batch priced
  from config (the mainnet working price, marked as an assumption), and five questions workers ask, in both
  languages. The invite screen says where a judge finds the judge code.
- Link check `scripts/check-links.mjs`: opens every link in the submission texts, README, deck and evidence pages and
  fails when the expected document does not come back. The app answers 200 for unknown paths, so a status code alone is
  not accepted. Rules in `config/links.json`.

- Code map at `/evidence/code.html`: the tracked files, the lines of every module, every test by name and the latest
  decisions, without source code, for a reader who has no repository access (ADR 0023).
- Roadmap: one pass condition for each of the first three steps, in the roadmap document and the submission text.
- Landing page: the card in the hero replays the latest paid task from `/api/live` (amount, payment hash, settle time) and
  says when it was a scripted run. The labelled example is kept for when there is no payment to show (ADR 0024).
- Daily check `scripts/daily-check.mjs`: balances, seeds used and one live smoke, exit 1 with a sentence per problem.

### Changed

- On phones the landing page shows «Try as a worker» and «I need data» before the product card, the judge guide row is
  44 px high, and the card says in one sentence what «Locked for you» means ([ADR 0026](docs/decisions/0026-first-screen-on-phones.md)).

- Pilot count of 2026-12-16 06:13 UTC: 4 worker accounts joined from 3 network addresses, 3 finished a paid task (2
  people when accounts from one address are counted once), 15 judgments, 1 survey answer
  ([PILOT.md](docs/research/PILOT.md#daily-count)).

- The judge guide starts as one row on laptops too, so the headline, main button and product card are on the first screen
  at 1440 x 900 (ADR 0024).

### Fixed

- An automatic setup retry could start while the stalled run was still inside a node call; when that call ended late,
  the old run could drop the new run's channel, ask for a second seed and overwrite the setup panel. A replaced run now
  stops at its next step, sends nothing more, and drops only a channel it opened itself (ADR 0025).
- A task whose worker closed the tab kept the requester's money locked in the ledger for good, because only the worker's
  page asked the node about the payment. The server now asks by itself until the node has an answer, and the proof wall
  no longer counts a lock as cancelled before the refund ([ADR 0022](docs/decisions/0022-locks-left-behind.md)).
- The stated time limit of a lock left behind (at least 16 hours) was wrong; the texts now give the measured range.
- The setup screen says why setup can stall: a slow public CKB testnet server.

### Changed

- README, contributing guide and deck say how the test gate really runs: on a remote machine, started by hand. They
  said «on every push», which stopped being true on 2026-12-14 when the GitHub Actions workflow was switched off.
- Pilot opened to outside testers on 2026-12-15: the pilot page has the count from `scripts/pilot-metrics.sh` (2 worker
  accounts from one network address, perhaps one person, 2 paid tasks, 1 survey answer at 19:03 UTC), a «Pilot targets» table, and the real/simulated row, README, market and
  roadmap notes, deck and submission texts no longer say there are no outside users.
- Submission texts: six answers rewritten (team, market, competition, validation, technical roadmap, what works
  now) with sources opened again on 2026-12-15 and the pilot count from `scripts/pilot-metrics.sh`; those six are
  capped at 460 words. `docs/hantar/SUBMISSION-NOLINKS.md` is the same text without evidence-page links, generated by
  `scripts/submission-nolinks.mjs`, for use if an evidence page does not answer on submission day.
- Market notes: Hugging Face dataset counts taken again on 2026-12-15 (838 Malay, 2,358 Indonesian).
- Testnet funding limits raised for the judging period: 120 new workers a day (was 40) and 12 per network (was 4).
  Invite codes stay on; the seed wallet was topped up to match the treasury (ADR 0021).
- Demo film, third cut (158 s): one recorded run on the live site with the clock on screen, from the first tap to
  «PAID» (parts shown faster are labelled), the funding transaction on the testnet explorer, the platform node's
  `get_payment` record for the paid and the cancelled invoice, and a requester's batch from paste to results file.
  Recorded by `scripts/capture-film.mjs`, cut by `scripts/film-clips.py` from `video/clips.json`.
- Buttons use the site's font and no raised border in WebKit; the browser floor check now refuses a control in the
  browser's own font.
- Start click to first «Paid» in a fresh browser is measured on six more live runs (n = 10, median 115.0 s,
  max 162.4 s; two Chromium runs took longer than 150 s).
- Pilot page checked again on 2026-12-14: still no outside users.
- Submission texts: nine fields rewritten with measured values only, every link absolute and pointing at the
  evidence pages; the market notes gain a sizing section with five sources opened on 2026-12-14 and the working
  price marked as an assumption. The suite is counted once (244 Vitest, 94 Playwright) and quoted the same way
  everywhere; 116 of 116 carries the dates of its scripted runs.

### Fixed

- The task card showed the raw key `task.state.practice` as its title during practice; it now has a title in both languages.
- Browser floor checks wait until the proof wall's first data has arrived before they measure, so leaving the
  page no longer cancels its data or font requests (one gate failure in WebKit on `/live`).
- Screenshots of the proof wall in the demo video, the deck and the README images are captured again from the live
  site and show its current heading «Payments, as they happened». The film is rendered again with the same narration.
- The deck's proof wall caption says the wall shows a square for each of the latest locks, cancelled ones hatched,
  instead of one square per paid task.

## [0.2.0] - 2026-12-12

The judge package: video, deck and the submission texts, deployed to the live site.

### Fixed

- The proof wall and the landing page's proof section no longer say they list every payment: `/api/live` returns
  the newest `dinding.bayaran_maks`, so both now show «Showing the latest N of M locked tasks» when the list is cut
  ([ADR 0018](docs/decisions/0018-proof-wall-shown-count.md)).
- The submission text, the real/simulated table row, the empty proof wall message, the wallet step of the guide and
  the deck caption no longer say every payment is listed; `tests/proof-wall-claims.test.ts` guards them. The worker
  wallet's history length moved from code to `dompet.bayaran_maks` in `config/sesen.json`.
- The demo video's proof scene is voiced again: «A public proof wall lists the latest payments.» Captions and
  `video/demo.vtt` follow, and the claim test now covers the video files.
- Browser floor checks wait for web fonts before they measure, so a slow font no longer turns into a cancelled
  request on the next page (`e2e/fonts.spec.ts`).

### Added

- Submission texts (`docs/hantar/SUBMISSION.md`): the answer to each official field of the submission form, with the
  real and simulated table; `tests/submission.test.ts` keeps the word ranges, links and field order.
- WebVTT captions for the demo video (`video/demo.vtt`), timed from the narration by `scripts/video-captions.py`.
- Demo video (`video/demo.mp4`, 93 s, 1080p, English captions): built from `video/index.tmpl` with the product's tokens,
  live-site captures and the task card from a live run; sources and licences in `video/assets/README.md`.
- `scripts/capture-video.mjs --desktop-scale 2`: desktop captures at twice the pixel density for the film.
- Judge deck (`docs/deck.pdf`): twelve slides (cover, the nine judging criteria, go-to-market and links), built from
  `deck/kandungan.json` with the product's own colours and fonts; every number on a slide comes from a document in the
  repository.
- `scripts/deck-images.py`: places live-site captures in a phone frame (two phones, dark and light) or a browser frame,
  so the deck's landscape image box shows a portrait phone screen at a readable size.

### Changed

- README: the judge guide is now «Judging quick start», and the top line links the video with its length and the
  deck PDF.

## [0.1.0] - 2026-12-12

First tagged release, built during Show Me the Use Case: Fiber Network Product Hackathon (first commit `7911ac1`,
2026-12-07).

### Added

- README with the judge guide, where each Fiber call lives in the code, tests and limits; a test keeps the code links
  and images in the README pointing at real lines and files. Contributing guide, code of conduct, security policy,
  issue and pull request templates, and a CI workflow that runs the test gate on every push.
- Documents for judges: architecture, runbook, real and simulated, market, regulation, go to market and roadmap
  (2026-12-11), and a link check for the sourced documents.
- Live measurements on testnet: start to first payment (n = 4), release time and payment reliability (n = 116), and
  a read-only check of every decided task against the ledger and the node's own payment record (2026-12-11).
- Requester withdrawal: unused Fiber-funded money goes back by paying an invoice from the requester's own node
  (2026-12-09, ADR 0016).
- Direct channel funding: the seed wallet funds the worker's channel in one transaction, with a fallback to a
  separate starting balance (2026-12-09, ADR 0015).
- Pilot mode: consent for pilot invite codes, a five-question survey, pilot metrics from the database, and rollback
  across schema changes (2026-12-09, ADR 0014).
- Proof wall `/live`, How it works, Real and simulated, the judge guide and the admin screen behind basic auth with a
  pause switch (2026-12-09, ADR 0011).
- Requester workspaces: secret link, demo credit, funding by Fiber invoice, batches from a template with a cost
  preview, board, and JSONL and CSV export (2026-12-09, ADR 0010).
- Worker wallet: channel balance from the worker's node, payment history, withdraw by closing the channel, recovery
  file; task kinds T1 (translation) and T3 (intent) with a practice quiz per kind (2026-12-08, ADR 0009).
- Paid task card: the pay is locked with a hold invoice before work starts, five judgments, then paid or nothing moved;
  T2 (code-switching) template and team batch (2026-12-08, ADR 0008).
- Worker onboarding at level L1: a Fiber node in the browser (fiber-js 0.10.1), a starting balance on chain, its own
  channel to the platform node, an eligibility quiz and invite codes (2026-12-08, ADR 0007).
- API core: SQLite schema, double-entry ledger, task states, the automatic check, funds reserved before each hold
  invoice is paid (2026-12-08, ADR 0005 and 0006).
- P0 test on testnet that chose level L1 in Chromium and WebKit (2026-12-08, ADR 0002 and 0004).
- Platform Fiber node (`fnn` 0.10.1 release binary, pinned by sha256), container images, deploy with rollback
  (2026-12-08, ADR 0003).
- Bilingual landing page (Malay and English), installable web app, browser floor tests and the test gate
  (2026-12-07, ADR 0001).

### Fixed

- `HEAD` on client routes answered 404 while `GET` answered 200 (2026-12-11).
- The eligibility quiz jumped down on phones while the setup steps grew, so taps were lost; it now sits above them
  (2026-12-09, ADR 0012).
- The judge guide pushed the hero's phone frame below the first screen on phones (2026-12-09, ADR 0013).
- Platform node funding timed out fetching the CKB genesis block; it now uses a faster testnet RPC (2026-12-08).

[Unreleased]: https://github.com/aimanmalib/sesen/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/aimanmalib/sesen/releases/tag/v0.3.0
[0.2.0]: https://github.com/aimanmalib/sesen/releases/tag/v0.2.0
[0.1.0]: https://github.com/aimanmalib/sesen/releases/tag/v0.1.0
