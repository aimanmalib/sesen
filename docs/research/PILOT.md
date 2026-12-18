# Pilot with outside users

Status on 2026-12-17 09:33 UTC: **the pilot has started; most testers so far are family.** The pilot link was shared
on 2026-12-15 at 17:26 UTC in a test exchange with builders from another hackathon team, in the public «Build on CKB»
Telegram group, and on 2026-12-16 with family. Since then 21 worker accounts have joined with a pilot code, from 5
network addresses (1 account never reached the seed step, so its address is not recorded). The count stopped at
2026-12-16 15:18 UTC: no pilot account has joined or been paid since. An earlier version of this page said 22; one
of those was a scripted `smoke-…` account, which the script counts as `automated`, not as a person.
Hana, who runs the pilot, joined the team on 2026-12-16 and is not counted as a tester. Without her, 5 people outside
the team finished a paid task (6 paid tasks): 2 from the test exchange, on 2 network addresses, and 3 family members
on the founder's home Wi-Fi between 15:06 and 15:18 UTC on 2026-12-16. Counting by address alone would give 3.
11 of the accounts came from one other address, about 5 minutes apart, and none was paid, which looks like a script
rather than 11 people. 3 survey answers from outside the team; the 2 family answers are 5 of 5 on every question and
one wrote «Impressive👍🏻» in the open question, which is praise, not a finding. There are three
written comments from testers (see «Tester findings»), no interviews and no pilot dataset yet. This page reports the script's numbers as they are and is
updated from `scripts/pilot-metrics.sh` until the submission closes.

Last counted: 2026-12-18 17:59 UTC (`scripts/pilot-metrics.sh` on the production database). Since the status above,
one more pilot account joined, on 2026-12-18 at 09:43 UTC, from a network address not seen before; it received its
seed and has not finished a paid task. Paid pilot tasks (7), judgments (50) and survey answers (4) are unchanged.

## What the pilot is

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

| Measure (PRD H4) | Target | Result on 2026-12-17 09:33 UTC |
|---|---|---|
| People outside the team who finished at least one paid task | ≥ 10 | 5 (6 paid worker accounts from 3 network addresses; 3 of the people are family) |
| Judgments by pilot workers | ≥ 300 | 50 (including Hana's) |
| Short interviews | ≥ 5 | 0 |
| Agreement between workers on items with 2+ pilot votes | reported | none (no item has two pilot votes) |

Source: `bash scripts/pilot-metrics.sh --json` on the production database, 2026-12-17 09:33 UTC (cohort `pilot`: 21
workers, 7 paid workers, 7 paid tasks with a median release of 521 ms, 7 not passed of which 6 refunded and 1 still
locked, 50 judgments; 2 pilot invite codes, 21 joined, 21 consents, 4 surveys). One of the 7 paid accounts is Hana's;
without it, 6 paid tasks with a median release of 522 ms, the figure the submission text uses. The script counts
worker accounts, not people. Which accounts
share a network address comes from the funding records in the same database (one record per account, read only, at
the same time); the addresses themselves are not published. Accounts from different addresses may still be one person.
Until 2026-12-16 nobody in the team used a pilot code (Hana joined the team after her own test); the team's own runs use workers named `smoke-…`, which the script counts as
`automated`.

The one survey answer (scale 1 to 5): easy to start 4, understood «locked for you» 3, trusts the payment 4, would use
it again 4. The open question was left blank. One answer is not a finding; it is listed because it is the only one.

## Pilot targets

What would count as a first result before the submission closes (2026-12-18 23:59 UTC). These are targets, not
results; the daily count below shows where the pilot stands.

| Target | Measured by | 2026-12-16 06:13 UTC | 2026-12-16 15:25 UTC | 2026-12-17 09:33 UTC |
|---|---|---|---|---|
| ≥ 5 people outside the team with at least one paid task | `pilot-metrics.sh`, cohort `pilot`, `workersPaid`, accounts from one network address counted once | 2 (3 accounts) | 5, 3 of them family (see above) | 5, 3 of them family |
| ≥ 3 survey answers | `pilot-metrics.sh`, `pilot.surveys` | 1 | 3 (2 family) | 3 from outside the team (2 family), plus Hana's |
| ≥ 1 quote without a name, from the open question or a tester's message | consent point 4 on the pilot consent screen | 0 | 1 short one (praise, see above) | 1 short one (praise) |

## Daily count

One row each time the script is run on the production database, until the submission closes. Interviews are counted
by hand from the interview notes; there are none. «Joined» and «Paid workers» are worker accounts, not people: two of
the accounts that joined on 2026-12-15 came from one network address.

| Run (UTC) | Pilot invite codes | Joined | Consents | Paid workers | Judgments | Survey answers | Interviews |
|---|---|---|---|---|---|---|---|
| 2026-12-14 02:28 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2026-12-14 21:32 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2026-12-15 18:15 | 2 | 2 | 2 | 1 | 5 | 1 | 0 |
| 2026-12-15 19:03 | 2 | 2 | 2 | 2 | 10 | 1 | 0 |
| 2026-12-16 06:13 | 2 | 4 | 4 | 3 | 15 | 1 | 0 |
| 2026-12-17 09:33 | 2 | 21 | 21 | 7 | 50 | 4 | 0 |
| 2026-12-17 19:39 | 3 | 21 | 21 | 7 | 50 | 4 | 0 |
| 2026-12-18 17:59 | 3 | 22 | 22 | 7 | 50 | 4 | 0 |

## What we know without a pilot, and what it does not tell us

- Scripted live runs (cohort `automated`, workers named `smoke-…`) show that the payment path works on CKB testnet:
  see `docs/TEST-RESULTS.md` § «Live measurements H1–H3». They say nothing about whether a student understands
  «locked for you», trusts it, or would come back; those are the questions the pilot exists to answer.
- The automated workers answer only the hidden gold sentences and leave the others blank, so their votes are excluded
  from the requester board and the export. They are not data.

## Uncomfortable findings so far

- Six worker accounts outside the team have each finished one paid task. Two of them came from one network address
  within 11 minutes and are counted as one person, since they may be one person trying twice; three are family on one
  home connection. Sesen has no check that tells a person from a program. Claims about workers' experience rest on 3 survey answers from outside the team, 2 of them from family.
- One account joined and gave consent on 2026-12-15 at 21:51 UTC and has not started a task. Sesen cannot ask why.
- The first testers came from a test exchange with another hackathon team, not from the students Sesen is for. Their
  answers say something about the flow, not about Malay-speaking students.
- The second account let its first task run out of time, passed the next and failed the one after. Sesen does not keep
  contact details, so there is no way to ask why; the open survey question is the only channel.
- The three written comments so far came from builders on other hackathon teams, not from students.

## Tester findings

Three testers from the test exchange wrote back in the «Build on CKB» group: one on 2026-12-15 at 18:21 UTC, after
one paid task, checking its payment hash on `/live` and trying the failed check; two more on 2026-12-16 at 06:01 and
07:22 UTC, after their own paid tasks. Between them they named four things in the worker flow; all four are changed
in the worker app. The first three are covered by `e2e/tester-findings.spec.ts` and the fourth by `e2e/task.spec.ts`
(Chromium 1440 and WebKit iPhone 13):

| Finding | Change |
| --- | --- |
| «Start a paid task» led first to four unpaid practice items, with no warning. | Before the tap, the task card now says that the first task of the chosen kind starts with unpaid practice items and how many must be right. The note goes away for kinds already practised. |
| After a paid task, the only way to see a failed check was to start another task and look for it there. | The paid screen now has «Show me a failed check» next to «Do another task»: one tap locks a new task, sends no answers, and the real check cancels the lock. |
| Setup said Sesen put 101 CKB into the channel, but the wallet showed 1 CKB, and it was not clear whose the other 100 CKB were. | Setup (on the channel step itself, not under «More») and the wallet now say that part of the channel funding stays in the channel as its reserve, that the reserve belongs to the worker and comes back with the balance on withdraw, and that the balance shown is the part that can be spent. Both amounts come from `config/sesen.json` (`dana_pekerja_ckb`, `rizab_saluran_ckb`). |
| After a failed hidden check, the tester asked to see which sentence was wrong, since some English words are easy to miss. | The sentence and its answer stay hidden: every kind has one shared pool of check sentences, so showing one would show it to every worker. The screen now says why it is not shown and adds a reading tip for the task's kind (for word tagging: tap short and easy-to-miss English words too). The API answer for a failed check carries no check sentence or answer (`apps/api/test/tasks.test.ts`). |

The same tester's first paid task ran out of its five minutes (task 210, 2026-12-15 18:15 UTC: the browser gave it
back 823 ms after the deadline), and the screen said «you left the task». The server had recorded `abandoned/left`
because the browser's timer used the same call as «Leave this task». Now the server records a task given back after its
deadline as `expired/timeout`, the screen says «the time for the task ran out», and the card warns when
`amaran_masa_tugasan_s` (60) seconds are left. The invoice is cancelled in the browser either way. Covered by
`apps/api/test/tasks.test.ts` («time out», «leave early»), `tests/task-flow.test.ts` and `e2e/task.spec.ts` («time
running out»).

The tester is not named here; the comment is paraphrased, not quoted.

## Dataset

None yet. A dataset in `data/` with a CC BY 4.0 card is published only from pilot answers given with consent, once
items have votes from more than one person. On 2026-12-17 at 19:38 UTC a second batch kept for people was launched
(batch 17, ADR 0035): 30 sentences from `data/t2-rojak-batch-2.txt` that had no answer from a person, 2 answers each,
never served to scripted workers; today no item has a vote from more than one pilot account, and the pilot has 50 judgments.
