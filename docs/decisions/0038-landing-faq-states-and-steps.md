# 0038. Landing page: FAQ for both audiences, the mark in the product, drawn empty and error states

Date: 2026-12-18. Status: accepted.

## Why

A design review of the landing page against the strongest entry in the same category found five gaps: the product in a
phone frame should carry live data on the first screen, there was no section a visitor would recognise as an FAQ, the
dark theme had no designed empty or error states, the Sesen mark appeared only in the header and footer, and the three
steps of "How a task gets paid" read as three equal cards.

## Decision

- **FAQ.** The section is titled "FAQ: what workers and data teams ask" (Malay: "Soalan lazim (FAQ): pekerja dan
  pasukan data"). Its questions are the keys of `faq.items` in the two language files, so adding or removing one is a
  text change, not a code change. A sixth question answers how a data team orders a batch.
- **Product frame.** The phone on the first screen gains the app's own top bar: the Sesen mark (the drawing in
  `brand/sesen-mark.svg`) and the number of paid tasks from `/api/live` (`totals.paid`), or "CKB testnet" before the
  first answer.
- **Steps.** The three steps stay an ordered list. Each step's top rule is the pay moving (a third filled at the lock,
  two thirds while judging, whole when the check opens it), and on a wide screen the steps descend like a staircase with
  the last one wider. No numerals are added.
- **Empty and error states.** One component (`apps/web/src/components/EmptyState.tsx`) draws the proof wall's row of
  pay squares with nothing in them. Used for an empty proof wall, an empty batch board, and `/api/live` being
  unreachable before any figures arrived. The error state says what happened and offers Reload and the exported proofs
  page. The line "these are the last figures" is shown only when there are figures.
- **Dark theme.** Dark stays the default for every visitor, including those whose system asks for light (PRD K-14:
  the interface is dark-neutral; light is one tap away and remembered). The page therefore does not switch on
  `prefers-color-scheme`; a system that prefers dark gets the designed dark palette with no flash. A test
  (`tests/design-contrast.test.ts`) reads `styles/tokens.css` and holds ink and quiet ink at 4.5:1 or more on the page,
  surface and soft-accent grounds in both themes, and text on the accent at 4.5:1 or more.

## Tests

`e2e/states.spec.ts` (error state with Reload and the proofs link, no "last figures" line without figures, 320 px;
the phone bar's mark and paid count in both languages; the staircase at 1440 px; the drawn empty board in the dark
theme), `e2e/home.spec.ts` (a heading containing "FAQ", at least five questions, one from a data team),
`tests/design-contrast.test.ts`.

## Undo

`git revert` the commit. The FAQ falls back to five worker questions, the phone loses its top bar, the steps return to
three equal columns and the empty states to a single line of text. No data or configuration changes.
