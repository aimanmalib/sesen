# Changelog

All notable changes to Sesen. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions
follow [Semantic Versioning](https://semver.org/). Everything runs on CKB testnet. Measurements for each change are in
[docs/TEST-RESULTS.md](docs/TEST-RESULTS.md); decisions in [docs/decisions/](docs/decisions/).

## [Unreleased]

### Added

- Evidence pages for judges at `/evidence/`: the nine judging criteria mapped to exact pages, and the test results,
  market, architecture, real and simulated split, go-to-market, regulation and pilot documents as web pages, plus the
  deck and the film. Generated from the documents by `scripts/build-evidence.mjs`; the README has the same table.
- Landing page: a row of measured results in the hero (116 of 116 paid, median 1003 ms, median 115 s to the first
  paid task), the film embedded from the evidence pages, a section for requesters with one evaluation batch priced
  from config (the mainnet working price, marked as an assumption), and five questions workers ask, in both
  languages. The invite screen says where a judge finds the judge code.

### Changed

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

[Unreleased]: https://github.com/aimanmalib/sesen/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/aimanmalib/sesen/releases/tag/v0.2.0
[0.1.0]: https://github.com/aimanmalib/sesen/releases/tag/v0.1.0
