# Film assets

| File | What | Source |
| --- | --- | --- |
| `ui/phone-dark-home.png`, `ui/phone-light-home.png`, `ui/phone-light-work.png`, `ui/phone-light-live.png` | Landing page, worker setup page and proof wall, WebKit, iPhone 13 profile (390 x 664 at 3x) | `node scripts/capture-video.mjs --desktop-scale 2` against `https://sesen.sasateguh.com`, 2026-12-12 |
| `ui/desktop-dark-request.png`, `ui/desktop-dark-live.png` | Requester page and proof wall, Chromium 1440 x 900 at 2x | same run |
| `ui/card-locked.png`, `ui/card-paid.png`, `ui/card-not-paid.png` | One task card on the live site: locked, paid, lock cancelled | `node scripts/asap-hidup.mjs --browser webkit --shots <dir>`, 2026-12-09 (hashes in `docs/TEST-RESULTS.md`, «First paid task») |
| `ui/desktop-dark-request-cost.png`, `ui/desktop-dark-request-board.png`, `ui/request-export.jsonl` | Requester flow on the live site: six pasted sentences and the cost, the launched batch, and the JSONL it downloaded. Crops of the 1440 x 900 (2x) frames; the crop leaves out the workspace's secret link | `node scripts/capture-request.mjs` against `https://sesen.sasateguh.com`, 2026-12-14 (the batch was ended after the download) |
| `music/bed.mp3` | «Happy Beats / Business Moves» Vol. 11, Sascha Ende | ende.app, CC BY 4.0 |
| `sfx/paid.mp3`, `sfx/cancel.mp3` | Two short sounds, converted from OGG | Kenney audio packs, CC0 |

Pixels of the captures are not edited. The payout meter and the node diagram in the film are drawings made for the film,
not product screens.
