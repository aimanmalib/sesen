# 0033. Phone screens: each step from its title, short setup text, ten rows on the wall

Date: 2026-12-17. Status: accepted.

## Why

On a phone a step often replaced a longer one (the quiz after the start form, the result after five sentences). The
browser kept its scroll position, so the new step opened with its title cut off or off the screen. The setup screen
opened with a long technical paragraph. `/live` drew all 100 payments and 40 funding transactions the API returns and
was 20,518 px tall on an iPhone 13.

## Decision

- `apps/web/src/lib/step-top.ts`: when a step changes, its start is brought to the top of the screen with a 16 px gap
  (`scroll-margin-top`), unless the whole step is already on the screen. It does not scroll on the first view, so an
  opened page starts at its top. Used for setup, practice, the task card, the requester workspace and a new batch. The
  site header is in the page flow, so there is no sticky bar to allow for.
- The setup lead and the «keep this page open» note are two sentences each. The rest of what they said is under
  «More» (a native `<details>`). The channel reserve sentence is not: it stays on the funding step (`setup.steps.channel.body`
  and `setup.direct.seed.body`), because a tester asked whose the rest of the channel funding was, and a hidden answer
  does not answer that (`e2e/tester-findings.spec.ts` checks it without opening «More»).
- `/live` shows `dinding.papar_baris` (10) rows of payments and of funding transactions, and as many again per tap of
  «Show more». The API still returns `dinding.bayaran_maks` / `saluran_maks` rows; the count line follows the rows on
  the screen, and the field of cells and the totals are unchanged.

## Testing

`e2e/step-top.spec.ts` checks at each step, in Chromium and WebKit at the iPhone 13 size, that the whole title is in the
upper half of the screen; `e2e/live.spec.ts` checks ten rows, the button and a height under 5,000 px.

## How to undo

Revert the commit. Raising `dinding.papar_baris` to 100 alone brings the long wall back.
