# 0024. The first screen on laptops, and a product card with a real payment

Date: 2026-12-15 · Status: accepted · Amends ADR 0013 (the guide at 700 px and wider)

## Context

On a first visit at 1440 x 900 the open judge guide took four columns above the hero. The lead ended at 943 px and the
main button came after it, so neither was on the first screen. The product card beside them said «Example only» while
the server already had paid tasks to show.

## Decision

- The judge guide starts as one row at every width, as it already did on phones. The title opens the full list. The width
  hook `usePhoneWidth` is gone; on phones the row only leaves out the short text.
- The product card sits at the top of its column on laptops, and the hero's top padding there is 48 px (was 80).
- The card replays the newest paid task in `/api/live`: its amount, payment hash and settle time are real. The animation
  has its own pace, and the question on the card is a sample, so the caption says «replayed» and «a sample». When the
  task came from a scripted run the caption says that too.
- The example stays for three cases: the API fails, gives no paid task, or does not answer within `liveWaitMs`
  (`content/hero-run.json`). It is labelled, and its text no longer says payments open later.
- The page polls `/api/live` once for the card and the proof section together.

Measurements: `docs/TEST-RESULTS.md`, "First screen on a laptop".

## Undo

Revert the commit of this decision. The guide then opens in full on laptops and the card plays the example only.
