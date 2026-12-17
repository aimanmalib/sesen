# 0030. The last task of a batch carries the sentences left; a batch link serves its batch first

Date: 2026-12-17. Status: accepted.

## Why

A task carried exactly `pertimbangan_setiap_tugasan - 1` (4) of the requester's sentences plus one hidden check
sentence. When fewer than four sentences were left for a worker, no task was served, so a batch of 3 sentences × 1
person never started (0 of 3 judged) and 10 × 1 stopped at 8 of 10. A requester who launched a small batch was charged
from a cost preview for tasks that were never served, and could not watch the batch finish. A requester also had no way
to send people to their own batch: workers got the first running batch.

## Decision

- `pickTask` (`apps/api/src/task-pick.ts`) serves a task with 1 to 4 of the requester's sentences plus one hidden check
  sentence. A full task pays the batch's pay. A shorter task pays the same share of it (`shortTaskPay`: pay × sentences
  / 4, rounded down to a shannon); the platform fee is the configured percent of that pay. The sum over a batch is
  therefore at most sentences × redundancy / 4 task pays, never more than `costPreview`, which stays the upper bound
  shown before launch.
- The minimum time in the automatic check scales the same way (`minSecondsFor`: 15 s × 3 items / 5 = 9 s for a task of
  two sentences and the check sentence). The check is otherwise unchanged (K-8).
- `POST /api/tasks` takes an optional `batch` (from `/work?batch=<id>`). That batch is tried first while it runs and
  has work for the worker; then the usual order. An id that is not a running batch, or not a whole number, changes
  nothing. A linked batch of a kind the worker has not practised answers `practice_required` for that kind.
- Texts that say a task has five judgments describe a full task; the task card counts the items it was given.

## How to undo

Revert the commit. Tasks go back to exactly four sentences plus the check sentence, and `batch` is ignored by the
route (older clients never send it). Tasks already served short stay valid: each carries its own amount.
