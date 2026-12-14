# 0019. Evidence pages as static files under /evidence/

Date: 2026-12-14 · Status: accepted

## Context

Judges score documentation, technical soundness and market viability partly from documents that live in the
repository (test results, market, architecture, pilot). The repository may stay private while the form fields are
public, so a judge without repository access had nothing to open but the app. `/evidence` answered with the app
shell, and the deck and the film had no web address.

## Decision

`scripts/build-evidence.mjs` turns the documents listed in `config/evidence.json` into HTML pages under
`apps/web/public/evidence/`, with an index page whose table maps the nine official judging criteria to exact pages and
headings. The pages are plain static files served by the existing static handler: no new app route, no client code.

- Markdown is converted with `marked` (MIT, pinned 18.4.1). Links between listed documents become links between pages;
  links to anything else in the repository become the path as plain text. Mermaid diagram sources are shown folded.
- Colours, sizes and fonts come from `apps/web/src/styles/tokens.css`, copied into `evidence.css` at build time. The
  light theme follows the visitor's system setting, since the pages have no theme switch.
- The generated HTML is committed. `node scripts/build-evidence.mjs --check` and
  `tests/evidence-pages.test.ts` fail when a document changed without a rebuild, when a criterion links to a page or
  heading that does not exist, or when the README table is missing.
- Large and derived files are copied at build time, not duplicated in git: `apps/web` runs
  `build-evidence.mjs --assets dist` after `vite build`, which writes `evidence.css` (the tokens followed by
  `scripts/evidence-page.css`) and copies `docs/deck.pdf`, `video/demo.mp4`, three font files from `@fontsource` and
  one product screenshot into `dist/evidence/`. All sources are tracked files, so the image built from
  `git archive HEAD` has them.
- `/evidence` redirects to `/evidence/` so relative links resolve inside the folder. The service worker never answers
  `/evidence/` navigations with the app shell and does not precache the pages.

## Undo

Delete `apps/web/public/evidence/`, `config/evidence.json`, `scripts/build-evidence.mjs`, `scripts/evidence-page.css`
and `tests/evidence-pages.test.ts`; remove the `--assets` step from `apps/web/package.json`, the `/evidence` redirect
in `apps/api/src/app.ts`, the two `evidence` entries in `apps/web/vite.config.ts` and the README section «Judging
criteria: where to look».
