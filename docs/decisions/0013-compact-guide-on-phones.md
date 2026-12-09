# 0013 Compact judge guide on phones

Date: 2026-12-09 · Status: accepted

## Context

The judge guide opens by itself on the first visit (PRD 12 M4, ADR 0011). On a phone the open guide was a 306 px
band: title row, lead and four step titles. On WebKit iPhone 13 (viewport 390 × 664) it pushed the top of the hero's
phone frame to 761 px, so a judge's first screen showed the guide and the headline but none of the product.

## Decision

- Below 700 px wide, the first-visit guide is one row: the title as a toggle, a "Start step 1" outlined button that
  goes to `/work` (the hero keeps the one accent button), and the close button. The title opens the full list, as
  before. The width matches the phone rule already in `guide.css`; the hook is `usePhoneWidth` in `lib/guide.ts`.
- Phone hero spacing is 24 px at the top and between rows (was 40 and 32). Below 360 px the row drops its marker so
  it fits 320 px.
- The promise on a 390 × 664 phone, with the row open, in both languages: the headline and the top of the phone
  frame (state, amount, lock bar, payment hash) are on the first screen. The whole 346 px frame is not: under a
  four-line headline at the token size it would need the frame to start by 318 px. Shrinking the headline below the
  token or moving the frame above it was not chosen; the e2e fold test asserts the promise as written here.
- The guide title no longer inherits the `h2` bottom margin, which had lifted it above the row's centre.
- Laptop and tablet widths (700 px and up) are unchanged. Folding to one row after a step is picked, hiding for
  good and reopening from the footer are unchanged.

Measurements: `docs/TEST-RESULTS.md`, "Judge guide on phones".

## Undo

Revert the commits of this decision. The open guide then pushes the phone frame below the first screen on phones.
