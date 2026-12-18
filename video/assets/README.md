# Film assets

| File | What | Source |
| --- | --- | --- |
| `ui/phone-dark-home.png`, `ui/phone-light-home.png`, `ui/phone-light-work.png`, `ui/phone-light-live.png` | Landing page, worker setup page and proof wall, WebKit, iPhone 13 profile (390 x 664 at 3x) | `node scripts/capture-video.mjs --desktop-scale 2` against `https://sesen.sasateguh.com`, 2026-12-12 |
| `ui/desktop-dark-request.png`, `ui/desktop-dark-live.png` | Requester page and proof wall, Chromium 1440 x 900 at 2x | same run |
| `ui/card-locked.png`, `ui/card-paid.png`, `ui/card-not-paid.png` | One task card on the live site: locked, paid, lock cancelled | `node scripts/asap-hidup.mjs --browser webkit --shots <dir>`, 2026-12-09 (hashes in `docs/TEST-RESULTS.md`, «First paid task») |
| `ui/desktop-dark-request-cost.png`, `ui/desktop-dark-request-board.png`, `ui/request-export.jsonl` | Requester flow on the live site: six pasted sentences and the cost, the launched batch, and the JSONL it downloaded. Crops of the 1440 x 900 (2x) frames; the crop leaves out the workspace's secret link | `node scripts/capture-request.mjs` against `https://sesen.sasateguh.com`, 2026-12-14 (the batch was ended after the download) |
| `run/run-worker.mp4`, `run/run-failed.mp4` | One worker on the live site, WebKit, iPhone 13 profile: first tap in an empty browser to «PAID», then a failed check. Speeds and cut times are in `clips.json` | `node scripts/capture-film.mjs worker`, 2026-12-15, cut by `python3 scripts/film-clips.py` |
| `run/loop-desktop.mp4`, `run/loop-phone.mp4`, `run/proof-wall.mp4` | A requester's batch on the live site (Chromium, 1440 x 900) beside the worker's phone, then the proof wall; the workspace's secret link is masked | `node scripts/capture-film.mjs loop`, 2026-12-15, same cutter |
| `ui/answers-scripted.png`, `ui/answers-note.png` | A requester's answer table on the live site: rows of Sesen's own Malay batch where answers from the scripted live check are marked «scripted» and the majority comes from the person's answer, and the note under the table. Crops of a 1440 x 900 (2x) frame, Chromium, dark | `SESEN_WS_TOKEN_FILE=<file> node scripts/capture-answers.mjs --batch "Sesen-BM-2 T2" --rows 19-27`, read only, 2026-12-17 23:41 UTC |
| `ui/pilot-page.png` | The pilot evidence page, top part (`/evidence/pilot.html`), crop of a 1440 x 900 (2x) frame | same run |
| `ui/explorer-funding.png` | The channel's funding transaction, cropped from the page | testnet.explorer.nervos.org, transaction `0x81953517…ee6453`, 2026-12-15 |
| `music/bed.mp3` | «Happy Beats / Business Moves» Vol. 11, Sascha Ende, with one middle section repeated to fit the film | ende.app, CC BY 4.0 |
| `sfx/paid.mp3`, `sfx/cancel.mp3` | Two short sounds, converted from OGG | Kenney audio packs, CC0 |

Pixels of the captures are not edited, apart from the masked secret link and a ring drawn where the recorder tapped. The
payout meter is a drawing made for the film. The fourth cut (161 s) uses the `run/` clips, `explorer-funding.png`, the
two landing page captures, `answers-scripted.png`, `answers-note.png` and `pilot-page.png`; the other `ui/` files belong to
earlier cuts and the deck.
