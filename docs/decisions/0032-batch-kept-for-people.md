# 0032. A batch kept for people

Date: 2026-12-17. Status: accepted.

## Why

No sentence in the team's batches had two answers from people, so there was no agreement figure from people to show.
The plan is one small batch: 8 sentences, 3 answers each, 6 tasks, enough for three people doing two tasks each. Two
things stood in the way. Tasks are served from the lowest running batch id, so a person who joined with a pilot code
would get the older team batches first. And the scripted live check (workers named `smoke-…`, ADR 0008) takes tasks
from the same pool: each scripted task uses one of the 3 answer slots of its sentences, which the export then drops,
so a few live checks could leave a sentence with fewer than two answers from people.

## Decision

- Migration 9 adds `batches.people_only` (0 or 1, default 0). An added column only; down step 9 drops it.
- `pickTask` never serves a people-only batch to a scripted worker and, for everyone else, orders running batches
  `people_only desc, id`, so the batch kept for people comes first.
- `batch-cli.js people <requester-id> <template-id> <sentences> <answers-each> <name>` creates the batch in a workspace
  from the template's first sample sentences (the ones «Load sample sentences» uses), at the configured task pay,
  marks it people-only and launches it. `batch-cli.js pause|resume|end <batch-id>` changes the status of any batch
  with the same rules as the requester screen (work already locked still finishes).
- The team's other T2 batches keep running. The order alone puts people on the small batch first, and the scripted
  check, judges and people who finish the small batch still need another batch to draw from. Pausing them was tried for
  29 minutes on 2026-12-17 and left scripted workers with no task (TEST-RESULTS, «Batch kept for people»).

## Testing

`apps/api/test/people-batch.test.ts`: the batch holds the first 8 sample sentences plus the gold item; people get 6
tasks from it before an older running batch; a `smoke-…` worker never gets it and gets no task when the team batch is
paused. The two serving tests fail on the previous `task-pick.ts`.

## How to undo

`batch-cli.js end` the people batch, or revert the commit: with the column ignored the
batch is served in id order like any other. `deploy/deploy.sh --rollback` steps the schema down (ADR 0014).
