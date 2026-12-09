# 0014 Pilot mode: consent, five-question survey, numbers from the database

Date: 2026-12-09 · Status: accepted

## Context

PRD 8.1 asks for a pilot with outside workers: consent on the first pilot screen, a five-question survey in the app
(four 1–5 questions and one open question), an admin view, and a script that produces the H2–H4 numbers from the
database instead of by hand. The PRD does not say how a worker is marked as a pilot participant, when the survey
appears, or how scripted runs are kept apart from people.

## Decision

- **A pilot is an invite code.** `invite_codes.pilot` (migration 6). The admin screen makes one with a checkbox and
  shows its link `/work?pilot=CODE`; `invite-cli.js pilot <uses> [label]` does the same from a shell.
- **Consent on the first screen.** The pilot link fills the invite code and shows four plain points (voluntary,
  testnet coins have no money value, answers published as an anonymous dataset, survey quotes without names) and a
  required checkbox inside the start form. The server enforces it: a pilot code without `consent: true` gets 422
  `consent_required` and keeps its use; the start form then shows the consent block with the reason. The time of
  consent is `workers.consent_at`. No real name, phone or ID is asked (K-17).
- **Survey once, after the first paid task.** Pilot workers see the survey under the task card after
  `pilot.borang_selepas_bayaran` paid tasks (1 by default, so a person who stops after one task still answers). Question
  ids, the scale top and the open answer length are in `config/sesen.json` `pilot`; the words are in the two language
  files under `survey.q.<id>` (a test checks every id has words in both). One row per worker in `survey_responses`.
- **Three cohorts, never mixed.** `apps/api/src/metrics.ts` counts every worker in exactly one cohort: `automated`
  (pseudonym `smoke-…`, the scripted live checks), `pilot` (joined with a pilot code), `other`. `scripts/pilot-metrics.sh`
  runs `metrics-cli.js` in the app container and prints markdown tables (or `--json`, or `--open` for the open answers
  without pseudonyms).
- **What the numbers mean.** H2 = server pass decision (`decided_at`) to the server seeing the payment `Success`
  (`paid_at`), per paid task; this includes the browser settling the invoice and its next check-in, so it is an upper
  bound of the node-to-node time. H3 = passed tasks with `paid_at` / passed tasks; not-passed tasks that held a lock,
  how many gave it back (`refunded_at`), and how many still hold it in the ledger. Each task has one payment hash and
  one settle, so "paid" is first-attempt by construction. Agreement = mean share of the top label over items with two
  or more votes from passed tasks of the cohort. Interviews (H4 "≥ 5") are not in the database; they go in
  `docs/research/PILOT.md` by hand from the guide `docs/research/panduan-temu-bual.md`.

- **Rollback across a schema change.** Every build refuses a database whose schema is newer than its own, so before
  this decision a rollback after any migration could not start. Migration 6 and every later one ship a down step
  (`DOWN` in `migrations.ts`, tested to keep the older rows and to migrate up again). `deploy/deploy.sh --rollback`
  reads the previous image's schema version; when the database is newer it stops the app, writes a backup
  `before-rollback-<time>-schema-<n>.db` into the data volume and steps the schema down with the running image's
  `db-cli.js`, then starts the previous image. A rollback that would need a down step for migrations 1–5 is refused.
  What a step-down loses: the columns and table it removes (here pilot flags, consent times and survey answers); they
  remain in the backup.

## Undo

Revert the commits of this decision and deploy with `bash deploy/deploy.sh --rollback`: it steps the schema down to 5
(pilot data stays in the backup file) and starts the previous build.
