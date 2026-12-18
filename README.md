<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Sesen"></p>

<h1 align="center">Sesen</h1>

<p align="center"><img src="https://img.shields.io/badge/network-CKB%20testnet-ff2f00" alt="Network: CKB testnet"> <img src="https://img.shields.io/badge/Fiber-fnn%200.10.1%20%2B%20fiber--js%200.10.1-181818" alt="Fiber: fnn 0.10.1 and fiber-js 0.10.1"> <a href="LICENSE"><img src="https://img.shields.io/badge/licence-evaluation%20only-181818" alt="Licence: evaluation only"></a></p>

<p align="center"><b>Get paid for every task, the second it’s accepted.</b> · <i>Dibayar setiap tugasan, sebaik ia diterima.</i><br>
<a href="https://sesen.sasateguh.com"><b>live demo on CKB testnet</b></a> · <a href="video/demo.mp4">▶︎ video, 161 s</a> · <a href="docs/deck.pdf">judge deck (PDF)</a> · <a href="#bahasa-melayu">Bahasa Melayu</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> and Nur Arifah Hana (pilot) · <a href="https://sasateguh.com">Sasa Teguh</a></p>

116 of 116 passed tasks paid on CKB testnet, median 1003 ms from «pass» to «Paid» (scripted runs, 11–14 December 2026; [test results](docs/TEST-RESULTS.md#at-a-glance)).

<p align="center"><img src="docs/images/hero.gif" width="840" alt="Landing page: one task locked at 2 CKB, five judgments, then Paid"></p>

Students in Malaysia can earn from small online data work, but platforms hold earnings until a minimum payout,
because each PayPal or bank payout has a fixed cost. Prolific needs £6 before a cash-out and does not accept Malaysian
participants ([market, with sources](docs/MARKET.md)). A one-minute task worth a few sen cannot be paid on its own.

Sesen pays each task on its own over [Fiber Network](https://www.fiber.world/). Each worker runs a Fiber node in the
browser with its own channel to the Sesen node. A hold invoice locks the pay before the task starts; a passed check
releases the preimage and the worker’s node settles, a failed one cancels and nothing moves. Teams building Malay
language models fund batches and export the labelled results.

Built for **Show Me the Use Case: Fiber Network Product Hackathon** during the event (first commit `7911ac1`,
2026-12-07). Testnet CKB has no value.

## Judging quick start

No wallet, no sign-up, about eight minutes. Judge code `D3AEWM` goes under «Invite code» on the first screen.

1. **Start as a worker.** Open <https://sesen.sasateguh.com>, choose «Try as a worker» and answer four questions while
   your browser starts its own Fiber node and Sesen funds its channel; each step links its testnet transaction.
2. **Do one paid task, then a failed one.** The card reads «Locked for you» before you begin and «Paid», in
   milliseconds, after five judgments. «Show me a failed check» cancels the lock: nothing moves.
3. **Find your payment** on <https://sesen.sasateguh.com/live>, which lists the latest payments with their hashes.
   «Check» hashes a paid row’s preimage in your browser and compares it with the payment hash.

Requester side: «I need data» opens a workspace with demo credit, batches and export.

![The proof wall at 1440 pixels in the light theme with the totals and a square for each of the latest task locks](docs/images/screenshot-desktop.png)

## Judging criteria: where to look

Every document is also a web page that needs no repository access: <https://sesen.sasateguh.com/evidence/>.

| Criterion | Where to look |
| --- | --- |
| Functional completeness | [Proof wall](https://sesen.sasateguh.com/live) · [real/simulated](docs/REAL-VS-SIMULATED.md) |
| User flow and experience | [Demo film](video/demo.mp4) |
| Relevance to Fiber Network and CKB | [Hold invoice per task](docs/ARCHITECTURE.md#one-task-hold-invoice) · [proofs](https://sesen.sasateguh.com/evidence/proofs.html) |
| Technical soundness | [Trust model](docs/ARCHITECTURE.md#trust-model) · [tests](docs/TEST-RESULTS.md) |
| User friendliness | [The app](https://sesen.sasateguh.com/) |
| Market viability | [Market](docs/MARKET.md) · [unit economics](docs/GTM-ROADMAP.md#unit-economics-today-testnet-from-config) |
| Documentation quality | [Deck](docs/deck.pdf) · [architecture](docs/ARCHITECTURE.md) |
| Practical usefulness | [Pilot](docs/research/PILOT.md) |
| Potential for further development | [Roadmap](docs/GTM-ROADMAP.md#roadmap) |

## Where we use Fiber

Each row links the line that makes the call; `tests/readme-code-links.test.ts` fails when a link drifts.

| Step | Code |
| --- | --- |
| Start a Fiber node in the browser; keys stay on the device | [`createWorkerNode`](apps/web/src/node/fiber-node.ts#L49) |
| Dial the Sesen node over WebSocket | [`fiber.connectPeer`](apps/web/src/node/fiber-node.ts#L89) |
| Open the worker’s channel, funded by Sesen | [`fiber.openChannelWithExternalFunding`](apps/web/src/node/fiber-node.ts#L106) |
| Fresh 32-byte preimage per task, kept on the server | [`this.random32`](apps/api/src/tasks.ts#L135) |
| Hold invoice for the preimage’s hash | [`holdInvoice`](apps/web/src/node/fiber-node.ts#L123) |
| Pay it from the Sesen node: the pay is locked | [`fiber.sendPayment`](apps/api/src/tasks.ts#L174) |
| Check answers; preimage only on a pass | [`submit`](apps/api/src/tasks.ts#L206) |
| Settle with the preimage («Paid») | [`settle_invoice`](apps/web/src/node/fiber-node.ts#L145) |
| Cancel on a failed check («Nothing moved») | [`fiber.cancelInvoice`](apps/web/src/node/fiber-node.ts#L148) |
| Match each decided task to the node’s payment record | [`reconcile`](apps/api/src/tasks.ts#L263) |
| Withdraw by closing the channel | [`fiber.shutdownChannel`](apps/web/src/node/fiber-node.ts#L163) |
| Fund a requester workspace by Fiber invoice | [`issueInvoice`](apps/api/src/fnn.ts#L116) |
| Official `fnn` 0.10.1 binary, pinned by sha256 | [`FNN_SHA256`](infra/Dockerfile.fnn#L7) |

Architecture, trust model and ledger: [architecture](docs/ARCHITECTURE.md); why a node in each browser:
[ADR 0002](docs/decisions/0002-fiber-level.md).

## Real and simulated

| Real on testnet | Simulated or not built |
|---|---|
| The platform Fiber node, a Fiber node in each worker’s browser, channels, hold invoices locked, settled and cancelled, payment hashes | Requester demo credit: a testnet grant, not a payment |
| Starting balance sent on chain; withdrawal by closing the channel | No conversion to ringgit or rupiah; no on-ramp or off-ramp |
| Automatic checks, batches, export | Requester money is held by the platform, and the platform is the only judge |
| Pilot with outside testers: started 15 Dec 2026, counts on the pilot page | Testnet coins have no value; testers are not paid real money |

The same table, with the state of each part, is on the site at [/real](https://sesen.sasateguh.com/real).

## Run it

Requires Node 22 (`.nvmrc`).

```bash
npm ci && npm run build && npm start      # http://localhost:8787
```

Runs without payments (Fiber endpoints answer `503`); full stack in the [runbook](docs/RUNBOOK.md).
Checked from a fresh clone on 2026-12-16 (commit 3f01cd2), as written ([record](docs/TEST-RESULTS.md#fresh-clone-check-2026-12-16)).

## Tests

```bash
bash scripts/gerbang-ujian.sh
```

Lint, type checks, Vitest and Playwright (Chromium 1440 px, WebKit iPhone 13, stand-in Fiber node); it fails on zero
or skipped tests. It runs on a clean remote machine, started by hand ([`.depot/workflows/gerbang.yml`](.depot/workflows/gerbang.yml)).

Live, scripted: first tap to «Paid» median 115.0 s (n = 10); 22 of 22 failed checks returned the lock. Eight
numbers with their runs: [at a glance](docs/TEST-RESULTS.md#at-a-glance).

## Limits

- **Testnet only**; no conversion to ringgit or rupiah.
- **Few outside users**: the pilot opened on 2026-12-15 ([pilot notes](docs/research/PILOT.md)).
- **The platform is the judge** and holds requester money; rules are automatic and failures show their reason, but
  this is not trustless escrow.
- **One Sesen node**, which also funds each worker’s channel.
- **Payments in CKB**, not a stable asset ([ADR 0015](docs/decisions/0015-direct-channel-funding.md)).

All documents, decisions and the repository layout: [evidence index](https://sesen.sasateguh.com/evidence/) ·
[architecture](docs/ARCHITECTURE.md#repository-layout) · [decisions](docs/decisions/) · [changelog](CHANGELOG.md).

## Licence

All rights reserved, with permission for the event’s judges to review and run it ([LICENSE](LICENSE)). Open-source
dependencies are listed in [third-party notices](THIRD_PARTY.md); no code was copied from other projects.
[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

---

## Bahasa Melayu

Platform kerja data menahan pendapatan pelajar sehingga had minimum pengeluaran, kerana setiap bayaran PayPal atau bank ada kos tetap. Sesen membayar setiap tugasan secara berasingan melalui Fiber Network di CKB testnet: bayaran dikunci
dengan hold invoice sebelum tugasan bermula, dilepaskan bila semakan lulus, dibatalkan bila gagal.

**Panduan juri** (kod `D3AEWM` di bawah «Kod jemputan»): pilih «Cuba sebagai pekerja», buat satu tugasan berbayar
dan satu yang gagal, kemudian tekan «Semak» di <https://sesen.sasateguh.com/live> untuk memadan preimej dengan hash.

**Had:** testnet sahaja; platform ialah penilai tunggal dan memegang wang peminta; satu nod Sesen; bayaran dalam CKB.
