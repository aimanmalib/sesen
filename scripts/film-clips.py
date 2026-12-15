#!/usr/bin/env python3
"""Cut the recordings of scripts/capture-film.mjs into the film's clips (30 fps) from the edit list video/clips.json.

Input (--from): <dir>/<source>.mp4 with one video frame per captured frame, <dir>/<source>.jsonl with each frame's
time, and events.jsonl beside them. Every output frame is the newest captured frame at that moment of the run, so a
clock drawn over the clip can be computed from the edit list. Pixels are scaled, not edited; with "rings" a ring is
drawn for 0.35 s where the script tapped. Prints where each cut starts in its clip.

Usage: python3 scripts/film-clips.py --from <dir> [--only <clip>]   (needs ffmpeg and Pillow)
"""
import argparse
import bisect
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "video" / "assets" / "run"
FPS = 30
RING_S = 0.35
RING = (255, 47, 0)


def lines(path: Path) -> list[dict]:
    return [json.loads(x) for x in path.read_text().splitlines() if x.strip()]


def frames(path: Path, to: tuple[int, int]):
    """Decoded frames in order, scaled to the clip size."""
    cmd = ["ffmpeg", "-v", "error", "-threads", "2", "-i", str(path), "-fps_mode", "passthrough", "-vf", f"scale={to[0]}:{to[1]}:flags=lanczos",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    # stderr: ffmpeg reports a broken pipe when a clip ends before its recording does.
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as p:
        while len(raw := p.stdout.read(to[0] * to[1] * 3)) == to[0] * to[1] * 3:
            yield Image.frombytes("RGB", to, raw)


def plan(cuts: list[dict]) -> list[float]:
    """Run time of every output frame."""
    out: list[float] = []
    for c in cuts:
        n = round((c["to"] - c["from"]) / c["speed"] * FPS)
        print(f"  cut at {len(out) / FPS:7.3f} s: run {c['from']} to {c['to']} at {c['speed']}x")
        out += [c["from"] + i / FPS * c["speed"] for i in range(n)]
        out += [out[-1]] * round(c.get("hold", 0) * FPS)
    return out


def build(clip: dict, src: Path) -> None:
    base = src / clip["source"]
    events = lines(base.parent / "events.jsonl")
    shown = [f["after"] for f in lines(base.with_suffix(".jsonl"))]
    first = events[0]
    zero = first["at"] - first["s"] * 1000 if clip["zero"] is None else next(e["at"] for e in events if e["event"] == clip["zero"])
    taps = [(e["at"], e["x"], e["y"]) for e in events if e["event"] == "tap"]
    w, h = clip["size"]
    print(clip["name"])
    times = plan(clip["cuts"])
    stills = frames(base.with_suffix(".mp4"), (w, h))
    at, still = -1, None
    target = OUT / f"{clip['name']}.mp4"
    enc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-", "-threads", "2",
         "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-g", "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(target)],
        stdin=subprocess.PIPE)
    for t in times:
        wall = zero + t * 1000
        want = max(0, bisect.bisect_right(shown, wall) - 1)
        while at < want:
            still, at = next(stills), at + 1
        im = still
        for tap, x, y in taps if clip["rings"] else []:
            age = (wall - tap) / 1000
            if 0 <= age < RING_S:
                im = im.copy()
                k, r = w / 390, (14 + 22 * age / RING_S) * w / 390
                ImageDraw.Draw(im).ellipse([x * k - r, y * k - r, x * k + r, y * k + r], outline=RING, width=max(3, round(3 * k * (1 - age / RING_S))))
        enc.stdin.write(im.tobytes())
    enc.stdin.close()
    if enc.wait():
        raise SystemExit(f"ffmpeg failed for {target}")
    print(f"  {len(times) / FPS:.3f} s -> {target.relative_to(ROOT)}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="src", required=True, type=Path)
    ap.add_argument("--only")
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    for clip in json.loads((ROOT / "video" / "clips.json").read_text())["clips"]:
        if a.only in (None, clip["name"]):
            build(clip, a.src)


if __name__ == "__main__":
    main()
