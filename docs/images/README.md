# Images used in the README and the deck

Every image is the real product: the live site at `https://sesen.sasateguh.com` on CKB testnet, captured by a script.
Nothing is drawn or mocked up.

| File | What | How it was made (2026-12-12 unless noted) |
| --- | --- | --- |
| `hero.gif` | Landing page, 1440 x 900, dark theme: the headline enters and the phone plays its example run to «Paid» | `node scripts/readme-hero.mjs` (records a video), then the ffmpeg command below; recorded again on 2026-12-15 from the deploy of commit `9ea5a83`, so the phone replays the latest paid task on CKB testnet instead of the example |
| `task-states.png` | One task card in three states: locked, paid in 1750 ms, lock cancelled | `node scripts/asap-hidup.mjs --browser webkit --shots <dir>` on 2026-12-09 (WebKit, iPhone 13 profile; hashes in TEST-RESULTS «First paid task»), three card captures placed side by side and scaled to 1200 px |
| `screenshot-mobile.png`, `phone-light-live.png` | Landing page (dark) and proof wall (light) on an iPhone 13 profile in WebKit | `node scripts/capture-video.mjs`, scaled to 390 px wide |
| `screenshot-desktop.png`, `desktop-dark-request.png` | Proof wall (light) and requester workspace (dark) in Chromium at 1440 x 900 | `node scripts/capture-video.mjs`, scaled to 1200 px wide |
| `deck-*.png` (deck only) | `deck-phones-home.png`, `deck-phones-work.png`: landing and worker setup on an iPhone 13 profile in WebKit, dark and light, in a phone frame. `deck-browser-real.png`, `deck-browser-request.png`, `deck-browser-live.png`: real and simulated, requester workspace, proof wall at 1440 x 900 in a browser frame. `deck-cover.png`: the proof wall's heading, totals and first row of squares | `node scripts/capture-video.mjs --out <dir>`, then `python3 scripts/deck-images.py --captures <dir>`; phones at 2x, desktop at 1x, pixels of the page not edited |

The page starts drawing about 1.7 s into the recording, so the GIF starts there:

```bash
ffmpeg -i test-results/readme-hero/<recording>.webm -ss 1.75 -t 8.6 \
  -vf "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
  -loop 0 docs/images/hero.gif
```

`brand/logo.svg` and `brand/logo-512.png` are the Sesen mark (`brand/sesen-mark.svg`) at 512 px.
