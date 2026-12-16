# 0020. Landing page: measured row, film, requester price and five questions

Date: 2026-12-15 · Status: accepted

## Context

The landing page explained the worker's side and showed the proof wall, but a visitor could not see the measured
results without opening the test results, could not watch the film without the repository, and a requester found no
price and no answers to the questions workers ask first (do I need crypto, when am I paid, what if I fail the check,
who holds the keys, can I cash out). The scope freeze of 2026-12-11 allows no new routes or task types, so everything
had to fit on the existing page.

## Decision

Four parts on the existing home page; no new route, no new API endpoint:

- **Measured row in the hero.** Three figures from `docs/TEST-RESULTS.md`: 116 of 116 passed tasks paid on the first
  attempt, median 1003 ms from pass to payment, median 115 s from Start to the first paid task. They live in
  `apps/web/src/content/measured.json`, each with the line of the test results it comes from;
  `tests/home-figures.test.ts` fails when that line changes or no longer holds the figure. The row links to the
  evidence page section that explains the method.
- **Film.** `video/demo.mp4` is served from `/evidence/demo.mp4` (ADR 0019) and embedded with `preload="none"` and a
  poster frame (`docs/images/film-poster.jpg`, a still from the film, copied to `/evidence/img/` at build time), so the page
  loads no video until the visitor presses play.
- **For requesters.** What a data team gets, and one evaluation batch worked out as a sum. The inputs are config:
  `harga_kerja` in `config/sesen.json` (sen per task to the worker, items and judgments in the example batch) plus the
  existing `pertimbangan_setiap_tugasan` and `yuran_platform_peratus`, served in `/api/config`. With the current
  values: 2,000 items × 3 judgments ÷ 5 per task = 1,200 tasks × 30 sen = RM 360, + 10 % = RM 396, the same sum as
  `docs/MARKET.md`.
- **Five questions** as native `<details>` elements, in both languages. The answer about payment time reads the
  median from `measured.json`.

The invite screen also says where a judge finds the judge code (the submission's testing instructions); it is hidden
when a pilot link already filled the code.

**Ringgit on the page (PRD K-15).** K-15 says amounts are shown in CKB on testnet and never converted to ringgit or
dollars. The requester section does not convert any amount: it states the planned mainnet working price, which is
set in ringgit, and labels it as an assumption that nobody has paid, next to the sentence that every amount in this
testnet build is CKB with no value. Worker and requester screens keep showing CKB only.

## Undo

Remove `HomeFacts`, `HomeFilm`, `HomeRequesters` and `HomeFaq` from `apps/web/src/pages/Home.tsx` (and their files,
`styles/home-more.css`, `lib/pricing.ts`, `content/measured.json`), the `facts`, `film`, `buy`, `faq` and
`work.judgeHint` keys from both language files, `harga_kerja` from `config/sesen.json` and `apps/api/src/config.ts`,
the poster entry in `scripts/build-evidence.mjs`, `tests/home-figures.test.ts` and `e2e/home.spec.ts`.

## Amendment (2026-12-16)

The example batch above divided by five, all the items in a task. One of the five is Sesen's hidden check and is not
paid, so a task carries four paid judgments, the same sum the server's cost preview already used. With the current
values: 2,000 items × 3 judgments ÷ 4 = 1,500 tasks × 30 sen = RM 450, + 10 % = RM 495. `apps/web/src/lib/pricing.ts`
now divides by `pertimbangan_setiap_tugasan - 1`, the calculator says that one item of each task is a hidden check and
that a batch holds up to `kelompok_butir_maks` items (served in `/api/config`), and `tests/home-figures.test.ts` holds
the page's sum equal to `costPreview`. Undo: revert the commit that added this section.
