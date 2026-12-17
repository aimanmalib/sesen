# 0031. The requester loop on screen: sample sentences, a worker link, the answers table

Date: 2026-12-17. Status: accepted.

## Why

ADR 0030 let a small batch finish and let `POST /api/tasks` name a batch. A requester still could not close the loop on
screen: there was no quick way to fill a batch, no link to hand to people, and the answers were only in the downloaded
file. A judge who orders data should be able to see, in one browser, sentences go in and answers come out.

## Decision

- **Sample sentences.** «Load n sample sentences» on the new-batch form fills the items with the first
  `peminta.contoh_butir` (8) ordinary items of the chosen template (`config/tugasan/*.json`, the Sesen team's own
  sentences) and sets workers per item to `peminta.contoh_lebihan` (1). Both are config keys; the sentences are not in
  code. With 8 sentences and one worker, two tasks finish the batch. `GET /api/requester` sends them as
  `templates[].samples` (T1 as `English | A | B` lines) and `limits.sampleRedundancy`.
- **Worker link.** Each batch that has not ended shows `/work?batch=<id>&kind=<T1|T2|T3>` with a copy button. The kind
  is in the link because a task request names one kind and the server serves the linked batch only for that kind; the
  link therefore preselects it. `/work` keeps the link for the tab in sessionStorage, so it survives the wallet setup
  and a reload, and every task request sends `{kind, batch}`. The batch id is not a secret: it only puts that batch
  first for whoever opens the link (ADR 0030).
- **Answers table.** «Show answers» opens a table per batch from `GET /api/requester/batches/:id/results`: item,
  each answer with a per-batch worker number, majority, agreement. It is the export's rows plus the votes of the
  scripted live check (workers named `smoke-…`, ADR 0008), marked «scripted». Those votes stay out of the downloaded
  file and out of the majority and agreement, as before. The workspace refetches when its tab is shown again, so a
  judge coming back from the worker tab sees the new answers.
- **Wording.** «1 worker» / «{n} workers» in the batch line and the cost preview. The judge guide gains a fifth step
  on `/request`.

## Testing

The e2e server has no platform Fiber node, so the browser test (`e2e/batch-link.spec.ts`) runs the workspace, the
batch and the link on the real API and stubs the worker tab's task endpoints and the requester tab's results and
export with the answers that tab sent. The same loop on the real database, including the scripted marking and the
file, is `apps/api/test/batch-results.test.ts`. The hosted site is checked by the live run after deploy.

## How to undo

Revert the commit. The form loses the sample button, the board loses the link and the table, and the results route is
gone; batches, the export and the batch id in task requests (ADR 0030) are unchanged. The two config keys can stay.
