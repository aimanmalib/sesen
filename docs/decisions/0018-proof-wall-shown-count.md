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
