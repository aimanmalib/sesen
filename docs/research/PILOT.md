# Pilot with outside users (H4)

Status on 2026-12-14: **not yet tested with outside users.** No person outside the team has joined with a pilot code,
so there are no pilot results, no survey answers, no interviews and no pilot dataset. This page says so plainly
instead of estimating; it is updated from `scripts/pilot-metrics.sh` when that changes.

## What the pilot is (PRD 8.1)

- A pilot invite code (`invite-cli.js pilot` or the box on `/admin`) opens `/work?pilot=CODE`. Before setup the person
  sees a consent screen with four points (taking part is voluntary and they can stop at any time; payments are CKB
  testnet coins with no money value; task answers are published as an open dataset without anything that identifies
  them; survey text may be quoted without their name) and must tick the box. Without consent the server refuses the
  code (HTTP 422) and the code keeps its use.
- After the configured number of paid tasks (`config/sesen.json` `pilot.borang_selepas_bayaran`) the work screen asks
  four 1–5 questions and one open question, once.
- Short interviews follow `docs/research/panduan-temu-bual.md`. No real names, phone numbers or ID numbers are kept;
  workers have the short name they picked.

## Target and result

| Measure (PRD H4) | Target | Result on 2026-12-14 21:32 UTC |
|---|---|---|
| People outside the team who finished at least one paid task | ≥ 10 | 0 |
| Judgments by pilot workers | ≥ 300 | 0 |
| Short interviews | ≥ 5 | 0 |
| Agreement between workers on items with 2+ pilot votes | reported | none (no pilot votes) |

Source: `bash scripts/pilot-metrics.sh --json` on the production database, 2026-12-14 21:32 UTC (cohort `pilot`: 0
workers, 0 paid workers, 0 judgments; 2 pilot invite codes, 0 joined, 0 consents, 0 surveys). Every number in this
table comes from that script, not from notes.

## Daily count

One row each time the script is run on the production database, until the submission closes. Interviews are counted
by hand from the interview notes; there are none.

| Run (UTC) | Pilot invite codes | Joined | Consents | Paid workers | Judgments | Survey answers | Interviews |
|---|---|---|---|---|---|---|---|
| 2026-12-14 02:28 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2026-12-14 21:32 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |

## What we know without a pilot, and what it does not tell us

- Scripted live runs (cohort `automated`, workers named `smoke-…`) show that the payment path works on CKB testnet:
  see `docs/TEST-RESULTS.md` § «Live measurements H1–H3». They say nothing about whether a student understands
  «locked for you», trusts it, or would come back; those are the questions the pilot exists to answer.
- The automated workers answer only the hidden gold sentences and leave the others blank, so their votes are excluded
  from the requester board and the export. They are not data.

## Uncomfortable findings so far

- Nobody outside the team has used Sesen yet. Every claim about workers' experience is untested.
- Recruiting is planned through students the team can reach directly, with a pilot invite code per group; no one
  has joined with either of the two codes as of 2026-12-14 21:32 UTC.
- There are no survey answers, so there is nothing from the survey to fix yet.

## Dataset

None. A dataset in `data/` with a CC BY 4.0 card is published only from pilot answers given with consent; there are
none.
