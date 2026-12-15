# Pilot with outside users (H4)

Status on 2026-12-15 18:15 UTC: **the pilot has started, and it is still tiny.** The pilot link was shared on
2026-12-15 at 17:26 UTC in a test exchange with builders from another hackathon team, in the public «Build on CKB»
Telegram group. Since then 2 people have joined with a pilot code and given consent; 1 of them finished a paid task
(5 judgments) and answered the survey. There are no interviews, no written comments and no pilot dataset yet. This
page reports the script's numbers as they are and is updated from `scripts/pilot-metrics.sh` until the submission
closes.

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

| Measure (PRD H4) | Target | Result on 2026-12-15 18:15 UTC |
|---|---|---|
| People outside the team who finished at least one paid task | ≥ 10 | 1 |
| Judgments by pilot workers | ≥ 300 | 5 |
| Short interviews | ≥ 5 | 0 |
| Agreement between workers on items with 2+ pilot votes | reported | none (no item has two pilot votes) |

Source: `bash scripts/pilot-metrics.sh --json` on the production database, 2026-12-15 18:15 UTC (cohort `pilot`: 2
workers, 1 paid worker, 1 paid task released in 549 ms, 0 not passed, 5 judgments; 2 pilot invite codes, 2 joined, 2
consents, 1 survey). Every number in this table comes from that script, not from notes. Nobody in the team used a
pilot code; the team's own runs use workers named `smoke-…`, which the script counts as `automated`.

The one survey answer (scale 1 to 5): easy to start 4, understood «locked for you» 3, trusts the payment 4, would use
it again 4. The open question was left blank. One answer is not a finding; it is listed because it is the only one.

## Pilot targets

What would count as a first result before the submission closes (2026-12-18 23:59 UTC). These are targets, not
results; the daily count below shows where the pilot stands.

| Target | Measured by | 2026-12-15 18:15 UTC |
|---|---|---|
| ≥ 5 people outside the team with at least one paid task | `pilot-metrics.sh`, cohort `pilot`, `workersPaid` | 1 |
| ≥ 3 survey answers | `pilot-metrics.sh`, `pilot.surveys` | 1 |
| ≥ 1 quote without a name, from the open question or a tester's message | consent point 4 on the pilot consent screen | 0 |

## Daily count

One row each time the script is run on the production database, until the submission closes. Interviews are counted
by hand from the interview notes; there are none.

| Run (UTC) | Pilot invite codes | Joined | Consents | Paid workers | Judgments | Survey answers | Interviews |
|---|---|---|---|---|---|---|---|
| 2026-12-14 02:28 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2026-12-14 21:32 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2026-12-15 18:15 | 2 | 2 | 2 | 1 | 5 | 1 | 0 |

## What we know without a pilot, and what it does not tell us

- Scripted live runs (cohort `automated`, workers named `smoke-…`) show that the payment path works on CKB testnet:
  see `docs/TEST-RESULTS.md` § «Live measurements H1–H3». They say nothing about whether a student understands
  «locked for you», trusts it, or would come back; those are the questions the pilot exists to answer.
- The automated workers answer only the hidden gold sentences and leave the others blank, so their votes are excluded
  from the requester board and the export. They are not data.

## Uncomfortable findings so far

- One person outside the team has finished a paid task. Every claim about workers' experience still rests on one
  answer at most.
- The first testers came from a test exchange with another hackathon team, not from the students Sesen is for. Their
  answers say something about the flow, not about Malay-speaking students.
- One of the two people who joined has not finished a task. Sesen does not keep contact details, so there is no way
  to ask why; the open survey question is the only channel.
- No one has left a written comment yet, so there is nothing named to fix.

## Dataset

None yet. A dataset in `data/` with a CC BY 4.0 card is published only from pilot answers given with consent, once
items have votes from more than one person; today 1 person has 5 judgments.
