<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Sesen"></p>

<h1 align="center">Sesen</h1>

<p align="center"><img src="https://img.shields.io/badge/network-CKB%20testnet-ff2f00" alt="Network: CKB testnet"> <img src="https://img.shields.io/badge/Fiber-fnn%200.10.1%20%2B%20fiber--js%200.10.1-181818" alt="Fiber: fnn 0.10.1 and fiber-js 0.10.1"> <img src="https://img.shields.io/badge/languages-Malay%20%7C%20English-181818" alt="Languages: Malay and English"> <a href="LICENSE"><img src="https://img.shields.io/badge/licence-evaluation%20only-181818" alt="Licence: evaluation only"></a></p>

<p align="center"><b>Get paid for every task, the second it’s accepted.</b> · <i>Dibayar setiap tugasan, sebaik ia diterima.</i><br>
<a href="https://sesen.sasateguh.com"><b>live demo on CKB testnet</b></a> · <a href="video/demo.mp4">▶︎ video, 158 s</a> · <a href="docs/deck.pdf">judge deck (PDF)</a> · <a href="#judging-quick-start">judging quick start</a> · <a href="https://sesen.sasateguh.com/live">proof wall</a> · <a href="#run-it">Run it</a> · <a href="#limits">Limits</a> · <a href="#documentation">documentation</a> · <a href="CHANGELOG.md">changelog</a> · <a href="#bahasa-melayu">Bahasa Melayu</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

In scripted runs on CKB testnet on 11, 12 and 14 December 2026, 116 of 116 passed tasks were paid; the median time from «pass» to the worker’s invoice «Paid» was 1003 ms ([test results](docs/TEST-RESULTS.md#live-measurements-h1h3-2026-12-11)).

<p align="center"><img src="docs/images/hero.gif" width="840" alt="The live landing page: the headline appears, and the phone beside it shows one task locked for the worker at 2 CKB, five judgments, then the Paid stamp"></p>

Students in Malaysia can earn from small online data work, but the platforms that pay for it hold earnings until a
minimum payout, because each PayPal or bank payout has a fixed cost. Prolific needs £6 or $6 before a cash-out;
Clickworker needs €10 for PayPal. Prolific does not accept participants from Malaysia or Indonesia at all
([market notes, with sources](docs/MARKET.md)). A one-minute task worth a few sen cannot be paid on its own.

Sesen pays each task on its own, over [Fiber Network](https://www.fiber.world/). Every worker runs a small Fiber node
in the browser, with its own channel to the Sesen node. Before a task starts, its pay is locked to the worker with a
hold invoice. When the automatic check passes, Sesen releases the preimage and the worker’s node settles the invoice.
When the check fails, the invoice is cancelled and nothing moves. Teams that build Malay language models fund batches
and export the labelled results.

Built for **Show Me the Use Case: Fiber Network Product Hackathon** (Nervos Network, December 2026), during the event:
the first commit is `7911ac1` (2026-12-07, an empty repository). Everything runs on CKB testnet; testnet CKB has no value.

<p align="center"><img src="docs/images/task-states.png" width="840" alt="Three states of one task card from a live run in WebKit on an iPhone 13 profile: locked for you at 2 CKB with a payment hash, settled on your node with the Paid stamp after 1750 ms, and lock cancelled with Nothing moved and the reason"></p>

<p align="center"><sub>One task card on the live site, captured by the scripted check in WebKit (iPhone 13 profile) on 2026-12-09: locked, paid in 1750 ms, and a failed check with the lock cancelled. Hashes are in <a href="docs/TEST-RESULTS.md#first-paid-task-level-l1-2026-12-08">test results</a>.</sub></p>

## Judging quick start

No wallet and no sign-up. About five minutes; the site opens the same guide on your first visit.

1. **Start as a worker.** Open <https://sesen.sasateguh.com>, choose «Try as a worker», pick a short name and answer
   four quick questions. Beside them, your browser starts its own Fiber node and Sesen funds a channel to it on chain.
   Each step links its testnet transaction.
2. **Do one paid task, then a failed one.** The card says «Locked for you» before you begin: the pay is already held
   for you. Send five judgments and it turns «Paid», with the time in milliseconds. Then choose «Show me a failed
   check»: the lock is cancelled and nothing moves.
3. **Find your payment on the proof wall.** <https://sesen.sasateguh.com/live> lists the latest payments with their
   hashes and lock and settle times, totals for all of them, and the transactions that funded the latest channels.
   A paid row also shows its preimage: «Check» hashes it in your browser and compares it with the payment hash. Under the task, your wallet shows the channel
   balance, the history, «Withdraw» to a testnet address and a recovery file.

Judge code: `D3AEWM`. Type it under «Invite code» on the first screen. The code keeps public traffic from using up
the daily testnet funding before you arrive: the server limits how many new channels it funds each day
(`config/sesen.json`). Requester side: «I need data» on the landing page opens a workspace
with demo credit, batches, a board and export.

| Phone, dark | Phone, light | Requester workspace |
| --- | --- | --- |
| <img src="docs/images/screenshot-mobile.png" width="260" alt="Landing page on an iPhone 13 profile in the dark theme"> | <img src="docs/images/phone-light-live.png" width="260" alt="Proof wall on an iPhone 13 profile in the light theme with the number of paid tasks"> | <img src="docs/images/desktop-dark-request.png" width="400" alt="Requester workspace at 1440 pixels in the dark theme"> |

![The proof wall at 1440 pixels in the light theme: 116 tasks paid, 232 CKB paid to workers, 21 locks cancelled, 11 channels funded on chain, and a square for each of the latest task locks](docs/images/screenshot-desktop.png)

## Judging criteria: where to look

The same table, with every document as a web page that needs no repository access, is at
<https://sesen.sasateguh.com/evidence/>. The pages are generated from the documents here (`node scripts/build-evidence.mjs`).

| Criterion | In this repository | Web page |
| --- | --- | --- |
| Functional completeness | [Proof wall: paid tasks with payment hashes](https://sesen.sasateguh.com/live) · [What is real and what is simulated](docs/REAL-VS-SIMULATED.md) | [/live](https://sesen.sasateguh.com/live) · [real-vs-simulated.html](https://sesen.sasateguh.com/evidence/real-vs-simulated.html) |
| User flow and experience | [Demo film](video/demo.mp4) · [Time from first tap to first payment (H1)](docs/TEST-RESULTS.md#live-measurements-h1h3-2026-12-11) | [demo.mp4](https://sesen.sasateguh.com/evidence/demo.mp4) · [test-results.html](https://sesen.sasateguh.com/evidence/test-results.html#live-measurements-h1h3-2026-12-11) |
| Relevance to Fiber Network and CKB | [One task, one hold invoice](docs/ARCHITECTURE.md#one-task-hold-invoice) · [A Fiber node in the worker's browser](docs/ARCHITECTURE.md#onboarding-a-worker-level-l1) · [Payment proofs: preimage checks in your browser](apps/web/public/evidence/proofs.html) | [architecture.html](https://sesen.sasateguh.com/evidence/architecture.html#one-task-hold-invoice) · [architecture.html](https://sesen.sasateguh.com/evidence/architecture.html#onboarding-a-worker-level-l1) · [proofs.html](https://sesen.sasateguh.com/evidence/proofs.html) |
| Technical soundness | [Trust model](docs/ARCHITECTURE.md#trust-model) · [Measurements with method and sample size](docs/TEST-RESULTS.md) · [Code map: modules, tests and decisions](apps/web/public/evidence/code.html) | [architecture.html](https://sesen.sasateguh.com/evidence/architecture.html#trust-model) · [test-results.html](https://sesen.sasateguh.com/evidence/test-results.html) · [code.html](https://sesen.sasateguh.com/evidence/code.html) |
| User friendliness | [Judge guide on phones](docs/TEST-RESULTS.md#judge-guide-on-phones-2026-12-09) · [Open the app](https://sesen.sasateguh.com/) | [test-results.html](https://sesen.sasateguh.com/evidence/test-results.html#judge-guide-on-phones-2026-12-09) · [/](https://sesen.sasateguh.com/) |
| Market viability | [Market, with sources](docs/MARKET.md) · [Unit economics](docs/GTM-ROADMAP.md#unit-economics-today-testnet-from-config) | [market.html](https://sesen.sasateguh.com/evidence/market.html) · [gtm-roadmap.html](https://sesen.sasateguh.com/evidence/gtm-roadmap.html#unit-economics-today-testnet-from-config) |
| Documentation quality | [Judge deck](docs/deck.pdf) · [Architecture](docs/ARCHITECTURE.md) | [deck.pdf](https://sesen.sasateguh.com/evidence/deck.pdf) · [architecture.html](https://sesen.sasateguh.com/evidence/architecture.html) |
| Practical usefulness | [Pilot with outside users](docs/research/PILOT.md) · [What a small payout costs today](docs/MARKET.md#what-a-small-payout-costs-today) | [pilot.html](https://sesen.sasateguh.com/evidence/pilot.html) · [market.html](https://sesen.sasateguh.com/evidence/market.html#what-a-small-payout-costs-today) |
| Potential for further development | [Roadmap](docs/GTM-ROADMAP.md#roadmap) · [Regulation and the roadmap](docs/REGULATION.md#what-this-means-for-the-roadmap) | [gtm-roadmap.html](https://sesen.sasateguh.com/evidence/gtm-roadmap.html#roadmap) · [regulation.html](https://sesen.sasateguh.com/evidence/regulation.html#what-this-means-for-the-roadmap) |

## Where we use Fiber

Each row links the line that makes the call. A test (`tests/readme-code-links.test.ts`) fails when a link stops
pointing at the named code.

| Step | Who | Code |
| --- | --- | --- |
| Start a Fiber node in the browser (fiber-js WASM, keys made and kept on the device) | worker | [`createWorkerNode`](apps/web/src/node/fiber-node.ts#L49) |
| Dial the Sesen node over WebSocket (`wss://sesen-node.sasateguh.com`) | worker | [`fiber.connectPeer`](apps/web/src/node/fiber-node.ts#L89) |
| Open the worker’s channel, funded by the Sesen wallet in one transaction | worker | [`fiber.openChannelWithExternalFunding`](apps/web/src/node/fiber-node.ts#L106) |
| Make a fresh 32-byte preimage per task and keep it on the server | Sesen | [`const preimage = this.random32()`](apps/api/src/tasks.ts#L135) |
| Issue a hold invoice for the preimage’s hash | worker | [`async holdInvoice`](apps/web/src/node/fiber-node.ts#L123) |
| Pay the hold invoice from the Sesen node, so the pay is locked to the worker | Sesen | [`this.fiber.sendPayment(invoice)`](apps/api/src/tasks.ts#L174) |
| Check the answers; hand out the preimage only on a pass | Sesen | [`submit(workerId: number, taskId: number`](apps/api/src/tasks.ts#L206) |
| Settle with the preimage («Paid») | worker | [`settle_invoice`](apps/web/src/node/fiber-node.ts#L145) |
| Cancel on a failed check («Nothing moved») | worker | [`fiber.cancelInvoice`](apps/web/src/node/fiber-node.ts#L148) |
| Match every decided task against the node’s own payment record | Sesen | [`async reconcile`](apps/api/src/tasks.ts#L263) |
| Withdraw: close the channel to a testnet address | worker | [`fiber.shutdownChannel`](apps/web/src/node/fiber-node.ts#L163) |
| Fund a requester workspace with a Fiber invoice | requester | [`async issueInvoice`](apps/api/src/fnn.ts#L116) |
| Give unspent requester money back by paying the requester’s invoice | Sesen | [`fiber.sendPayment(text)`](apps/api/src/withdrawals.ts#L99) |
| Run the Sesen node: the official `fnn` 0.10.1 release binary, pinned by sha256 | Sesen | [`FNN_SHA256`](infra/Dockerfile.fnn#L7) |

How the parts fit, the trust model and the ledger: [architecture](docs/ARCHITECTURE.md). Why level L1 (a
node in each browser) and what was measured to choose it: [ADR 0002](docs/decisions/0002-fiber-level.md).

## Real and simulated

| Real on testnet | Simulated or not built |
|---|---|
| The platform Fiber node, a Fiber node in each worker’s browser, channels, hold invoices locked, settled and cancelled, payment hashes | Requester demo credit: a testnet grant, not a payment |
| Starting balance sent on chain; withdrawal by closing the channel | No conversion to ringgit or rupiah; no on-ramp or off-ramp |
| Automatic checks, batches, export | Requester money is held by the platform, and the platform is the only judge |
| Pilot with outside testers: started 15 Dec 2026, counts on the pilot page | Testnet coins have no value; testers are not paid real money |

The same table is on the site at [/real](https://sesen.sasateguh.com/real), with the state of each part in the
deployed build. A test keeps the three copies word for word ([real and simulated](docs/REAL-VS-SIMULATED.md)).

## Run it

Requires Node 22 (`.nvmrc`).

```bash
npm ci && npm run build && npm start      # http://localhost:8787
```

This runs the app without payments: the pages, both languages, the quiz and the requester screens work, and the
endpoints that need a Fiber node answer `503`. The full stack (Sesen node, seed wallet, Traefik, deploy and rollback)
is in [runbook](docs/RUNBOOK.md). Development: `npm run dev -w apps/web` (port 5173, proxies `/api` to a
server started with `npm start`).

Checked from a fresh clone on 2026-12-16 (commit 3f01cd2): the command above, exactly as written, on a clean Linux
machine with Node 22, then the pages and a payment endpoint probed ([test results](docs/TEST-RESULTS.md#fresh-clone-check-2026-12-16)).

## Tests

```bash
bash scripts/gerbang-ujian.sh
```

Runs lint, type checks, unit tests (Vitest) and browser tests (Playwright: Chromium at 1440 px and WebKit on an
iPhone 13 profile, with Fiber replaced by a stand-in node). The gate fails when a runner reports zero tests or skips
any. On 2026-12-16 the suite had 333 Vitest tests in 36 files and 126 Playwright tests (63 per browser). The same
gate runs on a clean remote machine, started by hand for each finished piece of work, not by a push
([`.depot/workflows/gerbang.yml`](.depot/workflows/gerbang.yml)); last passing run noted here: 2026-12-16, commit
`73a91ec`. The GitHub Actions copy ([`ci.yml`](.github/workflows/ci.yml)) has been switched off since 2026-12-14.

`node scripts/check-links.mjs` opens every link in this README, the submission texts, the deck and the evidence pages
and checks that the expected document comes back, not only a 200.

Measured on the live site, CKB testnet, in scripted runs on 11, 12 and 14 December 2026 (the live proof wall has grown since; [test results](docs/TEST-RESULTS.md)):

| What | Target | Result |
| --- | --- | --- |
| Start click to first «Paid», fresh browser, no wallet | median ≤ 150 s | median 115.0 s, max 162.4 s, n = 10 (Chromium and WebKit) |
| «Pass» to the worker’s invoice «Paid» | median ≤ 2 s, p95 ≤ 5 s | median 1003 ms, p95 2719 ms, max 3898 ms, n = 116 |
| Passed tasks paid on the first attempt | ≥ 95 % | 116 of 116, each matched to the node’s `get_payment` «Success» |
| Failed checks with the lock returned | 100 % | 22 of 22, node «Failed» or never sent |

All of these runs are scripted and labelled «automated»; none is a person.

## Limits

- **Testnet only.** Testnet CKB has no value, and there is no conversion to ringgit or rupiah.
- **Few outside users so far.** Every measured task above came from scripted runs. The pilot opened to outside
  testers on 2026-12-15; the count is in the [pilot notes](docs/research/PILOT.md).
- **The platform is the judge.** Sesen holds the preimage, so Sesen decides pass or fail. The rules are automatic and
  published and every failure shows its reason, but this is not trustless escrow. Requester money is held by the platform.
- **The platform pays to start each worker.** The Sesen wallet funds each worker’s channel and locks capacity on its
  side; at scale that is a capital cost ([go to market and roadmap](docs/GTM-ROADMAP.md)).
- **One Sesen node.** It is a single point of failure for payments; task endpoints answer `503` while it is down.
- **Browser support.** The browser node needs WASM and cross-origin isolation; it was measured in Chromium and
  WebKit (iPhone 13 profile), not on every phone.
- **Payments are in CKB.** Paying in a stable asset over a UDT channel (RUSD) is not built
  ([ADR 0015](docs/decisions/0015-direct-channel-funding.md)).

## Documentation

| Document | What it covers |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | Parts, onboarding, one task, trust model, ledger, limits |
| [Runbook](docs/RUNBOOK.md) | From a clean clone to the full testnet stack; operate, back up, restore |
| [Demo video](video/demo.mp4) | 158 s, 1080p: the payout problem, then one recorded run on the live site with the clock on screen, from the first tap in an empty browser to «PAID» (block waits sped up and labelled), the funding transaction, the node’s `get_payment` record, a failed check, a requester’s batch from paste to results file, the proof wall, and what is mocked; narrated, English captions burned in and as a [WebVTT track](video/demo.vtt) |
| [Deck (PDF)](docs/deck.pdf) | Twelve slides: cover, the nine judging criteria, go-to-market and links; every number from the documents below |
| [Test results](docs/TEST-RESULTS.md) | Every measured number, with date, versions, n and method |
| [Real and simulated](docs/REAL-VS-SIMULATED.md) | What is real on testnet and what is not |
| [Market](docs/MARKET.md) | Payout minimums and fees today, market size, demand for Malay data, all sourced |
| [Regulation](docs/REGULATION.md) | Sourced rules that apply in Malaysia and Indonesia |
| [Go to market and roadmap](docs/GTM-ROADMAP.md) | Who pays, unit economics from config, plan |
| [Data sources](docs/DATA-SOURCES.md) | Where task items come from, with licences |
| [Design](docs/DESIGN.md) | Rules the interface follows |
| [Decisions](docs/decisions/) | One record per decision, each with a way to undo it |
| [Submission texts](docs/hantar/SUBMISSION.md) | The answers in the submission form, one section per official field |
| [Changelog](CHANGELOG.md) | Changes by version |

## Layout

| Path | What it holds |
|---|---|
| `apps/web` | Vite + React + TypeScript installable web app and the browser Fiber node; text in `src/locales/en.json` and `src/locales/ms.json` |
| `apps/api` | Fastify server: tasks, ledger, Sesen node client, static files, cross-origin isolation headers |
| `config/sesen.json` | Every value that may change without a code change (pay, fee, limits, switches); task templates in `config/tugasan/` |
| `infra`, `deploy` | Container images, compose file, deploy with rollback |
| `spike` | The P0 test that chose the Fiber level, kept as evidence |
| `e2e`, `tests` | Playwright tests and repository-level tests |

## Third-party code

Sesen depends on open-source packages, listed with their licences in [third-party notices](THIRD_PARTY.md), including
`@nervosnetwork/fiber-js` 0.10.1 and the `fnn` 0.10.1 release binary from
[nervosnetwork/fiber](https://github.com/nervosnetwork/fiber). No code was copied from other projects.

## Contributing and security

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md)

## Licence

All rights reserved, with permission for the event’s judges to review and run it. See [LICENSE](LICENSE).

---

## Bahasa Melayu

**Dibayar setiap tugasan, sebaik ia diterima.**

Pelajar di Malaysia boleh mendapat wang daripada kerja data dalam talian yang kecil, tetapi platform yang membayarnya
menahan pendapatan sehingga had minimum pengeluaran, kerana setiap bayaran PayPal atau bank ada kos tetap. Tugasan
seminit yang bernilai beberapa sen tidak boleh dibayar seorang diri.

Sesen membayar setiap tugasan secara berasingan melalui Fiber Network di CKB testnet. Setiap pekerja menjalankan nod
Fiber kecil dalam pelayar, dengan salurannya sendiri ke nod Sesen. Sebelum tugasan bermula, bayarannya dikunci untuk
pekerja (hold invoice). Bila semakan automatik lulus, Sesen melepaskan preimage dan nod pekerja menyelesaikan invois
itu. Bila semakan gagal, invois dibatalkan dan tiada apa yang bergerak. Pasukan yang membina model bahasa Melayu
membiayai kelompok tugasan dan mengeksport hasil berlabel.

Dibina untuk Show Me the Use Case: Fiber Network Product Hackathon (Disember 2026), semasa acara.

**Panduan juri, tiga langkah** (tanpa dompet, tanpa daftar, kira-kira lima minit):

1. Buka <https://sesen.sasateguh.com>, pilih «Cuba sebagai pekerja», pilih nama pendek dan jawab empat soalan.
   Pelayar anda memulakan nod Fiber sendiri dan Sesen membiayai saluran kepadanya; setiap langkah memaut transaksinya.
2. Buat satu tugasan berbayar, kemudian satu yang gagal: kad «Dikunci untuk anda» bertukar «Dibayar» dengan masa dalam
   milisaat; «Tunjukkan semakan yang gagal» membatalkan kunci dan tiada apa yang bergerak.
3. Cari bayaran anda di dinding bukti <https://sesen.sasateguh.com/live>. Baris yang dibayar menunjukkan preimejnya;
   «Semak» mencincangnya dalam pelayar anda dan membandingkannya dengan hash bayaran.

Kod juri: `D3AEWM`. Taip kod ini di bawah «Kod jemputan» pada skrin pertama. Kod ini menghalang trafik awam
menghabiskan pembiayaan testnet harian sebelum anda tiba, kerana pelayan mengehadkan bilangan saluran baharu sehari. Ukuran di testnet (larian berskrip 11, 12 dan 14 Disember 2026): 116 daripada 116 tugasan yang lulus dibayar; median dari «lulus» ke «Dibayar» 1003 ms
([keputusan ujian](docs/TEST-RESULTS.md)). Semua larian itu berskrip. Pilot dengan penguji luar bermula
15 Dis 2026 dan masih kecil; kiraannya ada di [halaman pilot](docs/research/PILOT.md).

**Had:** testnet sahaja (CKB testnet tiada nilai); platform ialah penilai tunggal dan memegang wang peminta; satu nod
Sesen; bayaran dalam CKB, bukan aset stabil. Jalankan sendiri: `npm ci && npm run build && npm start`.
