# 0004. Channel funding in WebKit: faster CKB RPC, no network graph in the worker's node

Date: 2026-12-08 · Status: accepted

## Context

[0002](0002-fiber-level.md) chose L1 from Chromium runs and left WebKit (iPhone 13 profile) open: two attempts
stopped at funding negotiation. Three more attempts found two separate causes. The runs and their hashes are in
`docs/TEST-RESULTS.md` (section "Fiber level, P0").

1. **The platform node's CKB RPC was too slow.** When it adds its side of a channel's funding, `fnn` 0.10.1 reads the
   genesis block (`get_block_by_number 0x0`, 2,327,196 bytes) and gives up after about 10 seconds, five times, then
   aborts the channel (`error decoding response body`). From this host `https://testnet.ckb.dev/` served that block
   in 7 s to more than 60 s; `https://testnet.ckbapp.dev/` (the default in `fnn`'s own testnet config) served it in
   0.8–3.6 s. The two Chromium runs that passed earlier got a fast download; it was never a browser difference.
2. **The worker's node stalled while syncing the network graph.** With the faster RPC, both sides reached the
   funding-transaction exchange; the platform node sent its last message and the page's node logged nothing more
   after a 15-second gossip-store warning. The worker's node never routes: it has one private channel to the platform
   node and only receives. It does not need the testnet graph.

## Decision

- `config/sesen.json` `ckb_rpc_url` = `https://testnet.ckbapp.dev/`. One value feeds the platform node
  (`deploy/deploy.sh` → `CKB_NODE_RPC_URL`), the worker's node in the browser and the seed transactions. It has the
  indexer methods and answers browser requests with `access-control-allow-origin: *`.
- The worker's node starts with `fiber.sync_network_graph: false`.

With both, WebKit passed twice and Chromium once more (seed, channel, one hold invoice settled, one cancelled).
The level stays **L1** for both engines, so iPhone browsers do not need a watch-only mode.

## Known limit

The platform node still depends on one public RPC operator. If `testnet.ckbapp.dev` slows down the same way, channel
funding fails again with `error decoding response body` in the `sesen-fnn` log. The next step then is a small
read-through proxy in the compose project that keeps the genesis block (it never changes) and forwards every other
call.

## Undo

Set `ckb_rpc_url` back to `https://testnet.ckb.dev/` and redeploy; remove the `sync_network_graph` line in the
worker's node start-up.
