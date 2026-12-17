# 0018. The proof wall says how many of all locks it lists

Date: 2026-12-12 · Status: accepted

## Context

`/api/live` returns the newest `dinding.bayaran_maks` locked payments (100 in `config/sesen.json`), while its totals
count every lock. Once more tasks were locked than that, the landing page text «lists every one» and a field of 100
cells sat above totals of more than 100.

## Decision

`/api/live` adds `totals.locks`, the count of every locked task. When `payments` is shorter than that, the landing
page's proof section and the `/live` payment list show one line: «Showing the latest {shown} of {total} locked tasks»
(component `apps/web/src/components/LiveShown.tsx`, key `live.shown` in both locale files). Headings and guide text no
longer say «every payment». The limit stays in config; no number is written in the text.

## Undo

Remove `<LiveShown />` from `HomeProof.tsx` and `Live.tsx` and the `locks` field from `apps/api/src/live.ts`; the
reworded text can stay, it is true either way.

## Follow-up: every remaining copy of the claim

A sweep of the repository (`every payment`, `each payment`, `every one`, `setiap bayaran`, `setiap satu` and similar)
found the same claim in the submission text, the real/simulated table row shown on `/live` (and its copy in
`docs/REAL-VS-SIMULATED.md`), the empty proof wall message, the deck caption and the guide's wallet step. All now say
the list holds the latest payments and the totals cover all of them. The worker wallet had the same shape: it listed
the newest 50 payments with the 50 written in code; that number is now `dompet.bayaran_maks` in `config/sesen.json`.
`tests/proof-wall-claims.test.ts` fails on the claim in the locale files, README, submission, real/simulated table,
architecture notes and deck text; matches that are true (a fee on every paid task, a fixed cost per bank payout, a
character limit per item) are named in the test with their reason.

The demo video was rendered before this fix. Its proof scene still says «Every payment is listed on a public proof
wall», in the narration, the burned-in captions and `video/demo.vtt`. Captions cannot be changed alone because they
must match the audio, so that scene is voiced and rendered again in a later step; until then `video/` is left out of
the test above.

The live-site captures in the deck (slide 1) and in `docs/images/` were taken before this change was deployed, so the
proof wall heading in them still reads «Every payment, as it happened»; the page now says «Payments, as they
happened». They are captured again from the live site after the next deploy (`scripts/deck-images.py`, then the deck
is rebuilt).

Update 2026-12-12: the proof scene was voiced and rendered again with «A public proof wall lists the latest payments.»
(`docs/TEST-RESULTS.md`, «Demo video»). The narration, burned-in captions and `video/demo.vtt` no longer carry the
claim, and the test above now reads the video files too. The wall screenshots inside that scene are the same
pre-deploy captures as the deck's and are replaced at the same time.

Update 2026-12-12, after the deploy of `e936a19`: the proof wall screenshots were captured again from the live site
(`scripts/capture-video.mjs`), so the film's proof scene, deck slides 1 and 11, and `docs/images/screenshot-desktop.png`
and `phone-light-live.png` now show «Payments, as they happened». The film was rendered again with the same narration.

Amended 2026-12-17 by [ADR 0033](0033-phone-steps-and-short-wall.md): `/live` opens with `dinding.papar_baris` rows and
the line counts the rows on the screen.
