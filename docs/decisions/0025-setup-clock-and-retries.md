# 0025. Setup clock and automatic retries

Date: 2026-12-16 · Status: accepted

## Context

Worker setup takes about one to two and a half minutes on testnet: ready at 68.5 to 142.5 s in the live runs
(`docs/TEST-RESULTS.md`, «Direct channel funding» and H1). The setup panel showed four steps and «In progress», but
not how long was left. When a step stalled, the text told the worker to reload the page. A reload runs the same setup
again: the node keeps its store and the server keeps the seed and channel records, so finished steps are kept.

## Decision

- **Time left.** Under the setup title the panel says which step runs («Step 3 of 4») and about how long is left:
  what remains of the running step's typical time plus the typical times of the steps after it. Typical times are
  `onboarding.langkah_s` in `config/sesen.json`, from the live measurements: node 9 s and seed 10 s (direct funding,
  live runs of 2026-12-09: node 8.3 and 9.1 s, seed step 11.0 and 9.7 s); channel 63 s (median of the six channel
  steps the H1 runs record: 102.7, 87.5, 67.4, 58.7, 52.4 and 39.6 s); ready 1 s (0.0 and 0.7 s). Past a step's
  typical time the line says «taking longer than usual» with the time so far, never a negative or invented estimate.
- **Retries by itself.** Instead of «reload the page», Sesen starts setup again by itself, the same steps a reload
  runs, but on the same node in the same page, so the earlier run may still be inside a node call: after a failure a fresh run can get past (timeouts, a failed seed, the platform node not reachable), or when
  one step runs longer than `onboarding.macet_s` (300 s, about three times the slowest measured channel step). Each
  retry waits `onboarding.cuba_semula_s` seconds and shows its count («try 2 of 3»), with a «Try now» button. After
  `onboarding.cuba_semula_maks` retries the error stays with the worker's own retry button, which starts a fresh set.
  Form errors (invite, consent), limits and the pause are never retried.
- **A replaced run stops and cleans up only its own.** A reload ended the old run with the page; a retry does not, so
  the retry aborts it and the run checks after every await whether it was replaced. A replaced run sends no more
  updates to the panel, asks the API for nothing more (no seed, no signature, no funding cleanup, since the funding turn
  may now be the new run's), and on the node drops only the channel it opened itself and never got funded, by channel
  id, even when its open call fails or succeeds long after. One exception: if the seed wallet already signed its funding
  transaction, it still hands that transaction to the node, because the worker's seed row now waits for it and the new
  run picks that channel up instead of timing out. Tests: `tests/setup-replaced-run.test.ts`.
- Code: `apps/web/src/lib/setup-time.ts` (estimate, which errors retry), `apps/web/src/lib/use-setup-retry.ts`
  (the watch), `apps/web/src/components/SetupClock.tsx` (the line). No new route or page.

Not chosen: a progress bar. The four step cells already show progress; a bar would suggest more precision than four
measured medians give.

## How to undo

Set `onboarding.cuba_semula_maks` to 0 (no automatic retries; the error keeps its button), then build and deploy.
Reverting the commit removes the time line and restores the old text; the config keys go with it.
