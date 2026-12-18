# Test results

Every number in the README, the deck and the video comes from this file. Each entry gives the date, the versions,
the sample size and how it was measured. A target that was missed is written down as missed.

## At a glance

Eight numbers from the sections below, each linked to its run. All on CKB testnet, whose coins have no value.

| What | Result | Run |
|---|---|---|
| First tap to first «Paid», fresh browser, no wallet | median 115.0 s, max 162.4 s, n = 10 (Chromium and WebKit, scripted) | [Live measurements H1–H3](#live-measurements-h1h3-2026-12-11) |
| «Pass» to the worker’s invoice «Paid» | median 1003 ms, p95 2719 ms, n = 116 (scripted) | [Live measurements H1–H3](#live-measurements-h1h3-2026-12-11) |
| Passed tasks paid, each matched to the node’s `get_payment` «Success» | 116 of 116 | [Live measurements H1–H3](#live-measurements-h1h3-2026-12-11) |
| Failed checks with the lock returned | 22 of 22 | [Live measurements H1–H3](#live-measurements-h1h3-2026-12-11) |
| Paid tasks whose published preimage hashes to the payment hash | 201 of 201 (export of 2026-12-18 01:49 UTC) | [Preimages of paid tasks](#2026-12-18-preimages-of-paid-tasks-checked-in-the-browser-adr-0037) |
| Fiber fee per paid task | 0 shannons in 197 of 197 (one hop, direct channel) | [Fiber fee per paid task](#2026-12-17-fiber-fee-per-paid-task-testnet) |
| Paid tasks by people outside the team | 6, from 5 people, median release 522 ms (2026-12-17 09:33 UTC) | [Pilot numbers](#2026-12-17-the-pilot-page-the-submission-text-and-the-deck-give-the-same-numbers) |
| Platform node killed during a payment, task still settled | 2 of 3 runs; run 3 failed and led to a fix that has not been run again | [Node kill test](#node-kill-test) |

## Hosting and platform node (2026-12-08)

Versions: `fnn` v0.10.1 (commit `d9b6bbd 2026-11-14`, release asset `fnn_v0.10.1-x86_64-linux-portable.tar.gz`,
sha256 `a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7`), Node 22, app commit as in `deploy/CURRENT_TAG`.

| Check | How | Result (n = 1) |
|---|---|---|
| Isolation headers on the app | `curl -sS -o /dev/null -D - https://sesen.sasateguh.com/` | `200`, `cross-origin-opener-policy: same-origin`, `cross-origin-embedder-policy: require-corp`, `x-robots-tag: noindex` |
| Link preview metadata | public metadata checker on `https://sesen.sasateguh.com/` | pass; `og:image` 87 KB |
| Both names DNS-only | `dig +short sesen.sasateguh.com sesen-node.sasateguh.com` | the host address for both (no proxy address) |
| Browser nodes can reach the platform node | WebSocket upgrade request to `https://sesen-node.sasateguh.com/` | `101` on the third try, 20 s after the route was added |
| Platform node identity | `node_info` over the internal RPC (`docker exec`) | version `0.10.1`; testnet chain hash `0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606`; announced address `/dns4/sesen-node.sasateguh.com/tcp/443/wss/p2p/QmSYqaHsR7LZPEP5KyBL4KDtmUFX2BPLmHUcH3AwrbzK21`; 2 peers (testnet bootnodes) |
| Channel auto-accept from config | same `node_info` | minimum funding `0x5f5e100` (1 CKB), accept amount `0xdf8475800` (600 CKB), as in `config/sesen.json` |
| RPC not reachable from the shared proxy network | HTTP request to `sesen-fnn:8227` from a throwaway container on that network | no answer (curl code `000`); from `sesen-app` over `sesen_int`: `200` |
| Rollback path | `deploy.sh --rollback` on the live host, then a normal deploy | previous image up and public checks passed on the first try (200 / 101) both ways |
| Treasury = node funding lock | lock args of the treasury address vs `default_funding_lock_script.args` | equal (`0xe8a4bcbace3b2838cda1e10b0b9cdff25c07f72e`) |

## Treasury (CKB testnet)

Address: `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0g5j7t4n3m9quvmg0ppv9eehljtsrlwts2q2fsu`
([explorer](https://testnet.explorer.nervos.org/address/ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0g5j7t4n3m9quvmg0ppv9eehljtsrlwts2q2fsu)).

| Date (UTC) | Event | Transaction | Balance after |
|---|---|---|---|
| 2026-12-08 00:24 | Official testnet faucet claim, 300,000 CKB (the faucet's monthly limit per address) | [`0x23ca889d13b6aea042087cfe4ce42316385c456473933501818b93a95aa8d3d4`](https://testnet.explorer.nervos.org/transaction/0x23ca889d13b6aea042087cfe4ce42316385c456473933501818b93a95aa8d3d4) | 300,000 CKB (`node scripts/treasury.mjs show`) |
| 2026-12-08 02:30 | After 10 P0 seeds (163–200 CKB each) and the platform node's side of 5 open channels; the treasury key is also the platform node's key | — | 295,256.9999413 CKB (`node scripts/treasury.mjs show`) |

The pilot target of at least 50,000 CKB in the treasury is met.

## Fiber level, P0 (2026-12-08)

How: `node spike/p0/run.mjs` (Node 22, Playwright 1.65.2 headless Chromium, `@nervosnetwork/fiber-js` 0.10.1 in the
page, the live platform node `fnn` 0.10.1, CKB testnet). The page plays the worker: fresh keys, its own node.
The script sends the seed from the treasury, the page dials `wss://sesen-node.sasateguh.com`, opens a private
channel, then makes two hold invoices for 2 CKB each; the platform node pays both, the first is settled with the
preimage and the second is cancelled. Every step's time and hash is in `spike/p0/results/<start time>.json`.
Times are from the start of the script; "lock" = platform payment sent until the worker's invoice shows `Received`;
"release" = settle or cancel call until the invoice shows `Paid` / `Cancelled` (polled every 200 ms).
Decision: [`docs/decisions/0002-fiber-level.md`](decisions/0002-fiber-level.md).

| Run (UTC start) | Browser | Seed / funding (CKB) | Seed tx | Channel funding tx | Seed sent → channel ready | Pass: payment hash, result, release | Fail: payment hash, result, release |
|---|---|---|---|---|---|---|---|
| 2026-12-08 00:49:26 | Chromium | 200 / 110 | [`0xd09cfd2f…13d5c5e2`](https://testnet.explorer.nervos.org/transaction/0xd09cfd2f33ab94bd75355a6a51dd342baa3d3cc7acba12d17a934d8c13d5c5e2) | [`0x102bc1d4…b7b47cf3`](https://testnet.explorer.nervos.org/transaction/0x102bc1d448f20d96c3253c984d542f23f7828a754a47d444c3c364abb7b47cf3) | 144 s | `0x7bdb6dc09f2261c1f0eb3c54e8ccff873112083b3b7e722530c0efa7ef5b8d0f` Paid / Success, 1.6 s | `0x4a5e62f71f032d4323ae57ea08b2f436f0dcc26c7e5b67b747df9cce2c1d3e2c` Cancelled / Failed, 0.1 s |
| 2026-12-08 00:52:32 | Chromium | 165 / 100 | [`0x4eab531b…315bde5f`](https://testnet.explorer.nervos.org/transaction/0x4eab531b32fb56c6aac9f21596835957b22e2e6e7b1d0115569c4f50315bde5f) | none | no channel: the platform node refused to auto-accept ("CKB funding amount 0 is less than required auto-accept minimum 100000000"); 15-minute timeout | — | — |
| 2026-12-08 01:34:47 | Chromium | 163 / 101 | [`0x5d1a1e4a…cad0a350`](https://testnet.explorer.nervos.org/transaction/0x5d1a1e4afbcd0917c5663d622a7f80f698030536f6aa49edc1b1160ccad0a350) | [`0x6347c0dc…1134c2fe`](https://testnet.explorer.nervos.org/transaction/0x6347c0dc3ca403124e26d16996f2b1673bd6a2d974155373a894a7101134c2fe) | 129 s | `0x4a4c6817fd4f3a3b79016ec33fe7862e45725e9c8d6489187d4389985634b686` Paid / Success, 1.9 s | `0x7436d6d6f2bc169afad209d794e9f024761065d446ccecf0e74d6b536b106b6b` Cancelled / Failed, 0.6 s |
| 2026-12-08 ~01:08 and ~01:21 | WebKit (iPhone 13 profile) | 200 / 110 | sent and committed both times | none | no channel in either attempt: stopped at funding negotiation; first attempt, the platform node's CKB RPC calls failed 5 times (`error decoding response body`); second, no error and no progress for 12 minutes; both runs stopped by hand, so no result file | — | — |
| 2026-12-08 01:56:06 | WebKit (iPhone 13 profile) | 163 / 101 | sent and committed | none | no channel: the platform node's funding failed 5 times with `error decoding response body`; run stopped by its time limit, so no result file | — | — |
| 2026-12-08 02:13:40 | WebKit (iPhone 13 profile) | 163 / 101 | sent and committed | none | after the CKB RPC change below: both sides reached funding-transaction collaboration, the platform node sent its last message, the page's node logged nothing more after a 15 s gossip-store warning; run stopped by its time limit | — | — |
| 2026-12-08 02:23:46 | WebKit (iPhone 13 profile) | 163 / 101 | [`0x577fc2e1…a8c11853`](https://testnet.explorer.nervos.org/transaction/0x577fc2e1bf7995fd9311947c7a7460a6d8345996fe4a4aa3c1520c72a8c11853) | [`0x6f777906…b3f2e537`](https://testnet.explorer.nervos.org/transaction/0x6f777906ed482ee8fefe4d507a44bc4ad12d1032065f7c84fec06ac2b3f2e537) | 83 s | `0xc301656700668154ed412d5a59434961bdb926777baa04ce80d8d4061a9483d6` Paid / Success, 0.8 s | `0x2c6d3f7e4b49aa58f5de03cf62b867ade6da9e5e361359e19fd05895bba8d85c` Cancelled / Failed, 0.2 s |
| 2026-12-08 02:25:33 | Chromium | 163 / 101 | [`0xfddb13af…cbb15285`](https://testnet.explorer.nervos.org/transaction/0xfddb13affb6ed314a5877c6132e704956580344ce421a53734f4ff9ccbb15285) | [`0x17cc5c36…0eeadc1e`](https://testnet.explorer.nervos.org/transaction/0x17cc5c36361782f36343366fdc7a8066b043e2b036e55b49dfc1729d0eeadc1e) | 97 s | `0xb48c5e9e7f1cd2995f8068383dd09f7ab91d4689599872eb9e6cb3b1d807d939` Paid / Success, 0.6 s | `0xa3c06a5477eb4b6990c7fa6cad297e0bd3633f4b324d348c9f23c4e52a7b931b` Cancelled / Failed, 0.2 s |
| 2026-12-08 02:27:43 | WebKit (iPhone 13 profile) | 163 / 101 | [`0x269aa600…d5a21a13`](https://testnet.explorer.nervos.org/transaction/0x269aa600e376681f78de698234fb1ff0132608024de6084252bcfbb9d5a21a13) | [`0xb7007c0f…0413ccf2`](https://testnet.explorer.nervos.org/transaction/0xb7007c0f098f297449b17222ecf663250bf821dce19e98b664c5650e0413ccf2) | 99 s | `0xc4c17fc998eacfe66b0ab30642067ed7670df8c0c23a690408646bb65c815a12` Paid / Success, 1.0 s | `0x2481e3f7613fa4e7ab031224975f712024ece26fc2a6b68222c8165374b8f3bd` Cancelled / Failed, 0.5 s |

Breakdown of the 163 / 101 run: seed committed 43 s after sending; peer connected 3 s later; channel ready 83 s
after the open request; worker change after funding 61.99999536 CKB; lock times 1.0 s (pass) and 19.8 s (fail).
Opener reserve: funding 110 left 10 CKB spendable, 101 left 1 CKB, 100 left 0 (refused).

Runs from 02:23 on use two changes ([`docs/decisions/0004-webkit-funding.md`](decisions/0004-webkit-funding.md)):
the CKB RPC is `https://testnet.ckbapp.dev/` instead of `https://testnet.ckb.dev/`, and the page's node does not sync
the network graph (`sync_network_graph: false`). Why the RPC change: the platform node reads the genesis block
(2,327,196 bytes) on every channel funding. Measured from this host with `curl` on 2026-12-08 between 02:05 and
02:10 UTC: `testnet.ckb.dev` 7.2 s, 47.5 s, 13.0 s, one cut off at 60 s and two at 30 s; `testnet.ckbapp.dev`
0.8 s, 1.5 s and 3.6 s. In these three runs: seed committed 28–32 s after sending; lock 0.7–1.0 s.

Level used: **L1**, in Chromium (n = 3 runs, all passed) and WebKit, iPhone 13 profile (n = 2 runs, all passed, both after
the two changes).

## API core without network (2026-12-08)

Versions: Node 22.23.5, Vitest 5.1.2, better-sqlite3 13.2.0; stand-in Fiber adapter (`apps/api/test/support/mock-fiber.ts`).
How: `npx vitest run apps/api` on the build host.

| Check | Result |
|---|---|
| API test files / tests | 6 files, 47 tests (API only), all passed |
| Ledger after pass, fail, expiry and abandon flows | every transaction sums to 0, ledger total 0, lock account 0 after reconcile |
| No preimage before pass | every registered route × 4 payloads, in states requested, locked, failed, abandoned, expired: no preimage, no gold answer; audit log clean; positive control sees it once passed |
| Second task while one is active | refused (HTTP 409) and by the database unique index |
| Production + stand-in adapter | `buildApp` throws `AdapterNotAllowedError` |
| Sabotage: gold rule removed from `check.ts` | 3 tests red (rule test, preimage on failed task, end-to-end fail flow) |
| Sabotage: preimage shown in any state but requested | 6 tests red (5 preimage tests, one per state, + end-to-end fail flow) |
| Two invoices for one task at once, node waits 50 ms (ADR 0006) | one 200, one 409; lock holds pay + fee once |
| Two workers, requester funded for one task, node waits 50 ms | one 200, one 409 `insufficient_funds`; requester balance 0, never negative; one payment sent |
| Requester funded for one task, second worker asks | `no_task_available` |
| Node refuses the payment, or `sendPayment` throws before the node records it | reservation returned; task takes a new invoice |
| Same three concurrency tests on the 0005 code | 3 tests red |

## Worker onboarding, level L1 (2026-12-08)

Build `c162b3263d05` deployed to https://sesen.sasateguh.com. Live runs: `SESEN_INVITE=<code> node scripts/asap-hidup.mjs
[--browser webkit]` from the host, a fresh browser profile each run; times are seconds from pressing "Start setup".
Both transactions were then read back from the CKB testnet RPC (`get_transaction`).

| Run (UTC) | Browser | Node started | Seed committed | Channel ready | Platform confirmed | Seed tx | Channel funding tx |
|---|---|---|---|---|---|---|---|
| 2026-12-08 03:51 | Chromium 1440 | 9.8 s | 32.3 s | 93.2 s | 93.3 s | [`0x37c631ac…dd91575`](https://testnet.explorer.nervos.org/transaction/0x37c631aca233f0509466c4c1b6b03ea158c4ce0add7551b7d434a440ddd91575) | [`0x28950856…6586551a`](https://testnet.explorer.nervos.org/transaction/0x289508562d65a8c097c3675d1d187947291a5e6a0f2f00e4b552cef56586551a) |
| 2026-12-08 03:53 | WebKit, iPhone 13 profile | 17.0 s | 59.0 s | 150.3 s | 150.3 s | [`0x23e98a0a…a2fd7d74`](https://testnet.explorer.nervos.org/transaction/0x23e98a0ada60a1a79dd1d2c9fd5f42b3f9a23bcf47a707a803579c38a2fd7d74) | [`0xb19d25dd…bf3b11da`](https://testnet.explorer.nervos.org/transaction/0xb19d25dd8c7db8c38d118c540ad55a213581f6fc51a77d8b9e3d9e12bf3b11da) |

n = 2 live runs (one per browser). A third Chromium run from the same host at 2026-12-08 04:01 UTC, after redeploying
`5787fa236d88`, was refused at the seed step with "Too many setups from this network today": the per-network limit
(`benih_had_setiap_ip_sehari` = 2) working live, nothing sent. Server records after both: 2 seeds `confirmed`, 2 channels `ready` with funding tx.

Seed wallet (ADR 0007): funded from the treasury with 60 cells of 300 CKB in
[`0x41099447…0d8c592c`](https://testnet.explorer.nervos.org/transaction/0x41099447109ac177990543e34a8b1e089ad271f10dd36a2d9a1f2e660d8c592c);
after the two runs: 17,673.99999028 CKB in 59 cells (`node scripts/seed-wallet.mjs show`).

| Check (Vitest, stand-in seed wallet and node) | Result |
|---|---|
| API test files / tests | 8 files, 67 tests (API only), all passed (`apps/api`) |
| One seed per worker, also with two requests at once | one send |
| Lock other than the standard single-key lock | 422 `lock_not_allowed`, nothing sent |
| Per-network and daily limits from config, rolling 24 h | third request 429; other network and next day pass |
| Failed send | 502, marked failed, retry allowed, not counted |
| Production + stand-in seed wallet | `buildApp` throws `AdapterNotAllowedError` |
| fnn adapter against a stub RPC with v0.10.1 response shapes | parse, send, unknown hash = null, channel + funding tx |
| Sabotage: per-network limit check removed | 1 test red |
| Sabotage: "already seeded" checks removed | 2 tests red |

Browser (Playwright, stand-in node, stubbed onboarding endpoints): `e2e/onboarding.spec.ts` 5 tests × Chromium 1440 +
WebKit iPhone 13 = 10 passed: form to ready with both transaction links, quiz below and at the pass mark, wrong
invite back to the form, resume after reload, 320 px in Malay without overflow.

Start form layout fix (2026-12-08, `f6fbbf9`): the hero canvas and the form labels shared the class `.field`, so on
`/work` the inputs were absolutely positioned across the whole viewport behind the page. New test "the start form
shows its labels and inputs inside the form column" (input inside the form box, under 700 px wide, the element on
top at its centre): red on the old code (input x = 0 in both browsers, 2 failed), green after the rename (2 passed);
the onboarding file is now 6 tests × 2 browsers = 12 passed. Live after deploy `sesen@f6fbbf985670`: both inputs
544 px wide inside a 544 px form at 1440 (Chromium) and 358 px inside 358 px on iPhone 13 (WebKit), on top, no
horizontal overflow.

## First paid task, level L1 (2026-12-08)

Live smoke `SESEN_INVITE=<code> node scripts/asap-hidup.mjs --profile <dir>` from the host against
https://sesen.sasateguh.com and CKB testnet. Batch: `t2-rojak` loaded with `batch-cli.js load`, team balance
300 CKB (`batch-cli.js fund`). Pay 2 CKB per task, fee 10 %, minimum task time 15 s (config). The smoke answers gold
sentences from the template and waits past the minimum time; the failed check is "Show me a failed check" pressed
on the first sentence. Settle time = platform `paidAt - decidedAt` (decision to `get_payment` Success).

| Run start (UTC) | Build | Browser | Onboarding | Paid task: payment hash | Settle | Failed check: payment hash | Reason shown |
|---|---|---|---|---|---|---|---|
| 2026-12-08 06:02 | `99658321351e` | Chromium 1440, fresh profile | ready at 77.4 s; seed [`0xa2d31fff…092714b5`](https://testnet.explorer.nervos.org/transaction/0xa2d31fff3595b6f6e91a2d719e9e347473d7a0e110d8e07a48d89760092714b5), channel [`0x3a9708ab…83e09b42`](https://testnet.explorer.nervos.org/transaction/0x3a9708abed32407b771907f542ca5e8f644aad70a75d0b309a8be1bc83e09b42), both committed | `0xa3f1ff51ba24682a5f8b2c3bc199b623962079b9a21e6f5c468330dcdd14ffbd` | 520 ms | `0x8e34780a28e846ac988a602e05c3c6d8d472b08e0f74f65db60b8d3b830fb20f` | not every sentence was answered |
| 2026-12-08 06:05 | `99658321351e` | Chromium 1440, same profile (resumed) | resumed, no new seed | `0x490168d51fa924ccaee3c73ca0f5eed6edf973f2baeb7f4a858e81499bb7aa31` | 494 ms | `0x772cbb3f58864609db7898113b8d802e648f2c123eb52f664a6bbd230aac466e` | not every sentence was answered |
| 2026-12-08 06:17 | `828740df5eb0` | Chromium 1440, same profile (resumed) | resumed, no new seed | `0xb247253ec86ad2e03f21abbfc9cae34fe957994ebe72ce3edf94a920fb694109` | 503 ms | `0x4dc7b8c50c157a3cca831e1ce54cd9189bd07beab706fcea6181cb482ea802ce` | not every sentence was answered |
| 2026-12-09 08:07 | `03e08e232bbf` | WebKit iPhone 13, fresh profile, new invite code | ready at 115.7 s; seed [`0x0607f16d…9e48b2a3`](https://testnet.explorer.nervos.org/transaction/0x0607f16dfe91726ac2124744a7acbb557b9c2c07731bb514221187d19e48b2a3), channel [`0x3c68b95f…e1534c5ba5`](https://testnet.explorer.nervos.org/transaction/0x3c68b95f4b7fd27d44c1841437044d01301d7892707c27bdc63844e1534c5ba5), both committed; eligibility quiz and T2 practice passed | `0xfb05806c769ac3f5aa0c141e2df4fb38e68fa4f347979e8cc25970f7452ba6fb` | 1750 ms | `0x20c6a767339e4fd4f4f6f9e6ab6dabd86e17e98dffcedecc865913bf13b1c415` | not every sentence was answered |

n = 4 runs (3 Chromium, 1 WebKit), all PASS (rc 0). Read back from the platform node (`get_payment`): first run's
paid hash `Success`, failed hash `Failed`; WebKit run's paid hash `Success`, failed hash `Failed`. Platform ledger after the first run: every lock account 0, ledger total 0, worker 2 CKB,
fee 0.2 CKB; team balance after the three runs 293.4 CKB (3 × 2.2 CKB).

The first attempt at 05:56 UTC (build `af1c850b0b17`) did not lock: fnn answered `send_payment` with `Created` and
the API accepted only `Inflight`/`Success`, released the reservation and showed "could not lock the pay" (nothing
moved). Fixed in `c98ea56`; the test node now answers
`Created` by default (11 tests red on the old code).

WebKit (iPhone 13) on testnet, 2026-12-09 08:07 UTC: `SESEN_INVITE=<new code> node scripts/asap-hidup.mjs --browser webkit`
with a fresh browser (no profile), on the live build `03e08e232bbf`. Step times from start: node 18.0 s, seed 42.3 s,
channel 114.2 s, ready 115.7 s, quiz 119.8 s, practice 127.7 s, paid 153.1 s, failed check 163.4 s; no page errors.
n = 1 run. The higher settle time than the Chromium runs (1750 ms against 494–520 ms) is one sample, not a WebKit
measure; H1 timing with n = 10 is in «Live measurements H1–H3».
WebKit also runs the task card in the browser tests (stand-in node): `e2e/task.spec.ts` on Chromium 1440 + WebKit iPhone 13.

| Check | Result |
|---|---|
| API (Vitest, stand-in node) | 9 files, 73 tests (API only), all passed |
| Browser task logic (Vitest) | settle only with the preimage; failure cancels; reload finishes a pass; leave abandons + refunds |
| Paid tasks before the quiz | 403 `quiz_required` |
| Template loader | gold word missing, short quiz, repeated sentence refused; gold = every position of the word |

## Proof wall, judge guide and admin (2026-12-09)

Build `sesen@7d04cf77d280` (commit `7d04cf7`), CKB testnet, measured 2026-12-09 ~02:35 UTC from the host.

| Check | How | Result |
|---|---|---|
| `/live`, `/how`, `/real`, `/work` | `curl -o /dev/null -w %{http_code}` | 200 each; COOP `same-origin`, COEP `require-corp`, `x-robots-tag: noindex` |
| Proof wall data | `curl https://sesen.sasateguh.com/api/live` | 8 locked tasks from the first paid task runs above: 4 paid, 4 locks cancelled, 4 channels with funding transactions; all 8 from the scripted live check (`automated: true`); paid hashes include `0xa3f1ff51…14ffbd` with settle 520 ms; no `preimage` in the body |
| Proof wall in a browser | Playwright against the live domain, Chromium 1440 and WebKit iPhone 13 | 8 payment rows each, no horizontal overflow, no page errors |
| Admin without a login | `curl /admin`, `curl /admin/api/status` | 401 with a Basic challenge |
| Admin with the login from `.env` | `curl -u … /admin/api/status` | 200: node reachable, fnn 0.10.1, 10 channels, 3 peers; worker channels 4 ready of 4; seeds in 24 h 4 of 40; not paused |
| Link preview | `meta-awam https://sesen.sasateguh.com/` | rc 0 (og:image 87 KB) |

Tests (stand-in Fiber node): Vitest `apps/api/test/live-admin.test.ts` 8 (wall without preimage/pseudonym/key, scripted
runs marked, funding transactions limited by config; 401 on page and API, 503 without a login configured; invite
codes open sign-up while the gate is on; pause stops seeds and tasks and shows in `/api/config`; removing the pause
check from new tasks = 1 red). Playwright `e2e/live.spec.ts` 6 × 2 browsers: judge path from the guide to a paid task,
the wallet and the payment on the wall, timed under 5 minutes; guide open on first visit, hidden for good, reopened
from the footer; wall refresh with one new cell; empty wall on the real API; How it works / Real and simulated in
both languages; admin 401, pause and resume, invite code; floor at 320 px. Floor spec now also covers `/live`,
`/how`, `/real`.

## Requester funding, withdrawal and team batches (2026-12-09)

Build `sesen@7d04cf77d280` for the two live checks (02:27–02:36 UTC), then `sesen@af7db1b7090b` (status text only).
CKB testnet, from the host. n = 1 each.

**Requester funding** — `node scripts/requester-funding.mjs --ckb 50`: a workspace made through `POST /api/requesters`
asks the platform node for a 50 CKB invoice; a different Fiber node pays it. The payer is a fresh in-browser node
(Chromium, `spike/p0/harness.mjs`) seeded 222 CKB from the treasury, with its own 160 CKB channel to the platform node.

| Step | Time from start | Result |
|---|---|---|
| Invoice issued by the platform node | 0.8 s | payment hash `0x230874463490e462a0551c01de569d6bacc8707689edbc187d902331ee68461a` |
| Payer seed committed | 46.5 s | [`0x1aea2c7c…0adcf74e`](https://testnet.explorer.nervos.org/transaction/0x1aea2c7cc7466832e8b9a4abeeebee2944a1d53024ecce69c6c553200adcf74e) |
| Payer channel ready | 96.2 s | funding [`0x80715ced…942d370d`](https://testnet.explorer.nervos.org/transaction/0x80715ced3aacf974a9dc86cb6fb7ad6c55c50b56402f6d87ec91066c942d370d); payer 60 CKB spendable |
| Payment sent → `Success` on the payer | 96.8 s → 97.5 s | 0.7 s |
| Workspace credited | 97.7 s | invoice `paid`, balance 50 CKB; a second refresh leaves it at 50 CKB (credited once) |

**Withdrawal** — `node scripts/withdraw-live.mjs --profile <kept smoke profile>`: the Chromium smoke worker from
"First paid task" opens `/work`, the wallet shows 9 CKB, Withdraw to the treasury address
`ckt1qzda0cr0…2q2fsu`.

| Step | Time from start | Result |
|---|---|---|
| Wallet shown, Withdraw pressed | 13.1 s → 13.8 s | "Withdrawal started" notice |
| Platform node sees the channel `Closed` | 74.7 s | channel `0xf7d23f57…`, closing transaction [`0x4722d02e…92af1ac7`](https://testnet.explorer.nervos.org/transaction/0x4722d02e09f6baf8e0eb673f3afee5ee4ba578dbaf580ef4ba64b40392af1ac7) |
| Closing transaction committed | 75.2 s | block 23326041; input = the worker's channel funding `0x3a9708ab…83e09b42`; outputs 108.99999472 CKB (worker: 9 CKB balance + its 100 CKB opening reserve, less a 0.00000528 CKB fee) and 592 CKB (platform side) |

Both outputs pay the same lock because the address typed was the treasury, which shares its key with the platform
node; the worker's output is the one that is not the platform's balance plus reserve.

**Team batches** — `batch-cli.js load t1-terjemahan`, `load t3-niat`, `fund 1 330` in the app container. Cost per
batch from config: 100 ordinary items × redundancy 3 / 4 ordinary items per task = 75 tasks × (2 CKB pay + 10 % fee)
= 165 CKB. `batch-cli.js list`: batches 1 (`t2-rojak`), 2 (`t1-terjemahan`), 3 (`t3-niat`) running, 112 items each
(100 + 12 gold), team balance 621.2 CKB. Worker skills in the live database: the smoke worker that was paid for T2
holds `T2`; the four never paid hold none (migration 3 rule).


## E2E stability: quiz on phones (2026-12-09)

Repeated Playwright runs on a Depot Sandbox from a clean `git archive` copy, `CI=1` (2 workers for the suite, 4 for
repeats). Decision and cause: ADR 0012.

| Code | Check | n | Failed | Run |
|---|---|---|---|---|
| `2ab59b7` (setup above quiz) | WebKit iPhone 13 quiz test | 40 | 2 | `berat-20261209-030115-07dc` |
| `2ab59b7` | full suite | 3 | 1 | `berat-20261209-030115-07dc` |
| `2ab59b7` | WebKit iPhone 13 quiz test | 100 | 6 | `berat-20261209-033857-044c` |
| `03e08e2` (quiz first) | WebKit iPhone 13 quiz test | 100 | 0 | `berat-20261209-072942-ed9e` |
| `03e08e2` | quiz position test, Chromium + WebKit at 390 × 844 | 80 (40 each) | 0 | `berat-20261209-072942-ed9e` |
| `03e08e2` | full suite (70 tests) | 3 | 0 | `berat-20261209-072942-ed9e` |

Quiz position test on the old order (host, n = 1 each): the quiz moved 596 px (Chromium) and 660 px (WebKit) while
setup finished; limit 1 px. On `03e08e2`: 0 px.

Live `sesen@03e08e232bbf`, WebKit iPhone 13, API stubbed in the browser so no worker or seed is created: quiz top at
y = 818 px, setup panel at y = 1461 px, no horizontal overflow. Desktop 1440 (local build): quiz and setup side by
side in two columns (x = 654 and x = 100, same top).

## Judge guide on phones (2026-12-09)

Local build with the stand-in Fiber node (`SESEN_FAKE_NODE=1`), first visit to `/`, guide open, Playwright 1.65.2,
WebKit with the `iPhone 13` device profile: viewport 390 × 664 (the screen less the status and Safari bars), n = 1 per
row. Decision: ADR 0013. Page pixels from the top; the first screen ends at 664 px.

| Code | Language | Guide | Headline bottom | Frame top | Amount row bottom | Hash row bottom | Frame bottom |
|---|---|---|---|---|---|---|---|
| `9095bac` (full list) | EN | 65–371 px | 620 px | 761 px | 816 px | 864 px | 1108 px |
| `9095bac` (full list) | BM | 65–377 px | 573 px | 743 px | 798 px | 846 px | 1090 px |
| this change | EN | 65–118 px | 351 px | 484 px | 539 px | 586 px | 830 px |
| this change | BM | 65–118 px | 298 px | 460 px | 515 px | 563 px | 807 px |

On `9095bac` no part of the phone frame was on the first screen. With this change the frame's top (state, amount,
lock bar, payment hash) is on it in both languages; the frame is 346 px tall, so its lower part (sentence, answer
count, stamp) is below the fold and the whole frame does not fit under the four-line headline at the token size.
At 320 px wide in both languages and both themes the row fits with no horizontal overflow (`scrollWidth` −
`clientWidth` = 0). `e2e/live.spec.ts`: 14 of 14 passed (Chromium 1440 and WebKit iPhone 13); the fold test holds the
headline, amount row and hash row at or above the device viewport height in both languages, and failed on `9095bac`.

## Pilot mode, metrics script and rollback across a schema change (2026-12-09)

Decision: ADR 0014. Times UTC.

**Tests.** Vitest `apps/api/test/pilot.test.ts` 12 passed (pilot code without consent = 422 `consent_required` and the
code keeps its use; ordinary codes need no consent; survey opens after the configured paid tasks, answered once,
five kinds of bad answers rejected with nothing stored; non-pilot workers refused; metrics split pilot / automated /
other with H2 median and p95 = 600 ms on a frozen clock, H3 paid 2 of 2, 1 not passed with its lock returned; a
not-passed task whose lock is still held is counted as still locked). `migrations.test.ts` 4 passed (migration 6
stepped down keeps workers and invite codes, migrates up again; a step below a migration without a down step is
refused and changes nothing). `live-admin.test.ts` adds the admin pilot code test; `tests/web.test.ts` checks every
survey question id in config has words in both languages. Playwright `e2e/pilot.spec.ts` 12 of 12 (6 tests × Chromium
1440 and WebKit iPhone 13: consent required before setup, a typed pilot code brings consent back, the survey, no
survey outside the pilot, 320 px in Malay, admin pilot code with link); with `wallet`, `task` and `request` specs in
the same run 34 of 34.

**Live.** Deployed `sesen@b90bdac4c690`, then `sesen@45263f25670d`; `meta-awam` passed both times. A pilot code made
with `invite-cli.js pilot` on the production container: sign-up without consent → HTTP 422, with consent → 201 (the
check worker is named `smoke-…`, so it counts as automated). `bash scripts/pilot-metrics.sh` on the production
database, 09:33 (no pilot participants yet):

| Cohort | Workers | Paid workers | H2 n | H2 median | H2 p95 | H3 passed | H3 paid | Not passed | Lock returned | Still locked | Judgments |
|---|---|---|---|---|---|---|---|---|---|---|---|
| pilot | 0 | 0 | 0 | none | none | 0 | 0 | 0 | 0 | 0 | 0 |
| automated | 8 | 2 | 5 | 503 ms | 1750 ms | 5 | 5 | 5 | 5 | 0 | 25 |
| other | 0 | 0 | 0 | none | none | 0 | 0 | 0 | 0 | 0 | 0 |

H2 here is n = 5 scripted runs, far below the PRD's n ≥ 100; it is not the H2 result.

**Rollback.** With `sesen@45263f25670d` live (schema 6), `bash deploy/deploy.sh --rollback` to `03e08e232bbf`
(schema 5): the app was stopped, `before-rollback-20261209T093153Z-schema-6.db` written to the data volume, the schema
stepped down to 5, and `03e08e232bbf` came up healthy, public check 200 + WSS 101 on the first try; the database still
held all 7 workers and 11 tasks. Redeploying `45263f25670d` migrated it to 6 again (`db-cli.js schema` = `6 6`).

**Treasury.** `node scripts/treasury.mjs show`, 09:22: 274,135.99984767 CKB on testnet, above the 50,000 CKB the PRD
asks for before the pilot (Q5); seed and channel sizes unchanged.

**Video frames.** `scripts/capture-video.mjs` against the live site: 18 frames (WebKit iPhone 13: home, work, pilot
consent, live; Chromium 1440: home, live, how, real, request; each dark and light), every page HTTP 200 with no
horizontal overflow and no page errors. The frames stay outside the repository (they show live data).

## Direct channel funding, stretch S2 (2026-12-09)

What: seed and channel open as one transaction (ADR 0015). fiber-js 0.10.1, `fnn` 0.10.1, CKB testnet,
`dana_pekerja_ckb` 101, signing cap 101.1 CKB.

**Spike** (`node spike/p0/s2.mjs --browser <engine>`, result files in `spike/p0/results/s2-*.json`), n = 2:

| Run (UTC start) | Browser | Funding tx (one transaction) | Seed wallet gave up | Channel ready (from start) | Pass payment | Release |
|---|---|---|---|---|---|---|
| 2026-12-09 09:49 | Chromium | [`0x7bb5d7ba…81f74fdf`](https://testnet.explorer.nervos.org/transaction/0x7bb5d7babdfe729d05ab768f72e08a7d7b43579ea54b85a455e4575381f74fdf) | 101.00000464 CKB | 64.9 s | `0xc80f6c0e…8c30d6b6` Success | 306 ms |
| 2026-12-09 09:50 | WebKit iPhone 13 | [`0x0195c2b6…2f3d1ae0`](https://testnet.explorer.nervos.org/transaction/0x0195c2b6699a6090dd0f8d05d6379ce4ca0b03e7f918b4d3fac94dfd2f3d1ae0) | 101.00000464 CKB | 93.0 s | `0x1657753f…8e32bafc` Success | 324 ms |

**Live app** after deploy `sesen@fef536907e91`: `SESEN_INVITE=<new code> node scripts/asap-hidup.mjs --browser <engine>`,
fresh browser, n = 1 per engine, both PASS. The setup panel's seed and channel steps link the same transaction, and
the script checked it committed on chain.

| Run (UTC) | Browser | Funding tx | Node | Seed step | Channel | Ready | Paid (settle) | Failed check |
|---|---|---|---|---|---|---|---|---|
| 2026-12-09 10:04 | Chromium 1440 | [`0x1eda1f13…0a7df0e7`](https://testnet.explorer.nervos.org/transaction/0x1eda1f1356b06fe7b03eb1b2afdcec0162266aa9e5b7b4211754f99c0a7df0e7) | 8.3 s | 19.3 s | 79.9 s | 79.9 s | 101.6 s (513 ms) | 103.4 s |
| 2026-12-09 10:06 | WebKit iPhone 13 | [`0x0ded2e2b…d218c52d`](https://testnet.explorer.nervos.org/transaction/0x0ded2e2bc816b630a40b3dffff4be6fd083ed288793c9540070dc602d218c52d) | 9.1 s | 18.8 s | 67.8 s | 68.5 s | 96.2 s (1190 ms) | 99.6 s |

Before S2, with the separate seed: ready at 77.4 s (Chromium, 2026-12-08 06:02) and 115.7 s (WebKit, 2026-12-09
08:07), one run each. One run per engine on each side is not enough to state an H1 change; the H1 measurement with
n = 10 is still to come. What S2 changes for certain: one on-chain transaction per worker instead of two, and the seed
wallet gives up 101 CKB per worker instead of 163.

**Tests.** API (Vitest, stand-in seed wallet): `apps/api/test/direct-funding.test.ts` 7 tests (sign once within the
cap, one turn at a time and none while a seed-wallet transaction is unconfirmed, the turn lapses, over-cap refused and
the seed follows, abandon, unseen after `sabar_s` = failed, limits/pause/off). Browser flow (Vitest, stand-in node):
`tests/direct-funding.test.ts` 5 tests (one transaction for both steps; fallback when busy, when the node cannot open,
when it cannot broadcast; pause shown, never asked when off). Playwright `e2e/onboarding.spec.ts` adds the direct path;
`onboarding`, `wallet` and `pilot` specs on Chromium 1440 + WebKit iPhone 13: 38 of 38. Setup panel at 320 px:
`scrollWidth <= clientWidth` in both engines.

## Requester withdrawal, stretch S3 (2026-12-09)

What: a requester takes unused Fiber-funded money back by pasting an invoice from their own Fiber node (ADR 0016).

**Live** after deploy `sesen@7b95db8eb21e` (2026-12-11 19:52 UTC, CKB testnet, Chromium, n = 1):
`node scripts/requester-funding.mjs --ckb 50 --withdraw-ckb 25`, PASS. A fresh in-browser node, seeded by
[`0x412c2b52…6fc18c2d`](https://testnet.explorer.nervos.org/transaction/0x412c2b522371bcfad9d521f1075b4aa65c98db199e18ed91e26a8b626fc18c2d)
with its own channel to the platform node
([`0x7af6b57e…5d5694d44`](https://testnet.explorer.nervos.org/transaction/0x7af6b57e7376fe6a2b0c797cc242244adf084782ea3adfd31f70dda5d5694d44),
ready at 108.0 s), paid the 50 CKB funding invoice (`0x57fe90db…3f840b02`, Success at 109.3 s); the workspace read
50 CKB once, also after a reload. It then invoiced the workspace for 25 CKB (`0x6749780d…84bb2075`); the platform
node paid it (received and settled 0.65 s after the request), the withdrawal read "paid" at 112.1 s and the balance
25 CKB. One run is a working check, not a timing claim.

**Tests.** API (Vitest, stand-in node): `apps/api/test/withdrawals.test.ts` 6 tests (lock then pay out on `Success`
with a balanced ledger and the same invoice refused twice; money back on `Failed`; refused when larger than the Fiber
money in, demo-only, a foreign currency, the platform's own invoice, below `keluar_min_ckb`, not an invoice; capped at
the balance after spending; a `send_payment` error settles from `get_payment`, and an unseen payment fails only after
`keluar_sabar_s`; empty invoice). The whole API suite: 16 files, 134 tests, all passed. Browser (Playwright, stubbed
node routes): `e2e/request.spec.ts` "takes unused Fiber money back", Chromium 1440 + WebKit iPhone 13, 2 passed, 320 px
without overflow.


## Live measurements H1–H3 (2026-12-11)

Live `sesen@9f6ad9a56054` (commit `9f6ad9a`) on `https://sesen.sasateguh.com`, CKB testnet, fnn v0.10.1, level L1
with direct channel funding (ADR 0015). Times UTC. All runs are scripted (`scripts/asap-hidup.mjs`); their workers are
named `smoke-…` and are counted as `automated`, never as people. No pilot participant took part (see
`docs/research/PILOT.md`).

**H1 — start click to first `Paid`, fresh browser, no wallet** (target: median ≤ 150 s, aim ≤ 120 s; PRD asks n = 10).
`SESEN_INVITE=<code> node scripts/asap-hidup.mjs --browser chromium|webkit`, each from an empty browser profile, run
from the hosting server between 18:39 and 18:52. «Click → paid» = the `task_paid` step minus the `started` step (the
script's own clock starts before the page loads); it includes setup, the 4-question quiz, the 4 unpaid practice items
and the 15 s minimum task time from config.

| Run | Browser | Ready (s) | Click → paid (s) | Settle (ms, worker side) | Seed + channel funding tx |
|---|---|---|---|---|---|
| 1 | Chromium 1440 | 124.0 | 146.7 | 801 | `0x2ee2e86d08…` |
| 2 | WebKit iPhone 13 | 129.5 | 146.8 | 2991 | `0x7d17da466c…` |
| 3 | Chromium 1440 | 89.4 | 102.2 | 502 | `0xe0d82bf5dd…` |
| 4 | WebKit iPhone 13 | 78.2 | 100.1 | 1324 | `0xc7f5dac841…` |
| 5 | Chromium 1440 | 142.5 | 162.4 | 788 | `0x3d65974b5a…` |
| 6 | WebKit iPhone 13 | 76.3 | 98.8 | 1101 | `0xc517937850…` |
| 7 | Chromium 1440 | 131.4 | 150.4 | 539 | `0x1bb252058b…` |
| 8 | WebKit iPhone 13 | 72.3 | 94.9 | 1012 | `0xe0ab967106…` |
| 9 | Chromium 1440 | 98.6 | 120.1 | 721 | `0x2209809494…` |
| 10 | WebKit iPhone 13 | 77.8 | 109.8 | 2110 | `0xa26ddea3f7…` |

Runs 1–4 ran on 2026-12-11 between 18:39 and 18:52 on live `sesen@9f6ad9a56054`; runs 5–8 ran on 2026-12-12 between
20:46 and 20:56 and runs 9–10 on 2026-12-14 between 02:23 and 02:28, both on live `sesen@e936a19e7ad4` (commit `e936a19`),
same script, same server, a new invite code for each group, one empty browser profile each. For runs 5 and 7 the last
column is the channel funding tx (the seed went in a separate tx); for the others seed and funding are one tx.

n = 10, all PASS (each run also ended one «show me a failed check» with nothing moved). Median 115.0 s, max 162.4 s:
the median is under the 150 s target and under the 120 s aim; two of the ten runs (5 and 7, both Chromium) took longer
than 150 s. Where runs differ, the difference is the channel step (seed done → channel open, from the script's step
times: Chromium 102.7 s, 87.5 s and 67.4 s in runs 5, 7 and 9; WebKit 58.7 s, 52.4 s and 39.6 s in runs 6, 8 and 10);
the quiz, practice and 15 s minimum task time are the same. The runs are spread over three days because the server
allowed `benih_had_setiap_ip_sehari` = 4 seeds per IP address in any 24 hours at the time (config; 12 since
[ADR 0021](decisions/0021-seed-limits-for-judging.md)), and all runs come from the one server address.

**H2 — release latency, server «pass» to invoice `Paid`** (target: median ≤ 2 s, p95 ≤ 5 s, n ≥ 100). One worker from
run 1 kept its browser profile and did five more rounds with `--profile <kept> --paid 21 --failed 2` (Chromium,
18:52–19:39): 105 paid tasks and 10 failed checks, all rounds PASS. `bash scripts/pilot-metrics.sh`
on the production database at 19:39 (every task since the first live run, automated cohort):

| H2 n | Median | p95 | Max |
|---|---|---|---|
| 116 | 1003 ms | 2719 ms | 3898 ms |

Both targets met. The worker-side figure the page shows for that worker (106 paid tasks including its H1 run) has median
1007 ms, p95 2587 ms, max 3898 ms.

**H3 — payment reliability** (target: ≥ 95 % of passed tasks paid on the first attempt, n ≥ 100; 100 % of failed
tasks with the lock cancelled and the requester balance unchanged). New `bash scripts/payment-reconcile.sh` compares,
for every decided task, the tasks row, the task's lock account in the ledger (must be back to zero) and the platform
node's own `get_payment` result. The server sends each payment once (no retry path), so «paid» = paid on the first
attempt. At 19:39:

| Scope | Passed | Paid, node `Success` | Not passed | Lock returned, node `Failed` or never sent | Mismatches |
|---|---|---|---|---|---|
| All tasks to date | 116 | 116 (100.0 %) | 22 | 22 (100.0 %) | none |
| Requested since 18:39 | 109 | 109 (100.0 %) | 14 | 14 (100.0 %) | none |

The 22 not-passed tasks are 21 failed checks and 1 abandoned task whose invoice was never sent; `pilot-metrics.sh`
counts the 21 failed ones under «Not passed».

**Where the tasks came from.** A worker draws from the first running batch it has not finished: 25 of the 109 paid tasks
since 18:39 (the four H1 runs and the kept worker's first rounds) used items of the team T2 batch, the other 84 used a separate requester workspace «Automated measurement C1
(not a dataset)» (demo credit, 400 numbered filler lines, redundancy 1), ended after the run. Automated answers leave
ordinary sentences blank and are excluded from the requester board and export; they still fill item slots, so the
team T2 batch now has 128 of its 300 item slots used, all by automated workers. The «Mean agreement 100 %» in the
automated row is between blank automated answers and means nothing about data quality.

## Sourced documents: link check (2026-12-11)

`bash scripts/check-doc-links.sh` (HEAD with redirects, browser User-Agent) over `docs/MARKET.md` and
`docs/REGULATION.md` at 21:50 UTC: **24 links, 0 failed**. Each quoted sentence was also matched against the page text
fetched the same day, except the PayPal fee pages (they answer `curl` with a script shell; the figures were read in a
browser-based fetch) and Bank Indonesia (answers only a browser User-Agent; matched with one). Not part of the test
gate: outside sites change.

The same check over the docs that link to the live site found that `HEAD` on client routes (`/real`, `/live`, `/how`)
answered 404 while `GET` answered 200; the app now treats `HEAD` like `GET` there (test «answers HEAD on client routes
like GET», `apps/api/test/app.test.ts`). Deployed as `sesen@e229ecbff617`: `HEAD` on `/real`, `/live`, `/how` = 200.

## README checks and suite size (2026-12-12)

Commit `965047b`, Node 22, Vitest 5.1.2, Playwright 1.65.2.

| Check | How | Result |
| --- | --- | --- |
| Code links in the README name the code on their line | `npx vitest run tests/readme-code-links.test.ts` | 14 of 14 links match; every relative link and image in the README exists (48 tests in the file) |
| Real and simulated table in the README matches the site | `npx vitest run tests/real-vs-simulated.test.ts` | 2 of 2 pass |
| Unit test suite size | `npx vitest run` in a clean copy made with `git archive HEAD` | 211 tests in 22 files. In that run 2 API tests (one in `tasks.test.ts`, one in `concurrency.test.ts`) failed while the server's load average was above its core count; both files passed (15 of 15) when run again on their own in the same copy |
| Browser test count | `npx playwright test --list` | 88: 44 in Chromium at 1440 px, 44 in WebKit on an iPhone 13 profile |
| README images are the live product | `node scripts/readme-hero.mjs` and `node scripts/capture-video.mjs` against `https://sesen.sasateguh.com` | every page answered 200 with no horizontal overflow; provenance of each image in `docs/images/README.md` |

## Judge deck (2026-12-12)

`docs/deck.pdf`, 12 slides, generated from `deck/kandungan.json` with the product's own tokens
(`apps/web/src/styles/tokens.css`, Figtree and Geist Mono embedded); `deck/JANA.json` records the generator version and
the sha256 of the PDF (`44b5ef24cdef…`, 1434 KB) and of the content file. Images on slides 1, 4, 5, 7, 8 and 11 are live-site
captures from 2026-12-12 placed in phone or browser frames by `scripts/deck-images.py` (provenance in
`docs/images/README.md`).

| Check | How | Result |
| --- | --- | --- |
| Every number on a slide is in a source document | the generator refuses to build otherwise; checked again after the build against README, test results, market, go to market, pilot notes, real and simulated, `config/sesen.json` | 17 numbers on the slides, 0 without a source |
| Links on the slides answer | HTTP GET of each URL in the deck | 4 of 4 answered 200; 5 clickable links in the PDF |
| Smallest content text | text sizes measured in the rendered deck at 1920 px wide | content text 30 px and up; image captions, the slide header and the footer labels are 22–24 px |
| Overflow and console | the generator fails on any slide overflow or console error | none |
| Each slide looked at as an image | 12 pages rendered from the PDF at 40 dpi as one sheet, then slides 1, 4, 5 and 7 at 1920 px | all 12 read; no clipped text or broken image. Each image fills its box on one side: the phone pairs fill the height, the browser frames and the cover crop fill the width. On the cover the heading «Every payment, as it happened» and the totals 116 and 232 CKB are legible at 1920 px. Slides 2, 9 and 10 are text only |

## Demo video (2026-12-12)

`video/demo.mp4`: rendered from `video/index.html` (generated from `video/index.tmpl`, `video/filem.json` and
`video/skrip.json`) with Hyperframes 0.9.52 (Node 22, CRF 18, 30 fps, 2790 frames, on a separate build machine), then
loudness-normalised in two passes. `video/JANA.json` records the generator version, the sha256 of the MP4
(`24d9f3239c58…`, 11.2 MB) and of each narration line. Screens are live-site captures of 2026-12-12
(`scripts/capture-video.mjs --desktop-scale 2`) and the task card from the WebKit live run of 2026-12-09; provenance in
`video/assets/README.md`.

| Check | How | Result |
| --- | --- | --- |
| Length and size | `ffprobe` | video 93.0 s, audio 92.992 s, 1920 x 1080 |
| Loudness | ffmpeg `ebur128` on the final file | −16.5 LUFS integrated, true peak −3.6 dBTP |
| Music under the voice | `ebur128` of the music bed at the film's volume (0.13) against narration lines | music −32.2 LUFS, narration −16.3 and −16.9 LUFS (two lines measured): about 15 dB lower |
| Product on screen early | scene timing in `video/index.tmpl` | the real landing page enters at 14.6 s; frame 0 is the payout drawing |
| Narration matches the script | speech-to-text of the final audio, compared with `video/skrip.json` | every sentence present in order; differences are spellings of names («Sesin», «sasatogo») and «hold» heard as «whole», «two CKB» as «to CKB» |
| Every number in the film has a source | read against this file and `docs/MARKET.md` | 1750 ms and both payment hashes («First paid task»), 116 / 116, 1003 ms and p95 2719 ms («Live measurements H1–H3»), channel funding tx `0x2ee2e86d08…` (H1 run 1), €10 and £6 (`docs/MARKET.md`) |
| Looked at | one frame every 5 s of the final file as one sheet, plus 29.5 s at 960 px | 19 frames read; no clipped text, no caption over content; the drawing labels appear with their circles |
| Template checks | `hyperframes check` (lint, runtime, layout, contrast) | 0 errors; warnings are structure hints (one composition file) |

Proof scene voiced again (2026-12-12 11:07–11:12 UTC). The first render (272 s, `59ef22b789dc…`) said «Every payment is
listed on a public proof wall», but the wall lists only the latest payments (ADR 0018). Only that line changed: «A public
proof wall lists the latest payments.»; the other nine narration lines came from the cache by hash. The scene's
animation cues moved 0.3–0.4 s to follow the new word timings, and `video/demo.vtt` was written again
(`scripts/video-captions.py --check` exit 0). Render 207 s on a separate build machine (`berat-20261212-110733-c6c2`).

| Check | How | Result |
| --- | --- | --- |
| Length, loudness, peak | `pakej video akhir` (ffprobe + `ebur128`) | 93.0 s video, 92.992 s audio, −16.5 LUFS, −3.6 dBTP |
| Changed scene looked at | frames at 70.5, 72.0, 73.0, 74.5, 77.5 and 80.0 s as one sheet | caption «A public proof wall lists the / latest payments.» over the wall, then 116 / 116 and 1003 ms with their captions; no clipped text |
| Claim gone | `git grep -i "every payment" -- video` | no match; `tests/proof-wall-claims.test.ts` now reads `video/skrip.json`, `video/demo.vtt`, `video/index.html` (3 fail on the old files, pass on the new) |
| Speech-to-text of the new line | — | not run again; the line is checked against the script by the caption track, which is timed from the voice's own alignment |

The screens of the wall inside the scene are the pre-deploy captures, so their heading still reads «Every payment, as it
happened»; they are captured again after the next deploy (ADR 0018).

## Submission package (2026-12-12)

Commits `fc6a95b` to `9f780f3`, Node 22, Vitest 5.1.2, Playwright 1.65.2. Times UTC.

| Check | How | Result |
| --- | --- | --- |
| Form fields match the CKBoost campaign | Campaign page rendered in Chromium at 08:20; quests «Share your project details» and «Project submission» read field by field | 15 + 4 fields; `docs/hantar/SUBMISSION.md` has one section for each, in the same order |
| Field order, word ranges, links, real/simulated table | `npx vitest run tests/submission.test.ts tests/real-vs-simulated.test.ts` | 9 of 9 pass (project overview 145 words, within 120 to 150; pitch 3 sentences) |
| Submission checker | the house submission checker over the entry at 08:45 | 134 checks pass; 2 fail: the YouTube link (not uploaded yet) and the landing page having 3 sections where the floor is 4, which `9f780f3` addresses |
| Landing page proof section | `npx playwright test e2e/live.spec.ts -g "landing page shows"`, Chromium 1440 and WebKit iPhone 13 | 2 of 2 pass: two stubbed payments give two cells, the latest paid task shows 512 ms, the scripted count and the link to `/live`; 320 px in Malay without horizontal overflow |
| Same section with live data | the local build with `/api/live` answered from the live site, Chromium 1440 (dark, light) and WebKit iPhone 13 (dark; 320 px light in Malay) | page width equals viewport width in all four; no page errors |
| Video captions | `python3 scripts/video-captions.py --check` | 22 cues, file up to date |

## Browser floor checks wait for web fonts (2026-12-12)

The gate failed once on WebKit `/live`: the floor check measured the page and moved on while a font
(`geist-mono-latin-400`) was still loading, so the next navigation cancelled it and the test saw a failed request. The
floor check (`e2e/helpers.ts`, `settleFonts`) now forces layout and waits for `document.fonts.ready` before it
measures. Playwright 1.65.2, Node 22.

| Check | How | Result |
| --- | --- | --- |
| Slow fonts cancel no request (new test `e2e/fonts.spec.ts`, every `.woff2` held 1.5 s) | host, Chromium 1440 + WebKit iPhone 13, on the old helper and on the new one | old helper: fails, 7 font requests cancelled in Chromium (`net::ERR_ABORTED`); new helper: 2 of 2 pass |
| WebKit `/live` floor test repeated, clean `git archive` copy | Depot Sandbox `berat-20261212-120102-f7d3`, `--repeat-each=40` | old helper 40 of 40 pass, new helper 40 of 40 pass (the cancel is a race the repeat did not hit) |
| WebKit floor spec under 6 workers | Depot Sandbox `berat-20261212-122046-ee32`, `--repeat-each=30 --workers=6` | old and new: 327 of 330 pass; all 3 failures on each side are `page.goto` timeouts from the machine running 6 WebKit pages at once, none a cancelled font. The gate runs 2 workers |
| Browser test count | `npx playwright test --list` | 94: 47 in Chromium at 1440 px, 47 in WebKit on an iPhone 13 profile |

## Gate script under bash 3.2 (2026-12-12)

macOS ships bash 3.2, so the README's `bash scripts/gerbang-ujian.sh` is also run there with stand-in `node`, `npm` and
`npx` (`scripts/check-bash32.sh`, CI job `bash-3-2`). The stand-ins print a chosen summary line; the gate must pass on
real counts and stop on a missing summary, zero tests or skipped tests.

| Check | How | Result |
|---|---|---|
| Syntax of every tracked script in `scripts/` and `deploy/` | `bash -n`, inside `docker run bash:3.2` (3.2.57) | all parse |
| Gate passes when both runners report tests | `docker run --rm -v "$PWD":/w -w /w bash:3.2 bash scripts/check-bash32.sh` | exit 0 |
| Gate stops when the unit runner prints no summary | same run | exit 3 |
| Gate stops when the browser runner reports 0 passed | same run | exit 3 |
| Gate stops when the browser runner reports skipped tests | same run | exit 3 |
| Same four cases under bash 5.2.21 | `bash scripts/check-bash32.sh` | same exit codes |

## Deploy and release v0.2.0 (2026-12-12)

Commit `e936a19` deployed at 13:50 UTC with `bash deploy/deploy.sh` (app image `sesen-app:e936a19e7ad4`; the previous
image `e229ecbff617` is held for `--rollback`). Times UTC.

| Check | How | Result |
| --- | --- | --- |
| App and node answer after the swap | deploy script public probe | `https://sesen.sasateguh.com/` 200 and `wss://sesen-node.sasateguh.com/` upgrade 101 on the first try |
| Isolation and indexing headers on `/live` | `curl -D -` | 200, `cross-origin-opener-policy: same-origin`, `cross-origin-embedder-policy: require-corp`, `x-robots-tag: noindex` |
| Link preview metadata | the house link-preview checker on `https://sesen.sasateguh.com/` | pass, `og:image` 87 KB |
| Proof wall title in the shipped bundle | `curl` the page's script and search the text | «Payments, as they happened» present; the old «Every payment, as it happened» absent |
| Health | `curl /api/health` | `{"ok":true,"mod":"L1","rangkaian":"testnet"}` |
| Landing page floor, live | the house page comparison, WebKit iPhone 13 and desktop 1440, at 13:54 | brand mark in the header, 320 px width 320, 4 sections (floor 4; 3 before this deploy), 1 product image, 0 style rule hits |
| Submission checker | the house submission checker over the entry at 14:00 | 138 checks pass; 1 fails: the YouTube link (the video is not uploaded yet) |

## Proof wall screenshots captured again (2026-12-12)

The deployed proof wall (`e936a19`) is titled «Payments, as they happened». Screens taken before that deploy still showed
the old heading «Every payment, as it happened», so they were captured again and the deck and the film were rebuilt.
Only the proof wall images changed; other screens of the same capture run differed from the committed ones in a few
pixels of live data and were left as they were.

| Check | How | Result |
| --- | --- | --- |
| Captures | `node scripts/capture-video.mjs` (desktop at 1x) and `--desktop-scale 2` against `https://sesen.sasateguh.com`, 15:04 UTC | 32 pages, all HTTP 200, no horizontal overflow; WebKit iPhone 13 and Chromium 1440 x 900 |
| Images replaced | `video/assets/ui/desktop-dark-live.png`, `phone-light-live.png`; `docs/images/screenshot-desktop.png`, `phone-light-live.png` (scaled to 1200 and 390 px), `deck-cover.png`, `deck-browser-live.png` (`python3 scripts/deck-images.py`) | each looked at: heading «Payments, as they happened», 116 tasks paid, 232 CKB, 21 locks cancelled, 11 channels |
| Deck | generated again; the deck checker and the 24 px size check | checker passes (17 numbers, 0 without a source, 4 links HTTP 200); size check exit 0; slides 1 and 11 looked at; PDF sha256 `74fbddcd653b…` = `deck/JANA.json` |
| Film render | same template and narration (`video/index.html` unchanged), Hyperframes 0.9.52, CRF 18, on a separate build machine (`berat-20261212-151326-7083`, 195 s) | 2790 frames |
| Length, loudness, peak | the package's final step (ffprobe + `ebur128`) | 93.0 s video, 92.992 s audio, −16.5 LUFS, −3.6 dBTP; sha256 `7d359818660f…` = `video/JANA.json` |
| Frames looked at | 0, 15, 30, 45, 60, 70.5, 72, 74.5, 77.5, 80, 85 and 90 s as one sheet | the proof scene shows «Payments, as they happened» on desktop and phone; captions unchanged; no clipped text |

## Deck after H1 n = 10 (2026-12-14)

The «measured live» slide showed the H1 median from fewer runs. Its figure and label now follow «Live measurements
H1–H3» (115.0 s, n = 10) and its footer names the dates of those runs; nothing else in the deck changed.

| Check | How | Result |
| --- | --- | --- |
| Deck | generated again; the deck checker against this file and the 24 px size check | checker passes (17 numbers, 0 without a source, 4 links HTTP 200, 0 style findings); size check exit 0; slide 6 looked at; PDF sha256 `1b292f37f74c…` = `deck/JANA.json` |

## Deck «What's next» slide (2026-12-15)

The roadmap slide («Each step unblocks the next») now uses the deck engine's «What's next» layout: three named steps
(pilot, stable pay, mainnet) and a column with the later items. The wording is the same as before; no number changed.

| Check | How | Result |
| --- | --- | --- |
| Deck | generated again; the deck checker against README, this file, `docs/MARKET.md`, `docs/GTM-ROADMAP.md` and `config/sesen.json`; the 24 px size check | 17 numbers, 0 without a source, links HTTP 200; size check exit 0 (smallest content text 26 px); slide 10 looked at; PDF sha256 `23e693c7d029…` = `deck/JANA.json` |

## Judge access from outside the host (2026-12-14)

The invite gate stays on; judges get one code (label `judges`, 200 uses, made with `invite-cli.js create 200 judges`)
printed in the README guide and in the testing instructions. After the runs below it still had 200 uses: the live
smoke used separate codes (labels `smoke-ph1` and `smoke-ph1b`), never the judge code.

`SESEN_INVITE=<smoke code> node scripts/asap-hidup.mjs --url https://sesen.sasateguh.com --browser chromium|webkit`
from a clean `git archive` copy at `b590106` plus the script fix below, on two networks that are not the hosting
server: a rented machine in Miami (`23.137.104.192`) and Depot Sandbox machines on AWS (a new address per job). Each
run starts from an empty browser profile; «ready» and «paid» are seconds from the script's start, settle is the
worker-side time the card shows.

| UTC | Browser | Network | Result | Ready (s) | Paid (s) | Settle (ms) | Paid task hash (on `/live`) |
|---|---|---|---|---|---|---|---|
| 19:37:56 | Chromium 1440 | Miami | pass | not kept | not kept | 687 (platform side) | `0x3d65dc3cde34…` |
| 19:43:56 | WebKit iPhone 13 | AWS | **fail** | 68.6 | none | none | none |
| 19:47:21 | Chromium 1440 | AWS | pass | 59.9 | 81.9 | 647 | `0xf4e1b113a3a5…` |
| 19:53:39 | WebKit iPhone 13 | AWS | pass | 85.0 | 110.2 | 1108 | `0x2e345960f87f…` |
| 19:55:33 | WebKit iPhone 13 | AWS | pass | 104.6 | 129.6 | 1098 | `0xa5ba2b72a232…` |
| 20:11:21 | WebKit iPhone 13 | AWS | pass | 81.7 | 107.1 | 1098 | `0xc8354127ea90…` |
| 20:13:12 | WebKit iPhone 13 | AWS | pass | 50.7 | 91.8 | 16454 | `0x2512f762a91f…` |

Every pass also ended its «show me a failed check» with nothing moved. Chromium: 2 of 2. WebKit: 4 of 5.

- **The failed WebKit run:** setup and the quiz finished, then the first task card showed «Something went wrong and
  the task stopped. Try again.» The server log shows that browser's `GET /api/tasks/current` answered 200 and no
  `POST /api/tasks` from it afterwards, so the error came before the task request left the page. The cause was not
  found. The script now adds the page's console errors and failed requests to its `failed` line, so the next failure
  names it. It did not come back in six more WebKit runs on 2026-12-15 (below), so it stays
  recorded as one unexplained failure in 11 WebKit runs from outside the host.
- **Repeat in one WebKit profile (AWS, from 20:01):** 8 paid tasks in a row, platform-side settle 1073 to 1111 ms;
  the sandbox ended the job while the ninth was locked. This line first said that lock was cancelled; it was not. The
  platform node still held it on 2026-12-15 («Lock left behind by a closed browser», below).
- **Script fix found by these runs:** the invite field renders after `/api/config` loads. From Miami the «Start
  setup» button came first, the code was never typed and the browser refused the form; the script waited 15 minutes.
  It now waits for the field before typing the code. People see the same order, but the field appears within the
  same second the page loads.
- The 16454 ms settle is one run; the other WebKit runs settled in about 1.1 s. It is listed, not removed.

### Repeat of the WebKit run (2026-12-15)

The same command with `--browser webkit` (iPhone 13), from a clean `git archive` copy at `cc809fe`, on three Depot
Sandbox jobs on AWS (a new address per job, two runs per job, each run with an empty browser profile). The codes were
new smoke codes (label `smoke-ph1c`), not the judge code. The live service was `sesen@e936a19e7ad4`, unchanged since
the 2026-12-14 runs.

| UTC | Job | Result | Ready (s) | Paid (s) | Settle (ms) | Paid task hash (on `/live`) |
|---|---|---|---|---|---|---|
| 01:45:13 | 1 | pass | 50.5 | 75.3 | 1090 | `0x777cfb2d6fd6…` |
| 01:46:33 | 1 | pass | 50.7 | 75.3 | 1094 | `0xc18b5055223b…` |
| 01:48:47 | 2 | pass | 73.7 | 99.1 | 1110 | `0xd23221fb9b5a…` |
| 01:50:31 | 2 | pass | 80.8 | 105.5 | 1110 | `0xd5a2cbc944a0…` |
| 01:53:25 | 3 | pass | 53.4 | 78.2 | 1090 | `0x2a3fe4649bfe…` |
| 01:54:48 | 3 | pass | 133.5 | 158.8 | 1107 | `0xda794b7fade8…` |

WebKit: 6 of 6 passed; each also ended its «show me a failed check» with nothing moved. All six paid hashes were on
`/api/live` at 01:57 UTC. With the 2026-12-14 runs, WebKit from outside the host stands at 10 of 11, and the one
failure has no named cause.

## Task supply: second T2 batch (2026-12-15)

Measured at 06:12 UTC on the live service: the team's first T2 batch (`t2-rojak`, the kind `/work` offers first)
had 40 open judgments left (100 items, 3 judgments each), about 10 tasks; the T1 and T3 batches had 300 each. When
the T2 judgments run out, a worker who keeps the default kind sees «no task available».

- **What was added:** 102 new Malay-English sentences written by the team (`data/t2-rojak-batch-2.txt`, source
  `sesen-team-2026` in `docs/DATA-SOURCES.md`; none repeats a sentence of `config/tugasan/t2-rojak.json`). Loaded
  through the live requester endpoints as a new workspace «Sesen team (T2 batch 2)»: `POST /api/requester/preview`
  (102 items, 5 judgments each, 2 CKB per task, 128 tasks, 281.6 CKB with the fee, 0 row problems), then
  `POST /api/requester/batches` (batch 8, 102 items plus the template's 12 hidden gold items), team money with
  `batch-cli.js fund 8 290` (ledger `funding:team`, as for the first batch) and `.../batches/8/status` launch.
  No code change and no deploy.
- **Open T2 judgments after loading (read-only query on the live database, 07:13 UTC):** batch 1: 40, batch 8: 510;
  550 in all.
- **Paid run afterwards:** `node scripts/asap-hidup.mjs --url https://sesen.sasateguh.com --browser chromium` from a
  clean `git archive` copy at `49cf498` on a Depot Sandbox job (`berat-20261215-071719-7264`), with a new smoke code
  (label `smoke-ph1d`), not the judge code. Result PASS at 07:22:44 UTC: ready 87.1 s, paid 109.2 s, settle 658 ms,
  paid task hash `0x6a84d58fa6d7…` on `/api/live`; the «failed check» task ended with nothing moved. The task came
  from batch 1 (the lowest open batch id is picked first), so batch 1 now has 36 open judgments and batch 8 starts
  when fewer than four remain for a worker. Open T2 judgments after the run: 546.

## Evidence pages (2026-12-14)

Static pages under `/evidence/` generated from the documents by `scripts/build-evidence.mjs` (`marked` 18.4.1);
decision 0019.

- **Freshness check:** `node scripts/build-evidence.mjs --check` exits 0 on the committed pages. Appending one line to
  `docs/MARKET.md` without a rebuild: exit 1 naming `market.html`, and two tests in `tests/evidence-pages.test.ts`
  fail; restoring the file: exit 0.
- **Links:** each of the 18 criterion links resolves to a generated page and, where given, a heading id on it, to the
  copied deck or film, or to `/` and `/live` (checked by the same test file).
- **Rendering** (web build served locally, Playwright 1.65.2; index, test results and architecture pages):
  Chromium 1440 x 900, WebKit iPhone 13 (dark and light) and Chromium at 320 px wide all had
  `scrollWidth` equal to `clientWidth` on every page, Figtree loaded, no broken images. Wide tables scroll inside
  their own box.
- **Server:** `/evidence/`, `/evidence/index.html` and a document page answer 200 with the page, not the app shell;
  `/evidence` answers 301 to `/evidence/` (`apps/api/test/app.test.ts`). Live since 2026-12-15
  (see «Deploy with the evidence pages and the judging limits»).

## Suite size and submission texts (2026-12-14)

Commit `f2ce1d0`, Node 22.23.5, Vitest 5.1.2, Playwright 1.65.2, in a clean copy made with `git archive HEAD`.
This count replaces the earlier 211 / 88 (2026-12-12) and the 94 quoted from a later listing; README and the
submission texts quote this one.

| Check | How | Result |
| --- | --- | --- |
| Unit test suite size | `npx vitest run` | 244 tests in 25 files, all passed |
| Browser test count | `npx playwright test --list` | 94 tests in 8 files: 47 in Chromium at 1440 px, 47 in WebKit on an iPhone 13 profile |
| Submission texts keep absolute links and no draft slots | `npx vitest run tests/submission.test.ts` against the previous `docs/hantar/SUBMISSION.md` (commit `43f6411`) and against `f2ce1d0` | previous text: 2 of 7 fail (relative links; no evidence URL); a copy of the new text with `<<slot>>` appended: 1 of 7 fails; new text: 7 of 7 pass |
| Pilot cohort at the time of writing | `bash scripts/pilot-metrics.sh --json` on the live server, 2026-12-14 21:10 UTC | pilot workers 0, pilot paid tasks 0, survey answers 0; automated cohort 30 workers, 137 of 137 passed tasks paid (later than the 116-task sample quoted elsewhere, which is the scripted runs of 11, 12 and 14 December) |

## Demo video, second cut (2026-12-14)

`video/demo.mp4` replaced by a 110-second cut. Three scenes changed: the paid scene now names the time of the filmed
run (1750 ms, WebKit, 2026-12-09) and the median (1003 ms over 116 paid tasks, «Live measurements H1–H3»); the
requester scene shows the requester flow on the live site in full screen; a last card says what is mocked. Two
narration lines were voiced again and one was added; the other eight came from the cache by hash. Same generator,
template tokens and Hyperframes 0.9.52 (Node 22, CRF 18, 30 fps) as the first cut.

| Check | How | Result |
| --- | --- | --- |
| Requester screens | `node scripts/capture-request.mjs` against `https://sesen.sasateguh.com`, Chromium 1440 x 900 at 2x, dark, 2026-12-14 21:50 UTC | workspace «Film demo (Sesen team)» opened, 500 CKB testnet demo credit added, six sentences pasted, cost 11 CKB (6 items × 3 workers = 5 tasks at 2 CKB + 0.2 CKB fee), batch created, launched («Running», 0 of 18 judgments), JSONL downloaded (`sesen-batch-6.jsonl`, 6 lines, no votes yet), batch ended; 0 px horizontal overflow on every screen; crops in `video/assets/ui/desktop-dark-request-*.png`, the file in `video/assets/ui/request-export.jsonl` |
| Render | template above on a separate build machine (`berat-20261214-223212-6b7d`, 215 s) | 3300 frames, 0 render warnings |
| Length, loudness, peak | the package's final step (ffprobe + `ebur128`) | 110.0 s video, 109.994 s audio, 1920 x 1080, −16.5 LUFS, −3.0 dBTP; sha256 `b20cebb84ccd…` = `video/JANA.json` |
| Captions track | `python3 scripts/video-captions.py --check` | exit 0, 26 cues |
| Speech-to-text of the final audio | faster-whisper 1.1.1 `medium`, int8, on a separate build machine (`berat-20261214-223638-2d9b`) | every sentence present in order; «1,750 milliseconds … in this run», «The median over 116 paid tasks is 1,003 milliseconds», «Not real in this demo. The requester's money is a testnet credit grant. Testnet CKB has no value and there is no cash out to ringgit»; name spellings differ as before («Cersen», «sasatego») |
| Earlier wording of the last line | same model on the render before it (`berat-20261214-222343-2b5d`), plus `large-v3` (`berat-20261214-222456-6dc0`) | «What is mocked» was heard as «What is more» and «What is MOC?», so the spoken line now starts «Not real in this demo»; the card keeps the heading «What is mocked». `large-v3` int8 without voice detection repeated some lines and was not used for the comparison |
| Looked at | 16 frames of the final file as one sheet (0 to 109 s), plus 107.5 s at 960 px | the paid scene shows «1750 ms / this run» then «median 1003 ms»; the requester scene shows the pasted sentences and «11 CKB», the running batch, then the JSONL lines; the last card lists the three mocked items with its caption; no clipped text, no caption over content |

## Floor checks wait for data still loading (2026-12-14)

The gate failed once more on WebKit `/live` at 320 px: a `geist-mono` font request was cancelled. The proof wall
shows its numbers (in the mono face) only after `/api/live` answers; the floor check could measure before that answer,
so the data request and the mono font were still loading when the test moved to the next page. The two regions that
wait for `/api/live` (proof wall top, landing page proof) now carry `aria-busy` until the first answer or an offline
result, and the floor check (`e2e/helpers.ts`, `settleFonts`) waits until no region is busy before it waits for
fonts. New test in `e2e/fonts.spec.ts` holds `/api/live` 1.2 s and every `.woff2` 0.3 s. Playwright 1.65.2, Node 22,
Depot Sandbox, clean `git archive` copies.

| Check | How | Result |
| --- | --- | --- |
| New test on the old page and helper | `berat-20261214-230557-be82`, `e2e/fonts.spec.ts --repeat-each=10` (Chromium 1440 + WebKit iPhone 13) | 20 of 40 fail, every failure the new test: `/api/live` cancelled (`Load request cancelled` / `net::ERR_ABORTED`) |
| Old WebKit `/live` floor test, same run | `--repeat-each=40` | 40 of 40 pass (the race did not show) |
| New test with the fix | `berat-20261214-232303-6369`, `e2e/fonts.spec.ts --repeat-each=10` | 40 of 40 pass |
| WebKit `/live` floor test with the fix | same run, `--repeat-each=40` | 40 of 40 pass |
| Live and floor specs with the fix | same run, `e2e/live.spec.ts e2e/floor.spec.ts`, both browsers | 40 of 40 pass |
| Browser test count | `npx playwright test --list` | 96 tests in 8 files, 48 per browser; replaces the 94 above (README and submission texts quote 96) |

## Landing page: measured row, film, requester price, questions (2026-12-15)

PH6, ADR 0020. Local production build (`npm run build`, the real API on an in-memory database, Fiber replaced by the
stand-in node), Playwright 1.65.2, Node 22.23.5, on the build host, before commit.

| Check | How | Result |
| --- | --- | --- |
| Figures match their source | `tests/home-figures.test.ts`: each figure in `apps/web/src/content/measured.json` quotes a line of this file that holds it | 116, 116, 1003, 115, 10 and 110 found in their lines |
| Price from config | same file: example batch from `config/sesen.json` against the sum in `docs/MARKET.md` | 2,000 × 3 ÷ 4 paid judgments per task = 1,500 tasks, RM 450 + RM 45 = RM 495 (corrected 16 December 2026: this row first divided by all five items of a task, the hidden check included; see «Example batch price matches the server») |
| New browser spec fails without the questions | `e2e/home.spec.ts` with `<HomeFaq />` taken out of `Home.tsx` (Chromium 1440) | 1 failed: `locator('#faq details')` count 0, expected 5 |
| New browser spec and floor checks | `e2e/home.spec.ts` + `e2e/floor.spec.ts` `/`, `/work`, language switch, Chromium 1440 and WebKit iPhone 13 | 10 of 10 pass (Chromium 1440 and WebKit iPhone 13: landing sections with every question opened and checked again at 320 px, judge hint on /work, floor on / and /work in both languages, language switch) |
| Looked at | screenshots of the hero row, film, requester section and questions: Chromium 1440 and WebKit iPhone 13, dark and light, and 320 px | figures on one line each, no clipped text; the batch total in the display face; questions open and close with a drawn plus and minus |
| Suite size | `npx vitest run`; `npx playwright test --list` | 248 tests in 26 files, all passed; 100 browser tests in 9 files, 50 per browser (replaces 244 and 96 above; README and submission texts quote the new counts) |

## Demo video, third cut (2026-12-15)

`video/demo.mp4` replaced by a 158-second cut built on recordings of the live site (`sesen@e936a19e7ad4`) instead of
stills. `scripts/capture-film.mjs` records time-stamped frames and every tap while a script does the work;
`scripts/film-clips.py` cuts them from `video/clips.json`. The clock in the film is the recording's own time since the
first tap. Waits for blocks run at 4x and the practice card at 12x, both labelled; the lock, the five judgments and
the payment run at normal speed. CKB testnet, machines outside the host, 2026-12-15.

| Check | How | Result |
| --- | --- | --- |
| Filmed worker run | `capture-film.mjs worker`, WebKit, iPhone 13 profile, empty browser, 04:54 to 04:57 UTC | seconds after the first tap: node 6.4, funding transaction 21.3, channel ready 79.1, quiz passed 82.7, locked 90.9, PAID 109.6; check to «Paid» 1100 ms; then a failed check, lock cancelled 5.2 s after it was locked |
| All takes of that run | same command | 1 lost, 3 complete: the first (04:21 UTC) had not opened its channel when its machine disconnected; the others reached PAID at 98.3 s (1115 ms), 90.3 s (1103 ms) and 109.6 s (1100 ms). The last one is in the film because its recording was complete |
| Paid invoice on the platform node | fnn `get_payment`, hash `0xc1442c4230dc7bd9eb2c5eff863255ec2d1567261bcc41c13ab1f3a5be505093` | `Success`, preimage `0x2832bdd93925357cb781f0e3d55c47cd3bb04b3a94e9c4f452d373b2ee4e06cd`, no error |
| Failed check on the platform node | fnn `get_payment`, hash `0x718f76184853d2b9518500a487c136c72fde1d60aefadf0cda719ac86ed4a435` | `Failed`, `InvoiceCancelled`, no preimage |
| Funding transaction | testnet explorer, `0x8195351752777a4bbb4a605b12b06ed443be7295f7341f9b5ca15288f2ee6453` | block 23,391,764, 04:55:37 UTC, output 0 = 701 CKB, fee 0.0000071 CKB |
| Filmed requester batch | `capture-film.mjs loop`, requester in Chromium 1440 x 900, two scripted workers, 04:58 to 05:00 UTC | eight sentences × 2 workers = 4 tasks, 8.8 CKB; board 0, 8, then 16 of 16; four payments in 1118, 647, 1141 and 649 ms; `sesen-batch-7.jsonl` has 8 lines with empty votes, because answers from scripted workers are left out of exports (ADR 0008); batch ended |
| Change made on the live site for that take | operator, database | Sesen's own English-words batch was paused for 55 s (04:59:16 to 05:00:12 UTC) so the two workers got the requester's tasks, then set running again |
| Render | Hyperframes 0.9.52, Node 22, CRF 18, 30 fps, outside the host (`berat-20261215-055953-65ce`, 215 s) | composition check: 0 errors, 2 warnings (one source line on screen 1.5 s; browser address text under 28 px) |
| Length, loudness, peak | the package's final step (ffprobe + `ebur128`) | 158.0 s video, 157.994 s audio, 1920 x 1080, −16.5 LUFS, −3.4 dBTP; sha256 `a76a5d8a62fc…` = `video/JANA.json` |
| Captions track | `python3 scripts/video-captions.py --check` | exit 0, 34 cues |
| Speech-to-text of the audio | faster-whisper 1.1.1 `medium`, int8, outside the host (`berat-20261215-055721-476a`) | every sentence present in order: «2 CKB, 1100 ms after the [check] in this run», «116 paid tasks is 1003 ms», «own record says success», «Scripted answers are left out of the file»; same sounds misspelt as before («Cersen», «sasatego») |
| Looked at | 24 frames of the final file as one sheet (5 to 156 s), four at 960 px | clock runs 0:04.8 then 0:05.3 half a second later, stops at 1:49.6 with the PAID card; explorer, `get_payment`, failed check, batch, file, proof wall and «What is mocked» are readable |
| Found while recording | same takes | the task card showed the raw text `task.state.practice` as its title during practice (half a second of it is visible in the film), and buttons had the system font and a raised border in WebKit. Both fixed here, live with the next release |
| New checks on the old code | `npx vitest run tests/web.test.ts`; `npx playwright test` | 1 of 11 unit tests fails (`en.json missing task.state.practice`); the floor check names «Start setup», «Withdraw», «Next sentence» and other buttons in both browsers |
| Suite size | `npx vitest run`; `npx playwright test` | 249 tests in 26 files, all passed; 100 browser tests in 9 files, 50 per browser, all passed in one run (6.9 min) (replaces 248 above) |

## Deploy with the evidence pages and the judging limits (2026-12-15)

Commit `15e6d59` deployed at 16:47 UTC with `bash deploy/deploy.sh` (app image `sesen-app:15e6d59f1095`; the previous
image `e936a19e7ad4` is held for `--rollback`; the platform node was not restarted). It carries the evidence pages
(ADR 0019), the landing page sections (ADR 0020), the third cut of the film and the new seed limits (ADR 0021).
Times UTC.

| Check | How | Result |
| --- | --- | --- |
| App and node answer after the swap | deploy script public probe | `https://sesen.sasateguh.com/` 200 and `wss://sesen-node.sasateguh.com/` upgrade 101 on the first try |
| Limits in the running image | read `config/sesen.json` inside the container | 120 per day, 12 per network, invite codes on |
| Link preview metadata | the house link-preview checker on `https://sesen.sasateguh.com/` | pass, `og:image` 87 KB |
| Evidence files, from outside the host | `curl` on a Depot Sandbox | `/evidence/` 200 HTML with «Judging criteria»; `/evidence/deck.pdf` 200 `application/pdf`, 1,517,948 bytes; `/evidence/demo.mp4` 200 `video/mp4`, 14,384,849 bytes; both files have the sha256 of the ones in the repository |
| Pages in a browser, from outside the host | Playwright on `/`, `/evidence/`, `/evidence/test-results.html`: WebKit iPhone 13, WebKit at 320 px, Chromium 1440 | 9 of 9 loads without sideways scroll or console errors; five questions on the landing page, the first one opened |

Two paid runs on the new build from the same outside machine (job `berat-20261215-164825-bb32`, clean `git archive` copy
of `15e6d59`), each in a fresh browser with a new smoke code (label `smoke-ph1b2`), not the judge code:

| Finished | Browser | Result | Ready (s) | Paid (s) | Settle (ms) | Paid task hash (on `/live`) |
|---|---|---|---|---|---|---|
| 16:56:10 | Chromium | pass | 101.4 | 123.4 | 646 | `0x19602d9c996d…` |
| 16:58:16 | WebKit iPhone 13 | pass | 79.8 | 105.1 | 1118 | `0x17f4a53e1db1…` |

Both also ended «show me a failed check» with nothing moved, and both paid hashes were on `/api/live` at 17:00. With
this WebKit run, WebKit from outside the host stands at 11 of 12 (4 of 5 on 2026-12-14, 7 of 7 on 2026-12-15); the
one failure still has no named cause.

## Link check for everything a judge can open (2026-12-15)

`node scripts/check-links.mjs`, commit `cbb573f`, Node 22. It opens every `https://` link in the submission texts, the
README, the deck and the evidence pages. The app answers 200 with its own shell for any path it does not know, so each
link must also return its content: the page title or a quoted phrase, the file type, the section after `#`, a page the
app really has, or a committed transaction according to a public CKB testnet node (`config/links.json`).

| Run | Where | Result |
| --- | --- | --- |
| Links as committed | Depot Sandbox, outside the host, clean `git archive` copy, job `berat-20261215-201437-469d`, finished by 20:20 UTC | exit 0: 100 links, 96 returned their document, 4 refuse scripts, 0 failed; only `deck.pdf` on the live site was older than the commit (two sentences reworded, not deployed yet) |
| One link in the submission texts changed to `/evidence/tiada.html` | same machine | exit 1, that link named as the only failure |
| Suite size | `npx vitest run` | 285 unit tests in 28 files, all passed (replaces 249 above) |

The four links that refuse scripts are two PayPal fee pages and two Bank Negara Malaysia statements (status 403). The
script counts them apart and never as passed; all four were read through a browser-based page reader the same day.

## Lock left behind by a closed browser (2026-12-15)

`bash scripts/pilot-metrics.sh --json` reported `stillLocked: 1` in the automated cohort. `bash
scripts/payment-reconcile.sh` at 20:42 UTC, live `sesen@c06e2cc0d6fa`, fnn 0.10.1, compared 212 decided tasks:

| Cohort | Passed | Paid, node `Success` | Not passed | Lock returned | Mismatches |
|---|---|---|---|---|---|
| automated | 158 | 158 | 50 | 49 | task 169 (`0x8a050096…`) |
| pilot | 2 | 2 | 2 | 2 | none |

**Cause.** Task 169 was the ninth task of the «repeat in one WebKit profile» run on 2026-12-14. The task was locked at
20:06:45 UTC and the test machine was shut down before it ended, so no browser was left to settle or cancel. The
server marked the task expired at 20:12:44. The platform node's `get_payment` still says `Inflight`, and its
`list_channels` shows the 2 CKB as one committed outgoing lock that expires on 2026-12-18 at 02:46:45 UTC. It is a lock left
behind, not an active task. What the node does at that time has not been seen yet, so it is not claimed here.

**How long such a lock can last.** The last lock in each of 37 channels, from the task's lock time to the expiry the
node gives: shortest 10.7 h, longest 314.7 h (13.1 days). Task 169 has 78.7 h. The invoices ask for 2 h 40 min
(`final_htlc_minimum_expiry_delta` 9,600,000 ms, read back from five of them), and every one of the 37 is that plus a
whole multiple of 4 hours added by the paying node. The documents said «at least 16 hours»; they were corrected.

**Faults found and fixed** ([ADR 0022](decisions/0022-locks-left-behind.md)): the server never asked the node again
once the worker's page was gone, and `/live` counted the lock as cancelled. `apps/api/test/lock-sweep.test.ts` (3 tests)
covers both with the stand-in node. The fix is in the repository and reaches the live site with the next deploy.

## Daily check (2026-12-15)

`scripts/daily-check.mjs`, Node 22.23.1, started the way cron starts it (`env -i` with only `HOME` and
`PATH=/usr/bin:/bin`), Chromium on the hosting server, live `sesen@c06e2cc0d6fa`:

| UTC | Seed wallet (CKB) | Treasury (CKB) | Seeds in 24 h | Live smoke | Exit |
|---|---|---|---|---|---|
| 20:49:10 | 37,554 | 222,513 | 20 of 120 | pass on the first try, paid after 143.1 s, settle 509 ms, `0x0bf02dd59803…` | 0 |
| 21:02:12 | 37,453 | 221,913 | 21 of 120 | pass on the first try, paid after 131.5 s, settle 4408 ms, `0xabbf68892840…` | 0 |

Times are the end of each check. The second run was the installed daily cron line itself; the same line with a limit
set above the balance ran its alert command.

`tests/daily-check.test.ts` (9 tests) gives it made-up readings: a low seed wallet, a low treasury, 80 % of the daily
seeds, a failed smoke and each unreadable value produce one `ALERT:` line, and the command exits 1. Suite size after these
changes: `npx vitest run`, 298 unit tests in 30 files, all passed (replaces 285 above).

## Code map page (2026-12-15)

Commit `1578511`, Node 22.23.5 (22.24.0 on the remote machine), Vitest 5.1.2, Playwright 1.65.2. The page lists 126
source modules, 247 test names in 40 files and 20 decision titles; how it is made is in `docs/decisions/0023-code-map.md`.

- Test names against the runners' own lists (`vitest list`, `playwright test --list`): 236 plain names, all found. The
  other 11 are written for a list of cases (9) or hold a run-time value (2) and were not compared.
- A copy made with `git archive HEAD` gives the same page, with `node_modules` copied in and with it linked. The linked
  case listed the folder as a file at first; the test for it failed before the fix and passes after.
- Layout, production styles, pages served from a local folder: WebKit at 390 px and 320 px, Chromium at 1440 px in
  light and dark. No sideways scroll with every section open, no row under 44 px, no console errors.
- Full suite on the remote machine: 306 unit tests in 31 files and 100 browser tests, all passed (replaces 298 above).

## Roadmap pass conditions (2026-12-15)

Commit `4e7b8ac`, on the remote machine with Node 22.24.0, Vitest 5.1.2 and Playwright 1.65.2.

- `tests/roadmap-measures.test.ts` (3 tests) compares the roadmap and both submission texts with the pilot page's targets
  and the price in `config/sesen.json`. With the judgments target changed to 400 in the pilot page alone, or the pay
  changed to 40 sen in config alone, all 3 fail.
- Full suite: 309 unit tests in 32 files and 100 browser tests, all passed (replaces 306 above).
- The roadmap page with its stylesheet: no sideways scroll at 390 and 320 px (WebKit) or 1440 px (Chromium).
- One full run of commit `b0ec90c` failed and the next run of the same commit passed. The failure was one WebKit test,
  «a new worker goes from the start form to a ready wallet with both transaction links»: the setup steps never appeared
  after the tap on «Start setup». Cause: not known. Repeats on a remote machine, all WebKit iPhone 13: that test alone
  100 of 100 passed; the direct-funding one 100 of 100; the same tap with fonts and config delayed 120 of 120; that test
  under 6 workers 80 of 80. Nothing in the product was changed for it. The gate lost the page snapshot with the
  machine; it now prints it when a browser test fails.

## First screen on a laptop (2026-12-15)

[ADR 0024](decisions/0024-first-screen-on-laptops.md), Node 22, Playwright 1.65.2, production build on a local server, first
visit with the judge guide showing. Pixels from the top of the page to the bottom of each part, English:

| Viewport | Headline | Lead | Main button | Phone frame | Sideways scroll |
|---|---|---|---|---|---|
| Chromium 1440 x 900 | 546 | 664 | 748 | 750 | none |
| Chromium 1366 x 768 | 546 | 663 | 747 | 750 | none |
| Chromium 1024 x 768 | 506 | 620 | 704 | 750 | none |
| WebKit iPhone 13 (390 x 664) | 351 | 460 | 926 | 800 (card) | none |
| WebKit at 320 px wide | 403 | 541 | 1047 | 921 (card) | none |

- Before the change, commit `547eae1` at 1440 x 900: the lead ended at 943 px, with the main button below it.
- For these readings the card was given the live site's own `/api/live` answer. It showed payment `0x84792d0dc6…60fbc279`,
  2 CKB, 1219 ms, a scripted run, as the proof wall does. The main button did not move when the payment arrived.
- `e2e/hero.spec.ts` (4 tests in 2 browsers): the first screen in both languages, the card with a stubbed payment, a payment
  that was not scripted, and `/api/live` failing or silent. Against commit `547eae1` in Chromium the first three fail; the
  fourth passes, because that version always played the example.
- Full suite on the remote machine, commit `c35fcc2`: 309 unit tests in 32 files and 108 browser tests, all passed
  (replaces 309 and 100 above).

## First screen on a phone (2026-12-16)

[ADR 0026](decisions/0026-first-screen-on-phones.md), Node 22, Playwright 1.65.2, production build on a local server
(stand-in Fiber node), first visit with the judge guide row. Pixels from the top of the page, English; «before» is the live
site at commit `94c956d`, «after» this change:

| Viewport | Guide row | Main button (top–bottom) | «I need data» link | Product card top | Sideways scroll |
|---|---|---|---|---|---|
| WebKit iPhone 13 (390 x 664), before | 52 | 874–926 | 1130–1174 | 484 | none |
| WebKit iPhone 13 (390 x 664), after | 44 | 476–528 | 600–644 | 668 | none |
| Chromium 1440 x 900, before | 56 | 696–748 | 869–913 | 170 | none |
| Chromium 1440 x 900, after | 44 | 684–736 | 744–788 | 158 | none |
| Chromium 1024 x 768, after | 44 | 640–692 | 700–744 | 158 | none |
| WebKit at 320 x 640, after | 44 | 557–609 | 681–725 | 793 | none |

- On the iPhone 13 both links are now on the first screen; the card starts right under them. At 320 x 640 the main button
  is on the first screen and the requester link is 85 px below it.
- Malay, iPhone 13 after: main button 452–504, requester link 576–620.
- `e2e/first-screen.spec.ts` (2 tests in 2 browsers): both links fully in the first viewport, above the card on phones,
  guide row at most 44 px, the card's sentence about «Locked for you», a clean console. 4 of 4 pass on this host.
- The same spec on the remote machine: against commit `c824c1a` (before) 4 of 4 fail (Depot Sandbox job
  `berat-20261216-074455-c7a4`: «I need data» 70 % in view and guide row 56 px at 1440; main button not in view on the
  iPhone 13). Full gate at commit `26b778b` (Depot CI run `044vv9h4vc`): 320 unit tests and 126 browser tests, all passed.

## Deploy of commit `9ea5a83` (2026-12-15)

`bash deploy/deploy.sh` at about 23:30 UTC: the app image `9ea5a8382bf1` replaced `c06e2cc0d6fa`, which stays ready for rollback
(`bash deploy/deploy.sh --rollback`). It brings the code map page, the daily check fix for a lock left behind, the roadmap
text and the first screen described above to the live site.

| Check | Where | Result |
| --- | --- | --- |
| `bash deploy/deploy.sh --status` | this host | app `9ea5a8382bf1` healthy, node healthy, `https://sesen.sasateguh.com/` 200 |
| `/evidence/code.html` | `curl` | 200, page titled «Code map» |
| Links, with live evidence files compared to the commit (`node scripts/check-links.mjs --current`) | Depot Sandbox, outside the host, clean `git archive` copy, job `berat-20261215-233203-b554` | exit 0: 106 links, 102 returned their document, 4 refuse scripts (the same four as above), 0 failed |
| Landing page, live | Playwright: Chromium 1440 x 900 dark and light, WebKit iPhone 13, WebKit at 320 px | no sideways scroll, no page errors; the phone card shows payment `0x84792d0dc6…60fbc279`, 2 CKB, paid 1,219 ms after the check, which is the latest paid row of `/api/live` at 23:37 UTC |
| `/api/live` totals | `curl` | 217 locks, 163 paid, 53 not paid, 1 still locked |
| Page metadata (title, description, preview image) | host check of the public page | passed, preview image 87 KB |

`docs/images/hero.gif` was recorded again from this deploy (960 x 600, 87 frames, 7.25 s, 1.2 MB; was 1.8 MB).

## Setup clock and automatic retries (2026-12-16)

What: the setup panel's time-left line and the retries that replace «reload the page»
([ADR 0025](decisions/0025-setup-clock-and-retries.md)). Typical step times in `config/sesen.json`
`onboarding.langkah_s` (node 9 s, seed 10 s, channel 63 s, ready 1 s) come from the live runs above: «Direct channel
funding» (node, seed and ready steps) and the H1 table (the median of the six recorded channel steps).

| Check | How | Result |
|---|---|---|
| Time left from typical step times, «longer than usual» past them, which errors retry, config refuses a missing step | `npx vitest run tests/setup-time.test.ts` | 7 of 7 passed |
| Step and time left shown while the seed is held; no «reload» text; line gone when ready | `e2e/onboarding.spec.ts`, stand-in Fiber node, Chromium 1440 + WebKit iPhone 13 | passed on both |
| A failed seed starts setup again by itself («try 1 of 3»), the second run finishes, no error left | same | passed on both |
| A step stalled past `macet_s` (1 s in the test) starts again; after the last retry the line says «taking longer than usual» | same | passed on both |
| After the retries run out the error shows «Automatic tries used: 1 of 1» and the worker's retry button | same | passed on both |
| The rest of the onboarding, wallet, task and pilot browser tests with the new config keys | `e2e/onboarding.spec.ts`, `wallet`, `task`, `pilot` | 24 of 24 and 32 of 32 passed |

Screens checked (WebKit iPhone 13 at 390 px dark and 320 px light, Chromium likewise, both states): no horizontal
overflow, the time unit stays on the number's line. One outside tester had
written two comments about the worker flow in a chat; they were read after this was built and are not handled here.

The first full-suite run on the remote machine failed the stall test on both browsers, and it found a real fault: the
line «taking much longer than usual … try 1 of 1» waited for the clock's next one-second tick, so part of the wait
before a retry passed with nothing on screen. The clock now also wakes at the moment the line is due. The unchanged
test, repeated on Depot Sandbox machines from clean copies (`--repeat-each=20`, Chromium 1440 and WebKit iPhone 13):

| Code | Job | Result |
|---|---|---|
| Before, commit `a30771f` | `berat-20261216-020658-3953` | 0 of 40 passed |
| After, clock wakes when the line is due | `berat-20261216-020658-0f1e` | 40 of 40 passed |

Full suite on the remote machine, commit `73a91ec`: 316 unit tests in 33 files and 116 browser tests, all passed (replaces
309 and 108 above).

### A run replaced by the automatic retry (2026-12-16)

A review of the retries above found that a retry started a second setup run while the stalled one could still be
inside a node call, on the same node in the same page. When that call ended late, the old run dropped the peer's first
unready channel (the new run's), released the funding turn, asked for a separate seed and updated the panel again.
A reload had hidden this, because it ended the old run with the page. Fix: every await checks whether the run was
replaced, and the node drops a channel by its id, so a run only drops the channel it opened itself
([ADR 0025](decisions/0025-setup-clock-and-retries.md)).

| Check | How | Before, commit `b06aa25` | After |
|---|---|---|---|
| Old run's channel open fails late: new run's channel kept, no seed, no funding cleanup, no panel updates | `npx vitest run tests/setup-replaced-run.test.ts`, stand-in node | failed (new run ended in `channel_timeout`) | passed |
| Old run's channel open succeeds late: only its own channel dropped, no signature asked | same | failed (old run asked for a signature and submitted) | passed |
| A wait on an already replaced run ends at once | same | failed (waited) | passed |
| Replaced while the seed wallet signs: the signed transaction still goes to the node, nothing dropped | same | not run | passed |
| Onboarding browser tests | `e2e/onboarding.spec.ts`, stand-in Fiber node, Chromium 1440 + WebKit iPhone 13, this host | | 24 of 24 passed |

On the live site since 2026-12-16 about 05:20 UTC: `MIN_FREE_GB=17 bash deploy/deploy.sh` (18 GB free) replaced app image
`c7710029d335` with `1d2306bdec6d` (commit `1d2306b`); `c7710029d335` stays ready for rollback.

| Check | Where | Result |
| --- | --- | --- |
| `bash deploy/deploy.sh --status` | this host | app `1d2306bdec6d` healthy, node healthy, `https://sesen.sasateguh.com/` 200 |
| Headers and page meta | this host, `curl -I` and a page meta check | COOP `same-origin`, COEP `require-corp`, `X-Robots-Tag: noindex`; meta check passed (social image 87 KB) |
| Live smoke, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, new smoke invite code) | Depot Sandbox, outside the host, clean `git archive` copy, job `berat-20261216-052140-3c52` | exit 0: wallet ready at 69.1 s (channel step done at 68.3 s); first paid task at 93.9 s, settled in 1,107 ms, payment `0xa6e330d3a7e51c18be883215f51d4d22223aaea7a03f2107cde4e48fe44181a9`, listed in `/api/live`; failed check cancelled |

This run did not stall, so it did not trigger an automatic retry on the live site. The replaced-run case is covered by
the unit tests above only.

## Deploy of commit `c771002` (2026-12-16)

`bash deploy/deploy.sh` at about 02:40 UTC: the app image `c7710029d335` replaced `9ea5a8382bf1`, which stays ready for
rollback. It brings the setup clock and the automatic retries above to the live site.

| Check | Where | Result |
| --- | --- | --- |
| `bash deploy/deploy.sh --status` | this host | app `c7710029d335` healthy, node healthy, `https://sesen.sasateguh.com/` 200 |
| Live smoke, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, with a logger for the setup line added to the copy) | Depot Sandbox, outside the host, job `berat-20261216-024357-5fb1` | exit 0: wallet ready at 83.2 s; first paid task at 109.2 s, settled in 1,099 ms, payment `0xb831b49a0773946dab03f2f8ce613ef5533053f10b7a5e5fe74a1c95367ec31d`; failed check cancelled |
| Setup line against the real steps | same run | «about 1 min 23 s left» at 5.6 s, and the wallet was ready 77.6 s later; channel step 63.0 s against the typical 63 s in config |
| Setup panel on a phone | this host, WebKit iPhone 13, two live starts | first start: the starting-balance step had not finished after 90 s, and the script stopped there, before the 300 s stall limit, so no live automatic retry has been seen yet; second start: ready, 390 px page with no sideways scroll, no page errors |
| Links, with live evidence files compared to the commit (`node scripts/check-links.mjs --current`) | same Depot Sandbox job | exit 0: 106 links, 102 returned their document, 4 refuse scripts, 0 failed |

## Tester findings in the worker flow (2026-12-16)

Two changes from one pilot tester's comment ([PILOT.md](research/PILOT.md#tester-findings)): a note before «Start a
paid task» when the chosen kind's practice is still to come, and «Show me a failed check» on the paid screen. Measured
with `npx playwright test e2e/tester-findings.spec.ts` (Playwright 1.65.2, stand-in Fiber node, stubbed task API),
3 tests in each of 2 projects, this host, about 05:40 UTC.

| Code | Chromium 1440 | WebKit iPhone 13 | Failing step on the old code |
| --- | --- | --- | --- |
| `31e17c7` (before) | 0 of 3 pass | 0 of 3 pass | no practice note; no «Show me a failed check» button on the paid screen |
| `195272e` (after) | 3 of 3 pass | 3 of 3 pass | none |

The Malay card at 320 px has no sideways scroll (`expectFloor`), and the existing task and wallet specs
(`e2e/task.spec.ts`, `e2e/wallet.spec.ts`, 18 runs) still pass on `195272e`.

## Deploy of commit `9e2dfe0` (2026-12-16)

`MIN_FREE_GB=17 bash deploy/deploy.sh` at about 05:47 UTC (17 GB free): the app image `9e2dfe01b853` replaced
`1d2306bdec6d`, which stays ready for rollback. It brings the two tester-finding changes above to the live site.

| Check | Where | Result |
| --- | --- | --- |
| Deploy script public check | this host | `https://sesen.sasateguh.com/` 200, `wss://sesen-node.sasateguh.com/` upgrade 101 |
| Page meta (`meta-awam`) | this host | pass, og:image 87 KB |
| Live smoke, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, fresh smoke invite code) | Depot Sandbox, outside the host, job `berat-20261216-054931-76dd` | exit 0: wallet ready at 107.2 s; first paid task at 132.0 s, settled in 1,099 ms, payment `0xd7dac7c7ff990394dc1e960a90771f990851ea73e87bf271983d86968721bdd4` (listed by `/api/live`); failed check cancelled |
| New practice note in the live bundle | this host, `curl` of `/work` and its scripts | the English note text is in the served script |

## Deploy of commit `882063d` (2026-12-16)

`MIN_FREE_GB=17 bash deploy/deploy.sh` at about 08:25 UTC (20 GB free): the app image `882063d12fc1` replaced
`94c956d00d94`, which stays ready for rollback (`bash deploy/deploy.sh --rollback`). It brings the phone first screen
described in «First screen on a phone» to the live site.

| Check | Where | Result |
| --- | --- | --- |
| `bash deploy/deploy.sh --status` | this host | app `882063d12fc1` healthy, node healthy, `https://sesen.sasateguh.com/` 200, `wss://sesen-node.sasateguh.com/` upgrade 101 |
| Page meta (`meta-awam`) | this host | pass, og:image 87 KB |
| Live smoke, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, fresh smoke invite code) | Depot Sandbox, outside the host, clean `git archive` copy, job `berat-20261216-084146-8b6e` | exit 0: wallet ready at 74.8 s; first paid task at 99.5 s, settled in 1,097 ms, payment `0x875616ed76f50125017033e2b10634bfcd195fb4ae5279547f6ea562dc4ba581` (listed by `/api/live`); failed check cancelled |
| `/api/live` totals at 08:54 UTC | `curl` | 232 locks, 169 paid, 61 not paid |

### First screen (phone), live (2026-12-16)

Measured on the live site from the same Depot Sandbox job (Playwright, element positions in CSS pixels from the top of
the page, English, dark theme):

| Viewport | Guide row | Main button (top–bottom) | «I need data» link | Product card top | Sideways scroll |
|---|---|---|---|---|---|
| WebKit iPhone 13 (390 x 664) | 44 | 476–528 | 600–644 | 668 | none |
| Chromium 1440 x 900 | 44 | 684–736 | 744–788 | 158 | none |
| Chromium 1024 x 768 | 44 | 640–692 | 700–744 | 158 | none |
| WebKit at 320 x 640 | 44 | 557–609 | 681–725 | 793 | none |

The live numbers match the local build above. Malay, iPhone 13: main button 452–504, requester link 576–620.

Design rubric (nine criteria, each scored 0 to 5 by one reviewer from WebKit iPhone 13 and Chromium 1440 screenshots,
next to the strongest landing page among other entries in the same category, both taken the same hour):

| | Brand | Hero | Real product | Type | Sections | Phone | No template look | Finish | House style | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| Sesen, before (2026-12-16 05:10 UTC) | 4 | 4 | 5 | 5 | 5 | 4 | 5 | 4 | 4 | 40 of 45 |
| Sesen, after this deploy | 4 | 4 | 5 | 5 | 5 | 5 | 5 | 4 | 4 | 41 of 45 |
| Strongest other page, same hour | 5 | 5 | 4 | 5 | 5 | 5 | 4 | 5 | 4 | 42 of 45 |

The phone score rose because both ways in now sit on the first screen. The gap that is left is brand and hero: the other
page has a drawn world of its own (characters and a pattern) around its product, where Sesen has a mark, one accent and
the product card.

## Fresh clone check (2026-12-16)

The «Run it» line in the README, `npm ci && npm run build && npm start`, run exactly as written (one chained command,
no extra flags) from a copy of commit `3f01cd2` made with `git archive`, on a fresh Depot Sandbox machine: Linux
x86_64, Node v22.23.5, npm 10.9.9, no package cache. One run, 2026-12-16 10:13 UTC. Two differences from a `git clone`:
the tracked file `deploy/site.env` (host names for the deploy script; no app or build code reads it) was left out,
because the sandbox refuses files with that name, and one check script was added that starts the command in the
background and then probes the server.

| Step | Result | Time |
|---|---|---|
| `npm ci && npm run build && npm start`, then `GET /api/health` until 200 | 200, `{"ok":true,"mod":"L1","rangkaian":"testnet"}`; `npm ci` added 582 packages | 12 s from the start of `npm ci` |
| `GET /`, `/live`, `/request` | 200, the app page with its root element | |
| `GET /api/config`, `/api/live` | 200; the proof wall is empty on a new database | |
| Register a worker with a new invite code (`invite-cli.js create 1`), `POST /api/workers` | 201 | |
| `POST /api/tasks` as that worker | 503 `fiber_unavailable`, as the README says for endpoints that need a Fiber node | |

The server can only answer if install and build both exited 0, since the three steps are joined with `&&`. The check
then compares each status code with the one expected; every one matched.

An earlier run the same day (commit `6f7a596`, 09:41 UTC) ran the three steps one at a time with
`npm ci --no-audit --no-fund`; it also passed, but it was not the README line as written, so this run replaces it.

## 2026-12-16: when the in-browser node does not start (ADR 0027)

| Check | Where | Result |
|---|---|---|
| Node refused all shared memory (`RangeError`), before the change | live site, WebKit iPhone 13 | every step stayed on «Waiting», no error |
| Same, after | the built app served locally, WebKit iPhone 13 | the panel says the node could not start, with the browser's reason |
| Node refused buffers over 40 MB, after | the built app served locally, WebKit iPhone 13 and Chromium Pixel 7 | node started on the smaller buffers, 2 runs each |
| Full gate on `e95cd55` | this host | 322 unit tests, 126 browser tests passed |
| Live smoke on `e95cd5575014`, fresh WebKit iPhone 13 profile | live site, testnet | PASS: node 5.6 s, ready 62.4 s, task paid at 83.7 s |

The memory limits are simulated in the browser; no phone that fails this way was available to test.

## 2026-12-16: paid task after the link to Sesen's node dropped (ADR 0028)

| Check | Where | Result |
|---|---|---|
| Pilot tester's two tasks (13:19–13:20 UTC), before the change | live log | `send_payment`: «max outbound liquidity 0» with 500 CKB on Sesen's side; her node not in `list_peers` |
| Dry-run payment to a worker whose browser was closed | Sesen's node | the same error: a missing link is enough to cause it |
| Sesen's node dropped a test browser's link before its paid task | live site, WebKit iPhone 13 | the browser node was back within 3 s by itself; task paid. The tester's case was not reproduced end to end |
| Full gate on `4526636` and on the `worker_unreachable` change | Depot CI | 322 then 326 unit tests, 126 browser tests each, all passed |
| Live smoke on `ad99053b9906`, fresh WebKit iPhone 13 profile | live site, testnet | PASS |

Two deploy commits name the wrong source commit: `2d30c18` says «77b6» (image `a2b62ef8ebee` is from `a2b62ef`) and `ec897ec` says «1f6c…» (image `ad99053b9906` is from `ad99053`).

## 2026-12-16: Sesen's node out of memory, no peers (14:03–14:10 UTC)

| Check | Result |
|---|---|
| `docker stats sesen-fnn` after 8 days up | 1016 MiB of its 1 GiB limit, 608 GB read from disk; the container still reported healthy |
| `list_peers` on Sesen's node | empty: a pilot tester's new browser node stayed at «Starting balance arrives» because it could not connect |
| A task's invoice request (`/api/tasks/247/invoice`) | no answer from the node; the task was never locked (no invoice stored, no ledger entry for its lock) and it expired |
| Limit raised to 2 GiB (`infra/compose.yml`) and the node restarted | 5 peers back within 10 s, 31 MiB used |

The health check only asks whether the node answers RPC, so it missed this. Afterwards:

| Check | Result |
|---|---|
| Full setup and paid task from another network (a Malaysian ISP address), after the restart | WebKit iPhone 13: wallet ready in 134 s, task paid (PASS) |
| Node memory, 3 minutes apart after the restart | 108 MiB both times; the 10-minute watch log later showed it rising for the first hours after a restart, so a daily quiet restart was added (below) |
| Ledger after task 247 | no entry for its lock, no unbalanced transaction, total 0 |
| `scripts/node-watch.sh` (6 tests, readings given) and once on the live node in dry mode, under cron's bare environment | OK, memory 5 % of limit, 5 peers |

The watch's real restart was not run from the script that day; the same `docker restart` command was run by hand above. The script's own restart ran on 17 December (next section).

## 2026-12-17: quiet restart of Sesen's node from the script (01:08–01:12 UTC)

Commit: this change to `scripts/node-watch.sh` ([ADR 0029](decisions/0029-quiet-node-restart.md)). One real run on the
live node, under cron's bare environment (`env -i HOME=$HOME PATH=/usr/bin:/bin`) and the watch's lock file.

| Check | Result |
|---|---|
| `docker stats sesen-fnn` before (up since 2026-12-16 21:23 UTC) | 463.6 MiB of its 2 GiB limit |
| `scripts/node-watch.sh --quiet-restart` | `RESTARTED (quiet) before: memory 20% of limit, rpc ok peers=2, 0 tasks in progress (check 1); after 10s: 0% of limit, rpc ok peers=5`, exit 0 |
| `docker stats sesen-fnn` after | 29.43 MiB; container healthy |
| Live smoke after the restart, fresh WebKit iPhone 13 profile, new smoke invite code | PASS: wallet ready in 92.4 s, task paid (settle 4102 ms, payment `0x7c6288b2…`), failed check refunded (`0x0ab7cd9b…`) |
| `scripts/payment-reconcile.sh --since 2026-12-17T01:00:00Z` | 2 decided tasks, mismatches: none |
| `tests/node-watch.test.ts` | 12 passed; on the previous script 5 of them fail (it restarted for memory with tasks in progress and had no quiet mode) |
| Cron | daily at 22:20 UTC, same lock as the 10-minute watch; run once in dry mode under the bare environment: `RESTARTED (quiet, dry) …, 0 tasks in progress (check 1)`, exit 0 |

The memory figure in the script's line is anonymous memory only (page cache left out), so it reads lower than
`docker stats`.

## Node kill test

Date: 2026-12-17, 22:32–22:48 UTC. Live site `sesen@2fd395e1c697` during the runs, fnn 0.10.1, one scripted worker
(`smoke-…`, a new invite code) in WebKit at iPhone 13 size, `scripts/node-kill-test.sh` ([ADR 0036](decisions/0036-node-status-and-kill-test.md)).
Each kill is `docker kill -s KILL sesen-fnn` followed by `docker start sesen-fnn`, with the node watch lock held and
no task of a real person in progress (checked in the database before each kill). Runs at least 5 minutes apart; the
test stops at the first failed run. After each run `scripts/payment-reconcile.sh --since 22:31 UTC`.

| Run | Node killed | Node answering again | Task result | Settle | Reconcile |
|---|---|---|---|---|---|
| 1 | 22:33:54 UTC, payment locked | after 8.1 s (4 peers) | PAID, task 283 (`0x064160a9…`) | 6,315 ms | mismatches: none |
| 2 | 22:38:57 UTC, payment locked | after 10.3 s (4 peers) | PAID, task 284 (`0xf4e985d5…`) | 4,134 ms | mismatches: none |
| 3 | 22:44:17 UTC, answers sent, before the settle | after 7.6 s (4 peers) | **failed**: the server passed task 287 (`0xd301a4d4…`) but the page stopped with «The release is taking longer than usual» after 5 minutes | none | 1 mismatch: task 287 holds its 2.2 CKB lock, node payment `Inflight` |

Result: **2 of 3 runs passed.** The test stopped after run 3, as it must; no fourth run was made.

**What happened in run 3.** Sesen's node came back in 7.6 s, but it cannot dial a worker's browser node, and the
browser dialled Sesen's node only before sending the answers. The settle therefore never crossed the link. When the
browser closed, the worker's channel ended up closed on chain (fnn reports it `Closed`,
`UNCOOPERATIVE_REMOTE|WAITING_ONCHAIN_SETTLEMENT`, closing transaction
[`0x753ec073…`](https://testnet.explorer.nervos.org/transaction/0x753ec0737e72eff47b76c409e2e2f26a479c70b0a8d4d7076491cf5682ec142b)),
with the 2 CKB payment still an outgoing lock that expires on 2026-12-20 at 05:23:58 UTC. What the node does at that
time has not been seen yet, so it is not claimed here.

**Fix.** While it waits for a settle to finish, the worker's page now dials Sesen's node again when the link is gone
(`apps/web/src/lib/task.ts`, `releaseTask`); `tests/task-flow.test.ts` has a test that fails on the previous code.
The fix is live from `sesen@aec79a96ff96`; it has not been through a kill test, because the test allows three runs.

Between runs 2 and 3 (22:39:38–22:39:59 UTC) another scripted worker (`smoke-…`, a separate check) did two tasks on
the same node: one passed and paid, one failed check refunded; the reconcile above counts both and finds no mismatch.

`/api/health` now reports the node (`"node":{"reachable":true,"version":"0.10.1","channels":106,"peers":4,…}` at
22:53 UTC after the deploy), and the evidence index shows it as «Platform node now».

## 2026-12-16: example batch price matches the server

The landing page's example batch divided by all five items of a task, but one of the five is Sesen's hidden check,
which nobody is paid for. The server's cost preview (`costPreview`, `apps/api/src/requesters.ts`) already divided by
four. The landing page now uses the same sum.

| Check | How | Result |
| --- | --- | --- |
| Page and server agree | `tests/home-figures.test.ts`: `exampleBatch` against `costPreview` for the example batch in `config/sesen.json`, and fixed inputs (2,000 items × 3, five items per task, 30 sen, 10 %) | 1,500 tasks both; RM 450 + RM 45 = RM 495 |
| New check fails on the old sum | same file against the previous `apps/web/src/lib/pricing.ts` | fails: 1,200 tasks against the server's 1,500 |


## 2026-12-16: seed limits with an invite code, said on the first screen (ADR 0021 amended)

A tester on a network that had reached 12 setups was refused with `seed_limit_ip` only after typing a name, an
invite code and four quiz answers. A worker who joined with an invite code is now not held to the per-network limit;
the daily limit (120), the code's uses and the pause switch still hold. The start form asks `GET /api/setup/room`
before registering.

| Check | How | Result |
| --- | --- | --- |
| 13 setups from one network with a code | `apps/api/test/seed-limits-invite.test.ts`, limits 12 per network and 120 per day, in-memory database | 13 × HTTP 201; the next worker without a code: 429 `seed_limit_ip`; another network without a code: 201 |
| Worker 121 of the day | same file, 120 workers with a code from different networks, then one more | 429 `seed_limit_day`; 120 seeds sent |
| First-screen answer | same file: no code, usable code, unknown code, used-up code, full day, paused | `open` and `reason` as expected in all six |
| New checks fail on the old code | same file against `apps/api/src` at `55328b7` | 5 of 7 fail (the 13-with-a-code test among them) |
| Start form, Chromium 1440 and WebKit iPhone 13 | `e2e/setup-room.spec.ts` with `onboarding`, `pilot` and `first-screen` specs, Depot Sandbox from a `git archive` copy | 44 passed; a busy network shows the sentence before anything is typed and registers no worker; a usable code goes on; a full day disables Start setup (Malay, 320 px) |
| Live after deploy `6908c5bd6b00` | `curl https://sesen.sasateguh.com/api/setup/room`; WebKit iPhone 13 on `/` and `/work`, Depot Sandbox | `{"open":true,"reason":null,"invite":"none"}`; landing page shows RM 495 (no RM 396); start form open, no notice |
| Live smoke, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, fresh smoke invite code) | Depot Sandbox, outside the host, clean `git archive` copy, job `berat-20261216-212903-e143` | exit 0: wallet ready at 89.6 s; first paid task at 114.9 s, settled in 1,107 ms, payment `0x5085ca9a7feca00679d3e34f995e90117f413d8edf267dd121cbb50c0e0a7d6b`; failed check cancelled |

## 2026-12-16: a task whose time ran out (tester finding)

An outside tester's first task (task 210, 2026-12-15 18:15 UTC) was given back by the browser's timer 823 ms after its
five-minute deadline and recorded `abandoned/left`, so the screen said «you left the task». `abandon()` now records
`expired/timeout` when `expires_at` has passed; the task card warns when `amaran_masa_tugasan_s` (60) seconds are left.

| Check | How | Result |
| --- | --- | --- |
| Server: late = timeout, early = left | `apps/api/test/tasks.test.ts` «time out», «leave early» | both pass; the late task refunds the requester after the invoice is cancelled, ledger balanced |
| New check fails on the old code | same tests against `apps/api/src/tasks.ts` at `4959863` | «time out» fails (`abandoned/left`), «leave early» passes |
| Browser cancels the invoice either way | `tests/task-flow.test.ts` (expired reply from `/abandon`) | invoice cancelled, then confirmed; result `expired/timeout` |
| Warning, then «the time for the task ran out», Chromium 1440 and WebKit iPhone 13 | `e2e/task.spec.ts` (limit 6 s, warning at 3 s in the stub) with `e2e/floor.spec.ts`, `--repeat-each=3`, Depot Sandbox from a `git archive` copy (`berat-20261216-223843-5cf5`) | 96 passed |
| Live after deploy `3183cc2c983a` | `curl https://sesen.sasateguh.com/api/config` | `had_masa_tugasan_s` 300, `amaran_masa_tugasan_s` 60 |
| Live smoke, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, fresh smoke invite code) | Depot Sandbox, outside the host, clean `git archive` copy, job `berat-20261216-230350-6762` | exit 0: wallet ready at 99.9 s; paid task settled in 1,112 ms, payment `0x3ee07fcd70bfa736e9bd3a8c278eb0f85b0151dbe3b786cdfbf10304e87cb991`; failed check cancelled (`0x11ae20c966972554cf4e35e05b1a4ca7b8648bf43b758fb5e075a2f527e40d72`) |

## 2026-12-17: the channel reserve and a failed hidden check (tester findings)

Two outside testers wrote on 2026-12-16 ([PILOT.md](research/PILOT.md#tester-findings)). One saw 101 CKB go into the
channel during setup and 1 CKB in the wallet. The other asked which check sentence was wrong after a failed check.
Setup and the wallet now name the reserve with amounts from `config/sesen.json` (`dana_pekerja_ckb`, new key
`rizab_saluran_ckb`, the 100 CKB measured in ADR 0002). The config loader refuses a reserve at or above the funding.
A failed `gold_wrong` check says why the sentence is not shown, plus one reading tip for the task's kind. The check
sentence and its answer are not shown: each kind has one shared pool of check sentences. Nothing changes in the API.

| Check | How | Result |
| --- | --- | --- |
| Config refuses a reserve at or above the funding | `apps/api/test/config.test.ts` (reserve 101 and 150 against funding 101) | 2 pass; both fail on the old loader at `8c85be8` |
| A failed check's API answer carries no check sentence or answer | `apps/api/test/tasks.test.ts` «gold_wrong» (no gold answer, no gold key, items as shown before, no gold text outside the items) | pass on the new code and on `8c85be8`: a guard, since the API did not change |
| Reserve words come from config, EN and BM at 320 px | `e2e/tester-findings.spec.ts` «the reserve», with a fixture config of funding 110 and reserve 90 | 4 of 4 pass (Chromium 1440, WebKit iPhone 13); 4 of 4 fail on the UI at `8c85be8` |
| Why the sentence is hidden + the word-tagging tip after a wrong check sentence | `e2e/task.spec.ts` «a wrong check sentence» | 2 of 2 pass; 2 of 2 fail on the UI at `8c85be8` |
| No other task or tester-finding spec broke | `npx playwright test e2e/tester-findings.spec.ts e2e/task.spec.ts`, Playwright 1.65.2, stand-in Fiber node | 22 of 22 pass |
| Tips use no word from a check sentence | project gate check over `config/tugasan/t*.json` and both language files | pass |

The Playwright runs ran in Depot Sandbox from a `git archive` copy of the working tree (jobs `berat-20261217-000427-deb2`
for the new code, `berat-20261217-001316-57b7` for the old UI and config with the new tests). Not live yet: the next
deploy carries it.

## 2026-12-17: a batch finishes, and a batch link serves its batch first (API)

Before: a task needed four of the requester's sentences left for the worker, so a batch of 3 sentences × 1 person
never started and 10 × 1 stopped at 8 of 10 ([ADR 0030](decisions/0030-short-last-task-and-batch-link.md)). Now the
last task carries the sentences left at the same share of the pay. Vitest 5.1.2 on Node 22, stand-in Fiber node, in-memory
database, config from `apps/api/test/support/fixture.ts` (task of 5 items, pay 2 CKB, fee 10 %).

| Check | How | Result |
| --- | --- | --- |
| Every sentence judged `redundancy` times; requester charge ≤ `costPreview`; ledger balanced | `apps/api/test/batch-finish.test.ts`: 3×1, 5×1, 10×1 and 10×3, each with the minimum number of workers (= redundancy) and with two more, workers taking tasks in turn until none is offered | 8 of 8 pass |
| Same scenarios on the old picker | the same file without the two new helper imports, on `a9e22a0` | 8 of 8 fail: 3×1 judged 0/0/0, 5×1 stopped at 4 of 5, 10×1 at 8 of 10, 10×3 with 3 workers `[2,2,3,3,3,3,2,2,2,2]` |
| A short task pays its share and needs its share of the minimum time | same file: 2 sentences left → 3 items, amount ⌊2 CKB × 2/4⌋; 15 s × 3/5 = 9 s | pass |
| Batch link: linked batch first, then the usual order; ids 999999, `"abc"`, -1, 1.5 change nothing; an unpractised kind asks for its practice quiz | same file, two tests | pass; both fail on `a9e22a0` |
| Nothing else in the API broke | `npx vitest run` in `apps/api` | 19 files, 166 tests pass |

Not live yet: the next deploy carries it.

## 2026-12-17: the requester loop on screen (sample sentences, worker link, answers table)

[ADR 0031](decisions/0031-requester-loop-screens.md). Vitest 5.1.2 and Playwright 1.65.2 on Node 22.23.5, on this
host, in-memory database. Config for the API test from `apps/api/test/support/fixture.ts`.

| Check | How | Result |
| --- | --- | --- |
| Sample sentences: 8 of the template's own items, 1 worker per item; two tasks from the batch link judge 8 of 8; the results route and the JSONL export both hold the 8 answers | `apps/api/test/batch-results.test.ts`, real API with the stand-in Fiber node; another running batch exists | pass |
| Votes of a `smoke-…` worker: in the results marked `scripted`, not in the majority or agreement, not in the export | same file | pass |
| Another workspace's batch is 404; no link is 401 | same file | pass |
| The same file on the code before this change (`1c74808`: API source, config and test fixture put back) | `git stash` of those files, then the same command | 3 of 3 fail |
| A judge in one browser: sample → Create → Launch → worker link → (setup ends on `/work` without the query) → two tasks → «8 of 8 items answered», 8 rows with their answer, JSONL with the same 8 answers; floor at 1440 and 320 px | `e2e/batch-link.spec.ts`, Chromium 1440 and WebKit iPhone 13; workspace, batch and link on the real API, worker task endpoints and the requester's results/export stubbed from the answers the worker tab sent (no platform node in the e2e server) | 2 of 2 tests pass in both browsers; each task request body was `{kind: "T3", batch: <id>}` |
| Scripted vote marked, item without answers says so, 320 px stack fits | same file, second test | pass in both browsers |
| Requester workspace spec unchanged | `e2e/request.spec.ts` | 3 of 3 pass in both browsers |
| Everything else in Vitest | `npx vitest run` at the root | 40 files, 369 tests: all pass after the evidence pages were built again |

Live since the deploy of `a53eff0` on 2026-12-17; the live run is in the next section.

## 2026-12-17: the requester loop on the live site, from outside the host

`node scripts/asap-peminta.mjs --browser webkit` (added in this change; the worker steps it shares with
`scripts/asap-hidup.mjs` are in `scripts/asap-worker.mjs`), Playwright 1.65.2 WebKit with the iPhone 13 profile, on a
Depot Sandbox machine (job `berat-20261217-033158-6c9c`), against `https://sesen.sasateguh.com` running `a53eff0`,
2026-12-17 03:38 UTC. A fresh smoke invite code made for this run; the worker's name starts `smoke-`, so its answers
are scripted. One browser, two tabs, n = 1 run.

| Step | Seconds from start | Result |
| --- | --- | --- |
| Workspace opened, DEMO testnet credit added | 4.4 | pass |
| «English words», «Load 8 sample sentences», Create batch, Launch | 38.6 | batch 11 «Running», worker link `/work?batch=11&kind=T2` |
| Worker tab opens the link: setup, seed and channel on chain | 137.4 | one transaction `0x617543d6e7101a47ebc6f610e5e72020817911e0aef16f49b79090a8a3375544` for seed and channel, `committed` |
| Quiz, then the note «You opened a batch link…» shows | 138.5 | pass |
| Task 1 from batch 11 (4 batch sentences + 1 check) | 162.0 | PAID, settle 1,110 ms, `0xba2a5ec47d79e559a5ca2248b16fc06f1fc655885341dd769e3aefa60a564c51` |
| Task 2 from batch 11 (the other 4) | 183.0 | PAID, settle 1,074 ms, `0xae65a766921ca04869d201afb42a062318f8feb8cccd0f8a9b55ecc279a90970` |
| Wallet shows the reserve sentence | 183.0 | «… The channel also holds your 100 CKB reserve, which comes back to you with this balance when you withdraw.» |
| Requester tab, «Show answers» | 183.6 | «8 of 8 items answered», 8 rows, each answer marked «scripted» |
| Download JSONL | 184.4 | 8 lines, 0 votes (scripted answers are left out of the file) |

Result: PASS, no page errors. The smoke worker leaves ordinary sentences blank, so every answer reads «no English
words». A file holding human answers is shown by `e2e/batch-link.spec.ts` and `apps/api/test/batch-results.test.ts`
(previous section).


## Batch kept for people (2026-12-17)

[ADR 0032](decisions/0032-batch-kept-for-people.md). Deploy `sesen@6a29a528548d` at 04:18 UTC (schema 9 of 9);
no task was requested, locked or submitted before it.

| Step (04:20 UTC, inside the app container) | Result |
|---|---|
| `batch-cli.js people 1 t2-rojak 8 3 "Sesen-BM-3 T2 (people)"` | batch 12, running, people-only, team workspace: 8 sample sentences + 12 gold items, 3 answers per sentence = 6 tasks |
| `batch-cli.js pause 1`, `pause 8` | both were `running`; now `paused` (batch 1 had every sentence at 3 answers already) |
| `pickTask` on the live database, read-only, T2, a new worker | batch 12, 4 sentences + 1 gold item |
| same for the newest `smoke-…` worker | no task |

Worker link for the batch: `https://sesen.sasateguh.com/work?batch=12&kind=T2`. 
The pause was a mistake and lasted from 04:20 to 04:49 UTC. With batches 1 and 8 paused and batches 10 and 11 fully
answered, a scripted worker had no T2 task at all: a live smoke at 04:37 UTC failed with «No task is waiting right
now», the daily check would have failed the same way, and after the 6 tasks of batch 12 people would have had no T2
task either. The pause was not needed: `pickTask` already serves people batch 12 first and never gives it to a
`smoke-…` worker.

| Step (04:49 UTC) | Result |
|---|---|
| `batch-cli.js resume 8`, `resume 1` | both `running` again, their original state; nothing is left to resume later |
| Answer slots still open, T2 | batch 8: 442 before the check below; batch 12: 24; batches 1, 10, 11: 0 |
| `pickTask`, read-only, a new worker | batch 12 (people first) |
| same for the newest `smoke-…` worker | batch 8 |
| `scripts/daily-check.mjs`, the command the nightly job runs, with its own smoke code (on the host, Chromium) | exit 0, first try: PAID at 118.3 s, settle 1,116 ms, `0x6b85fc50e127612fe2fdd8d8c10be83f6044fbfdce9e647b77f26852bef4746a`; the failed check moved nothing |
| Batch 12 after that check | 24 slots open: the scripted worker took none |

Unit tests: `apps/api/test/people-batch.test.ts` 3/3; its two serving tests fail on the previous `task-pick.ts`.

## 2026-12-17: phone screens, each step from its title, and a short proof wall

[ADR 0033](decisions/0033-phone-steps-and-short-wall.md). Playwright 1.65.2 on a Linux sandbox outside the host, the
built app with the stand-in node and stubbed endpoints, iPhone 13 viewport (390 x 664).

| Check | Result |
|---|---|
| `e2e/step-top.spec.ts` and `e2e/live.spec.ts`, Chromium and WebKit, each test three times | 90 of 90 passed |
| `e2e/step-top.spec.ts` on the previous screens, WebKit | 5 of 5 failed: the title was cut off or low after the start form, after a practice item and after a new batch; there was no «More» |
| Height of `/live` with 100 payments, 137 locks and 40 funding transactions, WebKit, English | 4,651 px (the live site before: 20,518 px); the test holds it under 5,000 px in both languages |
| Live `/live` after deploy `sesen@cdb68c271ebd`, WebKit iPhone 13, from outside the host, 2026-12-17 | 4,693 px in English, 4,804 px in Malay, ten payments and ten funding transactions, no sideways scroll; one tap on «Show more payments» gives 20 rows |
| Live smoke, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, fresh smoke invite code), Depot Sandbox, job `berat-20261217-062439-1907` | exit 0: wallet ready at 64.8 s; task PAID at 90.1 s, settle 1,096 ms, `0xe549db46738e2aa9b110b37fc050f47214706fa738fdc8e24fab063e9c568c01`; the failed check moved nothing |
| `e2e/step-top.spec.ts` and `e2e/tester-findings.spec.ts` after the channel reserve sentence moved back onto the funding step, Chromium and WebKit, Depot Sandbox job `berat-20261217-082344-a292` | 20 of 20 passed; the two reserve tests check the sentence is visible without opening «More» |
| The two reserve tests on the screens of `cdb68c2` (reserve under «More»), Depot Sandbox job `berat-20261217-083155-4545` | 4 of 4 failed |
| Live setup screen after deploy `sesen@83d6c039cf31`, WebKit iPhone 13, from outside the host (fresh smoke invite code each), 2026-12-17 | English and Malay: «100 CKB of it stays in the channel as your reserve…» / «100 CKB daripadanya kekal dalam saluran sebagai rizab milik anda…» shown on the «Payment channel opens» step with «More» closed; no sideways scroll |

## 2026-12-17: the pilot page, the submission text and the deck give the same numbers

`bash scripts/pilot-metrics.sh --json` on the production database at 09:33 UTC, cohort `pilot`: 21 worker accounts,
7 paid accounts, 7 paid tasks with a median release of 521 ms, 50 judgments, 4 surveys. One paid account is Hana's
(team); without it, 6 paid tasks with a median of 522 ms from 6 accounts on 3 network addresses, counted as 5 people
(two accounts on one address count once; three family members on one home connection are known). The count has not
moved since 2026-12-16 15:18 UTC, so the submission text's count of 16 December 17:18 UTC still holds.

| Check | Result |
|---|---|
| Live `https://sesen.sasateguh.com/evidence/pilot.html` after deploy `sesen@57dfb48865bc` | «21 worker accounts», «5 people outside the team», «6 paid tasks», «522 ms», the same as `docs/hantar/SUBMISSION.md` and the deck's pilot line |
| Live `evidence/deck.pdf` against `docs/deck.pdf` | same sha256 (`0e1b7152adfe…`), 12 slides |
| Deck number check (every number on a slide found in README, TEST-RESULTS, MARKET, GTM-ROADMAP, PILOT, REAL-VS-SIMULATED) and style check | 20 numbers, 0 missing; 0 style findings |
| Deck text size, measured in Chromium on the 1920 px canvas | smallest content text 30 px, none under 24 px |
| `node scripts/check-links.mjs --current` from outside the host, clean `git archive` of `ac2b2fd`, Depot Sandbox job `berat-20261217-095915-9f16` | exit 0: 110 links, 106 ok, 4 refuse scripts, 0 failed; the run before the marker fix (`berat-20261217-095113-ac11`) failed `/api/config` and `/api/setup/room` as «app shell not found» |
| Page metadata check of `https://sesen.sasateguh.com/` after the deploy | passed (og:image 87 KB) |
| Stray backtick in the row above turned into a link to the site root followed by an encoded backtick on `evidence/test-results.html`; `check-links.mjs` on `fb29b6b` | exit 1: 111 links, 1 failed (not-found screen answers 200). Fixed in `6d97517`, with a test that fails on any backtick or markup in an evidence-page link address (red on the old row, green after) |
| Deploy `sesen@6d9751778b32`, then page metadata check of `https://sesen.sasateguh.com/` | passed (og:image 87 KB); live `evidence/test-results.html` and `evidence/code.html` byte-identical to the commit |
| `node scripts/check-links.mjs --current` from outside the host, clean `git archive` of `6d97517` deploy tags commit, Depot Sandbox job `berat-20261217-103332-6c6a` | exit 0: 110 links, 106 ok, 4 refuse scripts, 0 failed |
| The row recording the fix above wrote the broken address in full, and `check-links.mjs` reads addresses from prose too; `check-links.mjs --current` on `95540bd` | exit 1: 111 links, 1 failed. Fixed in `54017f7`: the row now describes the address in words, and a new test fails on a backtick or markup in any address the check collects, prose included (red on `95540bd`, green on `54017f7`) |
| Deploy `sesen@54017f70b854`, then page metadata check of `https://sesen.sasateguh.com/` | passed (og:image 87 KB); live `evidence/test-results.html` and `evidence/code.html` byte-identical to the commit |
| `node scripts/check-links.mjs --current` from outside the host, clean `git archive` of `54017f7` (the deployed commit), Depot Sandbox job `berat-20261217-165734-ae95` | 110 links: 106 ok, 4 refuse scripts, 0 failed; no live evidence file differs from the commit |
| Live smoke after that deploy, WebKit iPhone 13 (`node scripts/asap-hidup.mjs --browser webkit`, fresh smoke invite code), same Depot Sandbox job | exit 0: cross-origin isolated; wallet ready at 103.9 s; task PAID at 129.1 s, settle 1,099 ms, `0xbcde0144df2a1608e06ef35d031a81aa067d41599440ccdf28209636b0304f33`; the failed check moved nothing |

## 2026-12-17: the batch form opens on «English words» (ADR 0034)

The requester form now opens on a kind this browser already passed the practice quiz for, then on
`peminta.templat_lalai` (`"T2"`, «English words»), then on the first template, and lists it first.

| Check | Result |
|---|---|
| `tests/default-template.test.ts` (three orders of choice, list order, the shipped kind has a template file) on a clean `git archive` of `942c913` with only the new test copied in | fails: the module it tests does not exist |
| The same test on `bd56ab6` | 5 of 5 pass |
| `e2e/request.spec.ts` and `e2e/batch-link.spec.ts`, Chromium 1440 and WebKit iPhone 13, on the host | 10 of 10 pass; the first requester test now also checks that the form opens on the configured kind, listed first |
| Test gate on Depot CI for `bd56ab6`, first run | Vitest 380 of 380; Playwright 153 of 154: `[webkit-iphone13] e2e/onboarding.spec.ts:72` (the quiz on `/work`, not touched by this change) did not see the quiz within 5 s |
| That test alone, WebKit iPhone 13, `--repeat-each=40`, clean `git archive` of `bd56ab6`, Depot Sandbox job `berat-20261217-175601-63cd` | 40 of 40 pass |
| Test gate on Depot CI for `bd56ab6`, second run, same commit | Vitest 380 of 380, Playwright 154 of 154, all green |
| Deploy `sesen@bd56ab6312d8`, then page metadata check of `https://sesen.sasateguh.com/` | passed (og:image 87 KB) |
| Live requester smoke from outside the host: `node scripts/asap-peminta.mjs --browser webkit` (now checks the opened template before loading samples, no tap on a kind), Playwright 1.65.2 WebKit iPhone 13, fresh smoke invite code, Depot Sandbox job `berat-20261217-182425-f37e`, 2026-12-17 18:30 UTC, n = 1 | exit 0: the form opened on «English words», checked, at 4.6 s; batch 16 launched, worker link `/work?batch=16&kind=T2`; one practice round, then 2 tasks PAID (settle 1,104 ms and 1,081 ms, `0x1458ed8a3c1c3bdc05d6dc1861593d63956d83c72c45f19cfe0555a03e7449ed`, `0x6ae3462a5c1ae51a6c26fdeacfb9c69785609afd35878fa464651d7a40b270f4`); «8 of 8 items answered», 8 rows marked scripted, the download holds 8 lines and 0 scripted votes |
| `node scripts/check-links.mjs --current` from outside the host, clean `git archive` of `bd56ab6` (the deployed commit), Depot Sandbox job `berat-20261217-183627-ec26` | exit 0: 110 links, 106 ok, 4 refuse scripts, 0 failed |

## 2026-12-17: a second batch kept for people, from chosen sentences (ADR 0035)

[ADR 0035](decisions/0035-people-batch-from-lines.md), commit `199767a`. Deploy of that commit was held: `df -BG /` showed
16 GB free at 19:36 UTC, below the 17 GB the deploy script needs, so the live image is still `2fd395e`. The batch was
made in the app container with a one-off script that runs the same steps as the new `createPeopleBatch(…, lines)`
against the modules already in the image (`parseRows`, `createBatch`, people-only flag, `setBatchStatus` launch, one
transaction). No task was requested, locked or submitted at the time.

| Step (19:36–19:40 UTC, live database) | Result |
|---|---|
| Sentences of `data/t2-rojak-batch-2.txt` in batch 8 with a passed answer from a non-scripted worker, read-only | 0 answers: 98 of 102; 1 answer: 4 |
| First 30 of the 98, workspace 1, 2 answers each, «Sesen-BM-2 T2 people» | batch 17, running, people-only, 30 sentences + 12 gold items |
| `pickTask` read-only, T2, only batch 17, newest non-scripted worker | batch 17, 4 items |
| same for the newest `smoke-…` worker | no task |
| `apps/api/test/people-batch.test.ts` on the host (`--testTimeout=60000`; host load average 12–24 made the 5 s default time out on the unchanged tests too) | 5 of 5 passed |

Worker link for the batch: `https://sesen.sasateguh.com/work?batch=17&kind=T2`. `batch-cli.js people-lines` reaches the
live site with the next deploy.


## 2026-12-17: Fiber fee per paid task (testnet)

For [MARKET.md](MARKET.md) «Payout fees compared». `bash scripts/payment-fees.sh` runs `scripts/payment-fees.mjs` in the
app container (live image `2fd395e`, `fnn` v0.10.1): for every task with status `passed` it reads fnn `get_payment` and
its `fee` field. Read only; run at 2026-12-17T20:24Z.

| Cohort | Paid tasks (n) | Fee, shannons: min / median / p95 / max | Paid between (UTC) |
|---|---|---|---|
| Scripted `smoke-…` workers | 190 | 0 / 0 / 0 / 0 | 2026-12-08 06:04 – 2026-12-17 18:33 (both cohorts) |
| People | 7 | 0 / 0 / 0 / 0 | |
| All | 197; not found on the node: 0 | 0 in 197 of 197 | |

Why zero: the platform node pays each worker over the worker's own direct channel, one hop, so no routing fee applies.
On-chain fees fall at channel open and at withdrawal, not per task. Testnet CKB has no value.

## 2026-12-17: deck market slide from the bottom up, pilot line from the count

The deck's market slide (slide 8) now carries the [MARKET.md](MARKET.md) «Bottom-up market» numbers: 5 named builders of
Malay models or data, the same 2,000-item batch at the Sesen working price and at Prolific's floor, 710,395 bachelor's
students, and the Fiber fee per paid task. The go-to-market slide's pilot line is the `bash scripts/pilot-metrics.sh`
count read at 2026-12-17T21:51Z (cohort `pilot`: 21 joined, 7 paid workers; with one network address counted once and
Hana not counted, 5 people outside the team, 3 of them family, as in [research/PILOT.md](research/PILOT.md)).

| Check | Result |
|---|---|
| Deck built by the judging-pack engine | 12 slides; `docs/deck.pdf` sha256 `fecb3464c1c5…` = `deck/JANA.json` |
| Deck number check (every number on a slide found in README, TEST-RESULTS, MARKET, GTM-ROADMAP, PILOT, REAL-VS-SIMULATED, `config/sesen.json`) and style check | 35 numbers, 0 missing; 0 style findings |
| Deck text size, measured in Chromium on the 1920 px canvas | smallest text 24 px (slide header), none under 24 px |
| Slides 8 and 9 looked at as images | no overlap, no text cut off |

## 2026-12-18: preimages of paid tasks, checked in the browser (ADR 0037)

The proof wall and the new [payment proofs page](https://sesen.sasateguh.com/evidence/proofs.html) publish the preimage
of each paid task; the reader's browser computes sha256 of it with Web Crypto and compares it with the payment hash.
Live image `a554a53`, `fnn` v0.10.1, CKB testnet.

| Check | How | Result |
|---|---|---|
| `/api/live` on the live site, read at 2026-12-18T01:54Z | Python `hashlib.sha256` over each `preimage`'s bytes, compared with `paymentHash` | 100 rows shown; 58 paid rows, 58 match, 0 mismatch; 0 rows that are not paid carry a preimage |
| Export for the proofs page, 2026-12-18T01:49Z | `bash scripts/export-proofs.sh` (read only, in the app container), then the same Python check | 201 paid tasks, 201 match; 194 from the scripted live check, 7 by people; fields: hash, preimage, amount, kind, paid time, scripted flag |
| API tests (stand-in Fiber node) | Vitest `apps/api/test/live-admin.test.ts`, `apps/api/test/proofs.test.ts` | preimage on the paid row only; none while locked or settling; the export lists paid tasks only, with no pseudonym, key or invoice |
| Browser check logic | Vitest `tests/preimage-check.test.ts` | a real pair matches; one changed character in the preimage or the hash fails (5 random pairs) |
| `/live` Check | Playwright `e2e/live-preimage.spec.ts`, Chromium 1440 and WebKit iPhone 13, Depot sandbox | 2 of 2 passed: «Paid» row matches, a row with a changed hash shows «Does not match», a cancelled row has no Check; no overflow at 320 px in Malay |
| Proofs page | Playwright `e2e/evidence-proofs.spec.ts`, Chromium 1440 and WebKit iPhone 13, Depot sandbox, with `e2e/live.spec.ts` and `e2e/live-preimage.spec.ts` | 24 of 24 passed; «Check every row» reads «201 of 201 rows match»; one changed hash character makes its row «Does not match»; no overflow at 320 px |

## 2026-12-18: requester workspace at body size on a desktop

Judges found the requester workspace small and dense on a laptop. From 1024 px wide, its notes, figure names, status
pills, worker numbers, task-kind chips and answers table now use the body size token, and each answer row is at least
44 px tall with three spacing units between columns. Phones keep the stacked table. Playwright 1.65.2, local server on
an in-memory database, results endpoint answered by a frozen three-item fixture.

| Check | How | Result |
|---|---|---|
| Base text and rows, before the change | `e2e/requester-desktop.spec.ts`, Chromium 1440, on `35caa0f` | failed as intended: table cells 13 px, worker numbers 12 px, notes 13 px |
| Base text and rows, after the change | same spec, Chromium 1440 | passed: every measured element ≥ 16 px, every answer row ≥ 44 px, column gap ≥ 16 px; no sideways scroll at 320 px |
| Phones | same spec, WebKit iPhone 13 at 390 px and 320 px | passed: no sideways scroll, column names stay as labels |
| Existing requester flows | `e2e/request.spec.ts` and `e2e/batch-link.spec.ts`, Chromium 1440 and WebKit iPhone 13 | `batch-link` 2 of 2 passed; `request` 6 of 6 passed on the second run (two WebKit tests timed out in the first run at host load 36 and passed unchanged in the second) |

## 2026-12-18: demo film, fourth cut (161 s)

`video/demo.mp4` replaced by a 161-second cut, rendered on 2026-12-18 at 00:50 UTC. It keeps the worker run filmed on
2026-12-15 and adds two scenes from the live site on 2026-12-17: the requester results page, where scripted answers
are marked and kept out of the download, and the pilot page. The closing caption no longer says there are no outside
users.

| Check | How | Result |
|---|---|---|
| Length, loudness, peak | the package's final step (ffprobe + `ebur128`), recorded in `video/JANA.json` | 161.0 s video, 160.993 s audio, 1920 x 1080, −16.5 LUFS, −3.5 dBTP; sha256 `0bb346b11c8f…` = `video/JANA.json`; checks V3, V4, V5 passed |
| Length, read again in the repo | `ffprobe` on `video/demo.mp4` | 161.000 s video, 160.993 s audio |
| Captions track | `python3 scripts/video-captions.py`, then `--check` | rebuilt from the narration timing of this cut (14 voice lines); exit 0, 34 cues, last cue ends at 2:38.8 |

## 2026-12-18: live site on commit `4c563fd`, smoke from a browser

Deploy of `4c563fdd0b9e` at 18:34 UTC (the fourth film cut, the pilot page and README changes of the same day).
Both live smoke scripts ran on the real domain and CKB testnet through the host's browser queue, each with a fresh
smoke invite code made for this run, all four started at 18:35:59 UTC, n = 1 each. Not part of the test gate.

| Check | How | Result |
|---|---|---|
| Deploy | `deploy/deploy.sh --status` | app `4c563fdd0b9e` healthy, platform node healthy; `https://sesen.sasateguh.com/` 200, node WebSocket upgrade 101 |
| Page metadata | `meta-awam https://sesen.sasateguh.com/` | passed (og:image 87 KB) |
| Film served by the site | `sha256sum` of `/evidence/demo.mp4` | `0bb346b11c8f…`, the same as `video/JANA.json` |
| Worker smoke, WebKit iPhone 13 | `node scripts/asap-hidup.mjs --browser webkit`, Playwright 1.65.2 | exit 0: channel ready at 112.3 s, seed and funding transactions committed on chain; one task paid at 135.4 s (release 1,042 ms, `0xb370bc9a0f8b8aec3c90a3a6857436fb4bf2fb0ead3071db60dfc42d65255d49`); one failed check, lock returned |
| Worker smoke, Chromium | `node scripts/asap-hidup.mjs --browser chromium` | exit 0: channel ready at 142.8 s; one task paid at 162.9 s (release 534 ms, `0x8b162365957083350e312edb0be10f34821f7bc4ee311b332f63f1866ac58677`); one failed check, lock returned |
| Requester smoke, Chromium | `node scripts/asap-peminta.mjs --browser chromium` | exit 0: form opened on «English words»; batch 19 launched; 2 tasks paid (release 515 ms and 539 ms, `0xc219a47376c95dc02604085920fd8f4aefdab495fa3e16d95e4723a4c7a95334`, `0x6b2992f52be45c4fbafcbc7d54d309c04bcdbad6989de4ddb933b0afd1b4f332`); «8 of 8 items answered», 8 rows marked scripted, the download holds 8 lines and 0 scripted votes |
| Requester smoke, WebKit iPhone 13 | `node scripts/asap-peminta.mjs --browser webkit` | exit 0: form opened on «English words»; batch 20 launched; 2 tasks paid (release 802 ms and 660 ms, `0x789cc902ce6e590454db5626fe3d631231f85060f6b10384c680a60de87646cf`, `0xb4a1c6e1e1ed7f0b9cd29ce60b11e1d8dd1f3943a80cf01346b2807e475638c6`); «8 of 8 items answered», 8 rows marked scripted, 0 scripted votes in the download |

The four runs shared the host's browser queue and the platform node at the same time, so the channel step took
longer than a single run (418.5 s and 712.3 s in the two requester runs); these times are not compared with the medians above.

The same two smoke scripts again, this time from outside the host, against the live deploy `0338ea88b3ac`: a Depot
sandbox virtual machine (Ubuntu 24.04, Node 22.23.5, Playwright 1.65.2 browsers installed in the machine, public address
outside the host's network) ran a `git archive` of commit `e96cfc0` with two new smoke invite codes made for this run and
no secrets or site settings in the copy. All four started at 19:53:24 UTC, n = 1 each, exit 0. Not part of the test gate.

| Check | How | Result |
|---|---|---|
| Worker smoke, WebKit iPhone 13 | `node scripts/asap-hidup.mjs --browser webkit` | exit 0: page cross-origin isolated; channel ready at 377.1 s, seed and funding transactions committed on chain; one task paid at 402.2 s (release 1,103 ms, `0x9b15070cf11641deb75cde723daed1465107e7908b24358958b1d61fb1ef1e33`); one failed check, lock returned |
| Worker smoke, Chromium | `node scripts/asap-hidup.mjs --browser chromium` | exit 0: channel ready at 78.4 s; one task paid at 101.4 s (release 645 ms, `0xe964d7c1d260aa57b3267e4ce6747a7572f362868453150de9e4855a0db02ea1`); one failed check, lock returned |
| Requester smoke, WebKit iPhone 13 | `node scripts/asap-peminta.mjs --browser webkit` | exit 0: batch 22 launched; 2 tasks paid (release 1,091 ms and 1,079 ms, `0x09815b3309616d61c37e7647d0993dc8e3547cc23d5ab6dca530f586f7a8fbee`, `0x52c8f69beadf6ba589aeec99025f8db8166273ccf635fe0a50ba627a82edb8f7`); «8 of 8 items answered», 8 rows marked scripted, the download holds 8 lines and 0 scripted votes |
| Requester smoke, Chromium | `node scripts/asap-peminta.mjs --browser chromium` | exit 0: batch 21 launched; 2 tasks paid (release 644 ms and 646 ms, `0x9ddad5e8e78ec0c54e01d56e86698b1f07fb5dc06902933ff5344b58b34261dd`, `0x6a00177399aae30c60a65460a80452036bae52b4f197dd17e1c7c69cb6c389d4`); «8 of 8 items answered», 8 rows marked scripted, the download holds 8 lines and 0 scripted votes |

The four runs again shared the platform node at the same time, so the channel step times are not compared with the
medians above.

Link check on the live site after the deploy of `45a9953` (the commit that added the table above):
`node scripts/check-links.mjs --current` from the host, 2026-12-18 18:52 UTC — 121 links, 116 ok, 4 that refuse
scripts, 1 failed. The failed one is the code link in the submission text: the GitHub repository answers 404 to a
visitor without access while the repository is still private.

## 2026-12-18: release 0.3.0 live, search indexing allowed, smoke from outside the host

Commit `2488cb6` (release 0.3.0: `pelancaran_awam` set to `true`) was deployed as `2488cb675452` at about 20:50 UTC.
After the deploy, `curl -I https://sesen.sasateguh.com/` returned 200 with the cross-origin isolation headers and no
`X-Robots-Tag` header. The page metadata check passed (og:image 87 KB). The worker smoke script then ran from a Depot
sandbox virtual machine (Ubuntu 24.04, Node 22.23.5, public address outside the host's network) on a `git archive` of
`2488cb6` with one new smoke invite code and no secrets or site settings in the copy. Both runs started at 21:06 UTC,
n = 1 each, exit 0. Not part of the test gate.

| Check | How | Result |
|---|---|---|
| Worker smoke, WebKit iPhone 13 | `node scripts/asap-hidup.mjs --browser webkit` | exit 0: page cross-origin isolated; ready at 77.0 s, seed transaction committed on chain; one task paid at 102.3 s (release 1,105 ms, `0x366d923dab6586bbe37cadc417f0cd8440324532b5c84208b902308e6bedd76b`); one failed check, lock returned (`0x287a02ec55d2321c8cfa9f4c530778320fe26a2e20c1acb3b6dbdab92eacc647`) |
| Worker smoke, Chromium | `node scripts/asap-hidup.mjs --browser chromium` | exit 0: page cross-origin isolated; ready at 429.2 s, seed and funding transactions committed on chain; one task paid at 451.6 s (release 645 ms, `0x5cd4bb11e2dddabe0c7c88e4e654f494041bb3173fd58dd2bee3e25f28970938`); one failed check, lock returned (`0x3b08cf3df6ffb7aeb9ec8c071b0ae6b7a86f1abf404b386f068691cb6283b00f`) |

The Chromium run waited 429 s for its channel, longer than the median in «At a glance»; it is reported as measured.
