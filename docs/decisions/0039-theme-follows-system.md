# 0039. The first visit follows the system colour scheme

Date: 2026-12-18. Status: accepted.

Supersedes: the "Dark theme" bullet of ADR 0038.

## Why

The design review asked for a dark mode designed through `prefers-color-scheme: dark`. ADR 0038 kept dark for every
visitor, including those whose system asks for light, so a phone or laptop set to light opened a dark page and the
designed light palette was only reachable through the switch.

## Decision

- A saved choice (the header switch, stored as `sesen.theme`) always wins.
- Without one, the page follows the system: `prefers-color-scheme: dark` gives the dark palette, `prefers-color-scheme:
  light` gives the light palette, and no stated preference gives dark, the product default (PRD K-14).
- The first paint uses the same rule through a short script in `apps/web/index.html`, so a light system never sees a
  dark flash before the app loads. `apps/web/src/lib/theme.ts` holds the rule for the app and follows a system change
  while no choice is saved.
- `theme-color` has one value per scheme, so the browser bar matches the page.
- Both palettes stay in `apps/web/src/styles/tokens.css`; `tests/design-contrast.test.ts` keeps text at 4.5:1 or more in
  both.

## Tests

`e2e/states.spec.ts` ("the first visit follows the system colour scheme; a saved choice wins over it": light system →
light, a system change → dark, a saved light choice survives a dark system and a reload, 320 px floor);
`e2e/floor.spec.ts` starts from a dark system before it switches to light.

## Undo

Revert this commit: `useTheme` goes back to dark unless `sesen.theme` is `light`, and `index.html` loses the first-paint
script and the second `theme-color`.
