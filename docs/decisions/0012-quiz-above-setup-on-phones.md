# 0012 Quiz above the setup steps on phones

Date: 2026-12-09 · Status: accepted

## Context

A worker answers the eligibility quiz while the wallet is being set up (PRD 3.1 step 2), which takes 90–150 s on
testnet. Below 960 px `.work-grid` is one column, and `Work.tsx` rendered the setup panel and the wallet section
before the quiz. Both grow during setup: the seed and channel transaction links appear, then the wallet section.
Each growth pushed the quiz down, so a tap aimed at an answer could land elsewhere and the answer was lost.

The e2e quiz check on WebKit iPhone 13 caught this as an occasional "Test timeout": all four option taps were
performed, one answer did not stay set, "Check my answers" stayed disabled and the click waited until the test
ended. Repeated on a Depot Sandbox at `2ab59b7`: 2 of 40 runs failed, and 6 of 100 in one job. Changing the answer
update to a functional `setState` (still 2 of 40) and moving only the wallet section below the quiz (still 2 of
40) did not help; rendering the quiz before the setup panel did (0 of 40, then 0 of 100).

## Decision

- `Work.tsx` renders `EligibilityQuiz` before `SetupPanel` and the wallet section. On phones nothing above the quiz
  changes size while setup runs; the setup steps follow the quiz. On desktop the grid already places `.quiz` in
  column 2, rows 1–2 (`work.css`), so the two-column layout is unchanged.
- A new e2e test (`e2e/onboarding.spec.ts`, both projects at 390 × 844) holds the seed request, records the quiz's
  top edge, releases the request, waits for the ready step and requires the quiz to have moved at most 1 px. On
  the old order it moved 596 px (Chromium) and 660 px (WebKit).
- Playwright `actionTimeout` is 15 s, so an action that can never happen fails naming its locator instead of a bare
  test timeout. Retries stay at 0.

Numbers and run ids: `docs/TEST-RESULTS.md`, "E2E stability".

## Undo

Revert the commits of this decision. The old order brings back the quiz jump on phones and the occasional WebKit
quiz failure.
