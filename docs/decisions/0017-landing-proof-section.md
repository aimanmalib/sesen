# 0017. The landing page shows the proof wall's payment field

Date: 2026-12-12 · Status: accepted

## Context

The landing page had three sections: the hero, the three steps and the real/simulated table. Judges reach the proof of
payments only through a small link in the hero. The PRD is silent on what else the landing page shows.

## Decision

A fourth section, between the steps and the table, reads the same `/api/live` the proof wall reads and shows the
proof wall's field (one cell per locked task), the latest paid task with its amount, payment hash and settle time, how
many paid tasks were scripted, and a link to `/live`. No new data, endpoint or setting: the number of payments comes
from `dinding.bayaran_maks`, the refresh period from `dinding.semak_ms`. Component `apps/web/src/components/HomeProof.tsx`,
text under `proof` in both locale files, test in `e2e/live.spec.ts`.

## Undo

Remove `<HomeProof />` from `apps/web/src/pages/Home.tsx`; the component, its styles in `home.css` and the `proof`
locale keys can then be deleted.
