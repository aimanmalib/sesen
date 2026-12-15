# 0023. A code map page for readers without repository access

Date: 2026-12-15 · Status: accepted · Adds a page to ADR 0019

## Context

Judges score technical soundness, and the repository may stay private until they ask for access. The evidence pages gave
them measurements and the architecture, but nothing showed how the code is divided or what the tests cover.

## Decision

`scripts/build-evidence.mjs` also writes `apps/web/public/evidence/code.html`: the tracked files as a tree, the number of
lines of every module under `apps/*/src`, every test by name under its `describe` groups, and the titles of the latest
20 decision records. Names and counts only, no source text. `scripts/code-map.mjs` collects it; the texts, the folder
descriptions and the number of decisions are in `config/evidence.json` under `codeMap`.

- Files come from `git ls-files`. A copy without `.git` (from `git archive`) uses the copy's own `.gitignore` files and
  gives the same list. Variables such as `GIT_DIR`, set when a git hook runs the tests, are dropped before each git call.
- Test names are read with the TypeScript parser, so a name in a comment or a string is not counted. A test written for
  a list of cases counts once, so the total is lower than the number the test runner prints.
- The page is committed and checked like the others: adding a file, renaming a test or changing a module's length makes
  `tests/evidence-pages.test.ts` fail until `node scripts/build-evidence.mjs` runs again. New files need `git add` first.
- A new folder under `apps/*/src` fails the build until `codeMap.areas` describes it.

## Undo

Remove `codeMap` and the «Code map» link from `config/evidence.json` and the README table, the two `codeMap` uses in
`scripts/build-evidence.mjs`, `scripts/code-map.mjs`, `tests/code-map.test.ts` and the code map rules in
`scripts/evidence-page.css`, then rebuild the pages.
