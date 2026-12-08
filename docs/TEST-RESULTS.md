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
