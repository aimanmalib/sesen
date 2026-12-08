# 0008. First paid task: team batch from config, browser releases, per-network seed limit raised

Date: 2026-12-08 · Status: accepted

## Context

PRD 3.1 step 3 and 5.3 need one paid task end to end on testnet: a T2 batch to draw from, a task card in the
worker app that makes the hold invoice, shows the lock, collects five judgments and then settles or cancels, and a
live smoke that proves one pass and one failure. The PRD is silent on how the first batch gets into the database
before the requester screens exist (B5), and on how a judge reaches the failure path.

## Decision

- **Templates are config.** `config/tugasan/<id>.json` holds one template: ordinary sentences, hidden gold
  sentences with their English words, and the four practice items for the type. Sentences split on spaces; an
  answer is the sorted list of tapped word positions, and a gold answer is the positions of its listed words
  (every occurrence). The loader refuses a gold word missing from its sentence, a quiz that is not four items, or
  a sentence used twice. Sources are recorded in `docs/DATA-SOURCES.md` before use.
- **Team batch.** `node apps/api/dist/batch-cli.js load <template-id>` creates the requester named in the template
  and one running batch with pay and redundancy from config; a second run changes nothing.
  `batch-cli.js fund <requester-id> <ckb>` credits the team's balance in the ledger as `funding:team`; the money
  behind it is the platform node's side of the worker channels (K-9).
- **The browser releases.** The task card asks for a task, makes the hold invoice on the worker's node, waits until
  the node reports the platform's payment `Received` (locked), and after the decision settles with the preimage
  (pass) or cancels (anything else), then calls `confirm` until the platform's ledger shows the lock released.
  `GET /api/tasks/current` returns an open task or a decided one still holding funds, so a reloaded page finishes
  it; `pagehide` cancels the invoice and posts `abandon` with `keepalive`.
- **Paid work needs the quiz.** `POST /api/tasks` answers 403 `quiz_required` until the worker passed it.
- **"Show me a failed check"** sends the answers as they stand. The real check refuses them (unanswered sentences,
  or faster than the minimum time); no test-only branch exists on the server.
- **The settle time shown** is `paidAt - decidedAt` from the platform: from the decision to the moment the
  platform's node reported the payment `Success`.
- **Browser polling** reads `tugasan.semak_ms` and `tugasan.sabar_s` from config.
- **Per-network seed limit 2 -> 4 a day.** A pilot class shares one school or campus network; two setups per
  network would stop it after two students. Invite codes (K-16) remain the gate and `benih_had_sehari` the cap.
- **Smoke workers.** `scripts/asap-hidup.mjs` names its worker `smoke-…`, answers gold sentences from the template
  and leaves ordinary ones blank. Exports and measurements of human work exclude workers named `smoke-…`.

## Undo

Revert the commits that add this file. Batches and items already loaded stay in the database and are ignored by
older code that does not read `template`; `tugasan` in config is ignored by older code. Set
`benih_had_setiap_ip_sehari` back to 2 in config.
