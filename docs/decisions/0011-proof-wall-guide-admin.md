# 0011 Proof wall, judge guide and admin screen

Date: 2026-12-09 · Status: accepted

## Context

PRD 3.1 steps 1 and 5, 3.2 (Public, Admin), 3.3 and 12 M4 ask for a public proof wall of every payment, a "How it
works" page with the trust model, a "Real vs simulated" page, a judge guide that opens by itself on the first visit,
and a basic-auth admin screen with a pause switch and invite codes.

## Decision

- `/api/live` reads the platform's own task and channel records: every task whose pay was locked (result, amount,
  kind, payment hash, lock/decide/paid times, settle ms = paid − decided, the same figure the worker sees) and the
  channel funding transactions. No preimage, pseudonym or node key is returned. Workers named `smoke-…` are the
  scripted live check (ADR 0008): their payments are real and stay on the wall, marked `automated`. Row limits and
  the refresh period are config (`dinding.*`).
- `/admin` and everything under it (the page and `/admin/api/*`) sit behind one basic auth guard, so the browser
  sends the credentials it was asked for once; admin calls carry no Authorization header of their own (a worker
  bearer token would replace them). Credentials come from `SESEN_ADMIN_USER` / `SESEN_ADMIN_PASSWORD` (`.env`,
  created by `deploy/deploy.sh` when missing); not set = 503.
- Pause: `config.jeda` stays the start value; the admin switch is a row in a new `settings` table (migration 5,
  new table only). Paused = either one; it stops new seeds and new task locks. `/api/config` reports the effective
  value.
- Invite codes move to `invites.ts`, shared by the admin API and `invite-cli`.
- The judge guide is an in-flow band (no overlay, so it never covers a control); state per browser:
  open (first visit) → one row once a step is picked → hidden. The onboarding e2e check that "nothing covers the
  input" now scrolls the input into view first, because the band can put the second field below a phone's fold.

## Undo

Revert the commits of this decision. Migration 5 only adds a table; leaving it in place is harmless.
