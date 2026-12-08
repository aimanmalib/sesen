# 0003. Hosting, the platform Fiber node and the treasury

Date: 2026-12-08 · Status: accepted

(0002 is kept for the Fiber level decision, made after the first testnet measurement.)

## Decision

- Two containers from one compose file (`infra/compose.yml`), started only by `deploy/deploy.sh`:
  `sesen-app` (Fastify API + built PWA) and `sesen-fnn` (the official `fnn` v0.10.1 release binary, x86_64 portable
  build, pinned by sha256 in `infra/Dockerfile.fnn`). Each is capped at 0.75 CPU; memory 384 MB and 1 GB.
- Two DNS names, both DNS-only (not proxied), one Traefik router each (`deploy/sesen.traefik.yaml`):
  `sesen.sasateguh.com` → app, `sesen-node.sasateguh.com` → the fnn P2P port, where fnn also accepts WebSocket
  (`reuse_port_for_websocket`). Browser nodes dial `/dns4/sesen-node.sasateguh.com/tcp/443/wss/p2p/<node id>`,
  which fnn announces itself.
- The fnn JSON-RPC listens only on the container's address in `sesen_int`, a Docker network marked `internal`
  (no outside route). The app reaches it as `sesen-fnn-rpc:8227`; containers on the shared proxy network cannot.
  fnn refuses to listen on a public address without RPC auth, so a private bind is also what fnn requires.
- One treasury key on CKB testnet: `state/treasury.key` (0600, git-ignored), created by `scripts/treasury.mjs init`.
  fnn copies it once into its volume, where fnn encrypts it with `FIBER_SECRET_KEY_PASSWORD` from `.env`
  (0600, git-ignored, random). The node's funding lock is therefore the treasury address: one balance to watch.
  Scripts print the address, balance and transaction hashes only.
- Channel auto-accept amounts and the CKB RPC URL come from `config/sesen.json`; `deploy.sh` converts CKB to shannons.
- Host-specific names (the Docker network shared with Traefik, the Traefik container, the image build command and
  an optional pre-start check) live in a git-ignored `dalaman/hos.env`, so the same script runs on another host.
- Every image is built from `git archive HEAD`. The new app image must turn healthy with no network before it
  replaces the live one; after the swap the public page must return 200 and the node name must answer a WebSocket
  upgrade with 101 (six tries, 10 s apart), otherwise the previous image is started again. A stopped holder
  container keeps the previous image on disk.
- Treasury funds come from the official testnet faucet API (no captcha or sign-in at the time of writing).

## Known issue

`@ckb-ccc/core` 1.24.0 pulls in wallet connector packages (`@joyid/ckb`, `ethers`) that `npm audit` reports with high
severity advisories (`ws` pong flood, `zod` large collections). Sesen uses only the private key signer and the JSON-RPC
client, on the server and in scripts; none of the flagged code paths open a socket or parse untrusted input there.
Revisit when a CCC release drops or updates those dependencies.

## Rollback

- App: `bash deploy/deploy.sh --rollback` (runs the image in `deploy/PREVIOUS_TAG`).
- Product off: `docker compose -f infra/compose.yml down` (volumes stay), remove `/traefik/dynamic/sesen.yaml`
  from the proxy, then delete the two DNS records.
- Node data is in the `sesen_fnn` volume; deleting it loses open channels, so close channels first.
