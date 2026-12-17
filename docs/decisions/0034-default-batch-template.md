# 0034. The batch form opens on «English words» unless this browser practised another kind

Date: 2026-12-17. Status: accepted.

## Why

The batch form opened on the first template file (Translation). A judge who first tries the worker side passes the
practice quiz for one kind; when the batch they then make is of another kind, the batch link asks for a second practice
round before the first task. «English words» (T2) is the kind the worker task screen opens on (`TaskPanel.tsx`).

## Decision

`config/sesen.json` `peminta.templat_lalai` names the kind the form opens on (`"T2"`), sent to the browser as the
workspace's `defaultKind`. Order of choice (`apps/web/src/lib/default-template.ts`): a kind this browser's worker
already passed the practice quiz for (`skills` from `/api/workers/me`), then `peminta.templat_lalai`, then the first
template. The chosen template is listed first. The requester page waits for `/api/workers/me` before it draws the form,
so the list does not reorder under a tap.

## Testing

`tests/default-template.test.ts` covers the three cases and checks that the shipped kind has a template file;
`apps/api/test/batch-results.test.ts` checks that the workspace carries the configured kind.

## Undo

Set `peminta.templat_lalai` to `"T1"` (the old behaviour without a practised kind), or revert this change.
