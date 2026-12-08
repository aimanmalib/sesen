# Test results

Every number in the README, the deck and the video comes from this file. Each entry gives the date, the versions,
the sample size and how it was measured. A target that was missed is written down as missed.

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

Breakdown of the 163 / 101 run: seed committed 43 s after sending; peer connected 3 s later; channel ready 83 s
after the open request; worker change after funding 61.99999536 CKB; lock times 1.0 s (pass) and 19.8 s (fail).
Opener reserve: funding 110 left 10 CKB spendable, 101 left 1 CKB, 100 left 0 (refused).

Level used: **L1**, in Chromium. WebKit: not working yet (n = 2), cause unknown.
