# 0026. The first screen on phones: both ways in before the product card

Date: 2026-12-16 · Status: accepted · Amends ADR 0013 (what the phone's first screen promises) and ADR 0024 (guide row height)

## Context

On a WebKit iPhone 13 (390 x 664) the first screen showed the judge guide row, the headline, the lead and the top of the
product card. The main button «Try as a worker» started at 874 px and the requester link «I need data» at 1130 px, so a
visitor saw neither without scrolling. The guide row was 52 px high on phones and 56 px on laptops, above the 44 px its
controls need. The one pilot survey answer rated «understood "locked for you"» 3 of 5 (`docs/research/PILOT.md`), and the
card had no words for it.

## Decision

- The hero's action block comes before the product card in the page and on phones: headline, lead, the two buttons, then
  the requester and proof-wall links, then the card, then the explanation, the measured row and the network line. On
  laptops (1024 px and wider) the card stays in its own column beside them; only the explanation moves under the links.
- The judge guide row is one touch row high (44 px) at every width.
- The card carries one sentence under the lock bar: «Your pay is held for you before you start and released when the
  check passes.» It lives in both language files (`phone.lockedNote`).
- ADR 0013 promised the top of the card on a phone's first screen. That promise is replaced by this one: the headline,
  the main button and the requester link. The card starts right under them.
- Layout and text only. No new route, page, component or task type.

Tests: `e2e/first-screen.spec.ts` (both links fully in the first viewport, above the card on phones, guide row at most
44 px, the card's sentence, in English and Malay, on WebKit iPhone 13 and Chromium 1440). Measurements:
`docs/TEST-RESULTS.md`, «First screen on a phone».

## Undo

Revert the commit of this decision. The card returns above the buttons on phones, the guide row to 52/56 px, and the
card's sentence and its two language keys go away.
