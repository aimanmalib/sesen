# 0027. When the in-browser node does not start

Date: 2026-12-16. Status: accepted.

## Why

A pilot tester on a phone saw all four setup steps stay on «Waiting», with no error and the quiz button locked. The
server log showed the node file requested and no registration after it. The tester's phone was not available to
inspect, so its exact cause is not known. A browser test that refuses the node's shared memory (`RangeError: Out of
memory`) gave the same screen, and reading the code showed three faults behind it:

- The node was loaded before setup reported its first step, outside its error handling, so a failure there was silent.
- The failed load was remembered, so every later try got the same failure back.
- fiber-js refuses a second start on one instance, so retries after a failed start could not succeed either.

## Decision

- Loading the node is part of step 1: the step shows as working from the press of the button, with the time line.
- Any failure there is `node_failed`, shown with the browser's own message so a tester can pass it on, and retried by
  the same automatic retries as other steps (ADR 0025), each with a new node instance.
- A node that gives no answer within `onboarding.nod_sabar_s` (90 s; typical start 9 s) counts as failed.
- The node asks for fiber-js's default buffers (2 × 50 MB) and, when the device refuses, 2 × 16 MB.
- Traefik compresses the app route: the node file goes from 16.7 MB to about 6–8 MB.

## How to undo

Revert the commit and deploy, or `bash deploy/deploy.sh --rollback`.
