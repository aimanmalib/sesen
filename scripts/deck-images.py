#!/usr/bin/env python3
"""Deck images: real captures of the live site placed in a phone or browser frame, sized for the deck's image box.

The deck's image box is landscape, so a bare portrait phone capture shows as a narrow strip. Each output here is one
landscape picture: two phones side by side (dark and light theme), one desktop capture inside a browser frame, or a
crop of one desktop capture in a rounded card.
Frame colours come from apps/web/src/styles/tokens.css (dark theme); nothing in a capture is redrawn or edited.

  node scripts/capture-video.mjs --out <captures>          # WebKit iPhone 13 at 3x, Chromium 1440 x 900
  python3 scripts/deck-images.py --captures <captures> [--out docs/images]

Needs Pillow built with FreeType (it reads the Geist Mono woff2 from node_modules for the address bar).
"""
import argparse
import os
import re
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKENS = os.path.join(ROOT, "apps/web/src/styles/tokens.css")
MONO = os.path.join(ROOT, "node_modules/@fontsource/geist-mono/files/geist-mono-latin-400-normal.woff2")
HOST = "sesen.sasateguh.com"

# Each output: (file, kind, sources, crop for browser captures as x0, y0, x1, y1 in CSS px, address path).
OUTPUTS = [
    # The cover box is under half the slide wide: the first three totals and the wall, so the numbers read at deck size.
    # The right edge stops before the fourth total and the wall's last column, so nothing is cut in half.
    ("deck-cover.png", "card", ["desktop-light-live.png"], (80, 470, 1032, 740), None),
    ("deck-phones-home.png", "phones", ["phone-dark-home.png", "phone-light-home.png"], None, None),
    ("deck-phones-work.png", "phones", ["phone-dark-work.png", "phone-light-work.png"], None, None),
    ("deck-browser-real.png", "browser", ["desktop-light-real.png"], (0, 0, 1440, 900), "/real"),
    ("deck-browser-request.png", "browser", ["desktop-dark-request.png"], (0, 0, 1440, 900), "/request"),
    ("deck-browser-live.png", "browser", ["desktop-light-live.png"], (0, 0, 1440, 900), "/live"),
]

PHONE_SCALE = 2  # phone captures are 3x; the deck box shows them near 1x, so 2x keeps text sharp at half the bytes
BEZEL, PHONE_RADIUS, GAP = 22, 84, 56
BAR, BROWSER_RADIUS = 52, 18


def tokens(path):
    """--bg, --rule, --ink-quiet from the first (dark) :root block of tokens.css."""
    with open(path, encoding="utf-8") as f:
        block = re.search(r":root\s*{([^}]*)}", f.read()).group(1)
    found = dict(re.findall(r"--([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})", block))
    missing = [n for n in ("bg", "rule", "ink-quiet") if n not in found]
    if missing:
        sys.exit("tokens.css: missing " + ", ".join(missing))
    return found


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius, fill=255)
    return m


def phone(shot, tok):
    w, h = shot.size[0] * PHONE_SCALE // 3, shot.size[1] * PHONE_SCALE // 3
    screen = shot.convert("RGB").resize((w, h), Image.LANCZOS)
    body = Image.new("RGBA", (w + 2 * BEZEL, h + 2 * BEZEL), (0, 0, 0, 0))
    d = ImageDraw.Draw(body)
    d.rounded_rectangle((0, 0, body.width - 1, body.height - 1), PHONE_RADIUS, fill=tok["rule"],
                        outline=tok["ink-quiet"], width=2)
    body.paste(screen, (BEZEL, BEZEL), rounded_mask(screen.size, PHONE_RADIUS - BEZEL))
    return body


def phones(shots, tok):
    frames = [phone(s, tok) for s in shots]
    out = Image.new("RGBA", (sum(f.width for f in frames) + GAP * (len(frames) - 1), max(f.height for f in frames)))
    x = 0
    for f in frames:
        out.paste(f, (x, 0), f)
        x += f.width + GAP
    return out


def browser(shot, crop, path, tok):
    screen = shot.convert("RGB").crop(crop)
    out = Image.new("RGBA", (screen.width, screen.height + BAR), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    d.rounded_rectangle((0, 0, out.width - 1, out.height - 1), BROWSER_RADIUS, fill=tok["rule"])
    pill_h = BAR - 18
    pill = (out.width // 2 - 300, 9, out.width // 2 + 300, 9 + pill_h)
    d.rounded_rectangle(pill, pill_h // 2, fill=tok["bg"])
    font = ImageFont.truetype(MONO, 20)
    text = HOST + path
    tw = d.textlength(text, font=font)
    d.text((out.width / 2 - tw / 2, 9 + pill_h / 2), text, font=font, fill=tok["ink-quiet"], anchor="lm")
    page = Image.new("RGBA", out.size, (0, 0, 0, 0))
    page.paste(screen, (0, BAR))
    clip = rounded_mask(out.size, BROWSER_RADIUS)
    clip.paste(0, (0, 0, out.width, BAR))  # the bar keeps its own corners; only the page area is pasted
    out.paste(page, (0, 0), clip)
    d.rectangle((0, BAR - 1, out.width, BAR), fill=tok["ink-quiet"])
    return out


def card(shot, crop):
    """A crop with rounded corners and no outline: the deck draws its own border around every image."""
    screen = shot.convert("RGB").crop(crop)
    out = Image.new("RGBA", screen.size, (0, 0, 0, 0))
    out.paste(screen, (0, 0), rounded_mask(screen.size, BROWSER_RADIUS))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--captures", required=True, help="folder written by scripts/capture-video.mjs")
    ap.add_argument("--out", default=os.path.join(ROOT, "docs/images"))
    a = ap.parse_args(argv)
    tok = tokens(TOKENS)
    for name, kind, sources, crop, path in OUTPUTS:
        shots = [Image.open(os.path.join(a.captures, s)) for s in sources]
        if kind == "phones":
            img = phones(shots, tok)
        elif kind == "card":
            img = card(shots[0], crop)
        else:
            img = browser(shots[0], crop, path, tok)
        dest = os.path.join(a.out, name)
        img.save(dest, optimize=True)
        print("%s %dx%d %d KB" % (name, img.width, img.height, os.path.getsize(dest) // 1024))
    return 0


if __name__ == "__main__":
    sys.exit(main())
