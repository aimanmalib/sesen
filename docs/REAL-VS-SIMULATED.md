# Real and simulated

What runs on CKB testnet, and what is simulated or not built. The same text is on the live site at
[/real](https://sesen.sasateguh.com/real) and in the README; a test (`tests/real-vs-simulated.test.ts`) fails when
this file and the site's text (`apps/web/src/locales/en.json`, `realPage` and `real`) drift apart.

## Declared split

| Real on testnet | Simulated or not built |
|---|---|
| The platform Fiber node, a Fiber node in each worker’s browser, channels, hold invoices locked, settled and cancelled, payment hashes | Requester demo credit: a testnet grant, not a payment |
| Starting balance sent on chain; withdrawal by closing the channel | No conversion to ringgit or rupiah; no on-ramp or off-ramp |
| Automatic checks, batches, export | Requester money is held by the platform, and the platform is the only judge |
| Pilot with outside testers: started 15 Dec 2026, counts on the pilot page | Testnet coins have no value; testers are not paid real money |

The demo film was recorded on 15 December 2026 before the pilot link was shared, so a caption in it says «no outside
users yet». The pilot count since then is in [research/PILOT.md](research/PILOT.md).

## State of the deployed build

This table changes with every release and never claims more than the code does. On the site it is driven by
`apps/web/src/content/real-status.json`.

| Part | State today |
|---|---|
| This page and the bilingual interface | Working |
| Platform Fiber node on CKB testnet | Running; accepts the channel each worker opens |
| Worker onboarding and the in-browser node | Working on testnet: node in the browser, starting balance, channel |
| Hold invoice per task (lock, settle, cancel) | Working on testnet: one task's pay is locked to the worker, then settled on a pass or cancelled on a failure |
| Public proof wall (latest payments + totals) | Working: read from the platform node’s records |
| Wallet: balance, history, withdraw, recovery file | Working on testnet: Withdraw closes the channel and the closing transaction pays the worker’s balance to the typed address |
| Requester batches and export | Working on testnet: a workspace invoice paid from another Fiber node is credited once; demo credit, batches, board, export |

## Evidence

Each «working» row above has a measured run with transaction or payment hashes in [TEST-RESULTS.md](TEST-RESULTS.md):
onboarding and the first paid task (2026-12-08), requester funding and withdrawal (2026-12-09), live H1–H3
(2026-12-11). How the parts fit: [ARCHITECTURE.md](ARCHITECTURE.md).
