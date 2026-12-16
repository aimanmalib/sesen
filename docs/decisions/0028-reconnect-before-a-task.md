# 0028. Reconnect to Sesen's node before a task

Date: 2026-12-16. Status: accepted.

## Why

A pilot tester finished setup on a phone, did the practice items, then pressed «Start a paid task» twice. Both
tasks stopped at once. Sesen's node logged `send_payment: Failed to build route, Insufficient balance: max outbound
liquidity 0` although its side of her channel held 500 CKB. `list_peers` showed her node no longer connected: a
phone drops the WebSocket link when the screen sleeps or the browser goes to the background, and the task flow never
connected again, so there was no route to pay over. A dry-run payment to another worker whose browser was closed gave
the same error, so a missing link is enough to explain it.

## Decision

- Before asking for a task, the browser checks the link to Sesen's node and connects again when it dropped, waiting up
  to `tugasan.sabar_s`. If it cannot, no task is requested and the card says `peer_timeout`.
- Before sending answers it tries the same, so the settle after a pass can cross; a failure there does not stop the
  answers from being sent.
- The browser can still list the peer while the link is dead (a phone that slept). So when Sesen's node finds no route
  (fnn: «Failed to build route» / «outbound liquidity»), the API gives the reservation back, keeps the task requested
  and answers `worker_unreachable`; the browser dials again and sends the same invoice, up to 3 more times, about 2 s
  apart. These tries are fixed in code: they are a recovery rule, not a value an operator tunes.
- The fix could not be reproduced end to end: when Sesen's node dropped a test browser's link, the browser node
  connected again by itself within 3 s. The tests cover the decision; the live smoke covers the normal path.
- Code: `reconnect` in `apps/web/src/lib/task.ts`. Tests: `tests/task-flow.test.ts`.

## How to undo

Revert the commit and deploy, or `bash deploy/deploy.sh --rollback`.
