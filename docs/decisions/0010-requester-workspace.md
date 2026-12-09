# 0010. Requester workspace: secret link, two ways to add money, batches from a template, board and export

Date: 2026-12-09 · Status: accepted

## Context

PRD 3.1 step 6 and 3.2 ask for a requester screen `/request`: a workspace by secret link (no password, no e-mail),
money from (a) a Fiber invoice of the platform node and (b) a rate-limited testnet demo credit labelled DEMO, a batch
from a template with pasted lines or a CSV of up to 500 items, pay per task, redundancy (default 3), a cost preview
from config, launch / pause / end, a board (progress, spend, pass rate, agreement) and a JSONL + CSV export that
leaves out the scripted `smoke-…` workers (ADR 0008). The PRD is silent on the link format, the rate limit's shape,
what "agreement" means, how gold items enter a requester's batch, and how a Fiber invoice is credited.

## Decision

- **Secret link.** `POST /api/requesters {name}` returns a token `rq_…` once; only its hash is stored. The link is
  `/request#<token>`: the fragment never reaches a server or its logs. Opening it moves the token to localStorage
  and removes it from the address bar. Every requester call sends it as a bearer token.
- **Demo credit.** `kredit_demo_ckb` per grant; at most one grant per workspace per rolling hour and
  `kredit_demo_had_sejam` grants per hour across all workspaces (counted from `fund.demo` ledger rows). The credit
  is ledger money; the node pays workers from its own channels, so the overall limit protects that liquidity.
- **Fiber invoice.** The platform node issues an ordinary invoice (`new_invoice` with a preimage the node keeps;
  amount between `peminta.invois_min_ckb` and `peminta.invois_maks_ckb`, expiry `peminta.invois_tamat_s`). The
  workspace polls `GET /api/requester/invoices`; the server asks `get_invoice` and, on `Paid`, moves the row
  open → paid and posts `funding:fiber → requester:<id>` in one transaction, so a payment is credited once.
  Cancelled, expired or unknown invoices become `closed`. Not exercised against testnet in this slice.
- **Batches.** A template gives the kind and the hidden gold items; the requester gives the ordinary items. Pasted
  lines: T1 `English | A | B` (tab also accepted), T2 and T3 one line each. CSV: a header row naming `en,a,b` (T1)
  or `text` (T2, T3). Each problem names its line. Every gold item of the template is copied into the batch, so the
  K-8 check runs as on the team's batch. Pay, redundancy and item length are bounded by `peminta.*` in config.
  A batch starts as `draft`; launch needs money for one task (pay + fee); pause and end stop new tasks only.
- **Cost preview.** Tasks = ceil(items × redundancy / (`pertimbangan_setiap_tugasan` − 1)), because one judgment
  per task is the gold item; total = tasks × (pay + fee at `yuran_platform_peratus`).
- **Board and export.** Only judgments from passed tasks of workers not named `smoke-…` count. Majority = the most
  common canonical answer (word positions are sets); a tie at the top gives no majority. Agreement of an item =
  majority votes / all votes; a batch's agreement is the mean over items with two or more votes. Votes carry a
  per-batch worker number, never a pseudonym. CSV cells that start with `= + - @` are prefixed with `'` so a
  spreadsheet does not run them.

## Consequences

- The team's own batches (`batch-cli.js`) and requester batches share `pickTask`; a batch without money is skipped.
- The requester sees spend as pay + fee of passed tasks, and pay + fee locked in hold invoices separately.

## Undo

Remove the `registerRequesterRoutes` call in `apps/api/src/app.ts` and the `/request` route in `apps/web/src/App.tsx`.
Migration 4 only adds a column and a table; it can stay. Requester balances stay in the ledger.
