# 0037. Preimages of paid tasks are public, with a check in the browser

Date: 2026-12-18. Status: accepted. Supersedes the "no preimage" line of ADR 0011 for paid tasks only.

## Why

The proof wall listed payment hashes, amounts and times, but a reader had to take Sesen's word that each "Paid" row was
really paid. On Fiber, a hold invoice is paid by revealing a 32-byte preimage whose sha256 is the payment hash. Once a
payment has settled, that preimage protects nothing: the money has moved for good. Publishing it lets anyone confirm
the row themselves.

## Decision

- `GET /api/live` adds `preimage` to a payment whose result is `paid` (the platform node confirmed the payment). A task
  that is locked, passed but still settling, or cancelled never carries it. Scripted runs (`smoke-...`) and tasks done
  by people are treated the same. No pseudonym, node id, key or invoice is added (an invoice carries the payee node's
  key).
- `/live` shows the preimage of each paid row, shortened, with Copy and Check. Check computes sha256 of the preimage's
  bytes with Web Crypto in the reader's browser (`apps/web/src/lib/preimage.ts`) and compares it with the row's payment
  hash, so the answer does not come from Sesen's server.
- `/evidence/proofs.html` lists the paid tasks of one export, each with its payment hash and preimage in full, a Check
  per row and "Check every row". `scripts/export-proofs.sh` reads the live database inside the app container
  (`apps/api/dist/proofs-cli.js`, read only) and writes `apps/web/public/evidence/proofs.json`; `node
  scripts/build-evidence.mjs` turns it into the page. The export is a snapshot with its time on the page; newer
  payments are on `/live`.
- Tests: `apps/api/test/live-admin.test.ts` (preimage on the paid row only; none while locked or settling),
  `apps/api/test/proofs.test.ts` (only paid tasks, each preimage hashing to its payment hash, no pseudonym, key or
  invoice), `tests/preimage-check.test.ts` (one changed character on either side fails), `e2e/live-preimage.spec.ts`
  (Check in Chromium and WebKit, a changed hash shows "Does not match").

## Undo

Drop the `preimage` field in `apps/api/src/live.ts`, the column in `apps/web/src/pages/Live.tsx`, and the `proofs`
entry in `config/evidence.json` with `apps/web/public/evidence/proofs.*`; rebuild the evidence pages and deploy. The
preimages already published stay public, which is harmless because those payments are final.
