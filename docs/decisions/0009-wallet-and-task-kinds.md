# 0009. Worker wallet, recovery file, and the T1/T3 task kinds with a practice quiz per kind

Date: 2026-12-08 · Status: accepted

## Context

PRD 3.1 step 4 and 3.2 ask for a worker wallet (balance, history with hashes, withdraw by a cooperative channel
close to a typed address, a recovery file) and three task kinds with four practice items each (PRD 7). The PRD is
silent on where the balance comes from, what the recovery file holds, how an address is checked in the browser,
and how a worker meets the practice items.

## Decision

- **Kinds.** `config/tugasan/` holds one template per kind: `t1-terjemahan.json` (English sentence, two Malay
  translations, answer `a`/`b`/`same`), `t2-rojak.json` (unchanged), `t3-niat.json` (customer message, one intent
  from the template's `niat` list; labels live in the two language files). Gold and practice T1 pairs have one
  clearly broken option, so their answer is never `same`. Batches record their `kind` (migration 3; earlier
  batches were all T2, hence the column default).
- **Practice per kind.** A worker gets paid tasks only of kinds whose four practice items they passed at
  `kuiz.ambang_lulus`. `POST /api/tasks` answers 403 `practice_required` with the kind; the task card then shows the
  practice (`GET`/`POST /api/practice/:kind`, answers kept on the server until sent; the result says which items were
  wrong). Workers already paid for a T2 task count as having passed T2 practice (migration 3), so the live smoke
  worker and early testers keep working. `POST /api/tasks` takes an optional `{kind}`; the card's kind chooser sends it.
- **Balance from the node.** The wallet shows `local_balance` of the worker's channel with the platform as the
  worker's own node reports it, plus any amount held in an unsettled task lock. The server's ledger is not shown as
  the balance: the money is in the channel, not on the platform.
- **History from the API.** `GET /api/workers/me/payments` lists passed and paid tasks (kind, amount, hash,
  times), newest first, 50 at most. No preimage is listed.
- **Withdraw.** The browser parses the typed address itself (RFC 0021 full format, bech32m; `lib/ckb-address.ts`,
  checked against CCC in tests) and asks its node for `shutdown_channel` with that lock script and the fee rate
  `pengeluaran_kadar_yuran` from config. Short and deprecated address formats are refused with a reason rather
  than resolved through a table of known scripts.
- **Recovery file.** JSON with the two node keys, the node pubkey, the network and this device's session token,
  made and read in the browser only. Restore sits on the start form: it writes the keys and session into this
  browser's storage and reloads, so the node starts with them. The file does not hold channel state; the wallet
  text says so and points to withdraw before switching devices. It is offered as the primary action once the
  worker has been paid and has not downloaded it yet (PRD 10).

## Not yet measured

Withdraw on testnet (a real cooperative close from a browser node) has not been run yet: the seed limit for the
host network was used up on 8 Dec. It is a planned live check; until then, the e2e tests cover the page side on
the stand-in node.

## Undo

Revert the commits of this change. Migration 3 only adds a column and a table; older code ignores both. Batches
of kind T1/T3 loaded meanwhile should be ended (`status = 'ended'`) before running older code, which would show
them as T2.
