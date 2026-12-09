# 0013 Compact judge guide on phones

Date: 2026-12-09 · Status: accepted

## Context

The judge guide opens by itself on the first visit (PRD 12 M4, ADR 0011). On a phone the open guide was a 306 px
band: title row, lead and four step titles. On WebKit iPhone 13 (390 × 844) it pushed the hero's phone frame down
to 1108 px, so a judge's first screen showed the guide and the headline but not the product. Hiding only the list
still left the frame at 855 px.

## Decision

- Below 700 px wide, the first-visit guide is one row: the title as a toggle, a "Start step 1" outlined button that
  goes to `/work` (the hero keeps the one accent button), and the close button. The title opens the full list, as
  before. The width matches the phone rule already in `guide.css`; the hook is `usePhoneWidth` in `lib/guide.ts`.
- Phone hero spacing is 24 px at the top and between rows (was 40 and 32), so the frame clears the fold with the
  row open. Below 360 px the row drops its marker so it fits 320 px.
- The guide title no longer inherits the `h2` bottom margin, which had lifted it above the row's centre.
- Laptop and tablet widths (700 px and up) are unchanged. Folding to one row after a step is picked, hiding for
  good and reopening from the footer are unchanged.

Measurements: `docs/TEST-RESULTS.md`, "Judge guide on phones".

## Undo

Revert the commits of this decision. The open guide then pushes the phone frame below the first screen on phones.
