#!/usr/bin/env python3
"""Write video/demo.vtt, a WebVTT caption track for video/demo.mp4.

The film burns its captions in; this sidecar file carries the same lines for players and upload sites that read a
caption track. Timing comes from the narration: each voice line starts at its `mula` in video/filem.json, and the
per-character times in video/work/suara/<id>.json split it into one cue per sentence. The cue text is the caption
text (`sari`) from video/skrip.json, which writes numbers as digits where the narration spells them out.

Usage: python3 scripts/video-captions.py [--check]   (--check exits 1 when video/demo.vtt is out of date)
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO = ROOT / "video"
OUT = VIDEO / "demo.vtt"
SENTENCE = re.compile(r"(?<=[.!?])\s+")


def stamp(s: float) -> str:
    ms = round(s * 1000)
    return "%02d:%02d:%02d.%03d" % (ms // 3_600_000, ms // 60_000 % 60, ms // 1000 % 60, ms % 1000)


def sentences(text: str) -> list[str]:
    return [p for p in SENTENCE.split(text.strip()) if p]


def spans(spoken: str, al: dict) -> list[tuple[float, float]]:
    """Start and end time of each sentence of the spoken text, from the per-character alignment."""
    chars = "".join(al["characters"])
    starts, ends = al["character_start_times_seconds"], al["character_end_times_seconds"]
    out, at = [], 0
    for part in sentences(spoken):
        i = chars.find(part, at)
        if i < 0:
            raise SystemExit("alignment does not contain: %r" % part)
        j = i + len(part) - 1
        out.append((starts[i], ends[j]))
        at = j + 1
    return out


def build() -> str:
    film = json.loads((VIDEO / "filem.json").read_text(encoding="utf-8"))
    lines = {x["id"]: x for x in json.loads((VIDEO / "skrip.json").read_text(encoding="utf-8"))["baris"]}
    cues = []
    for voice in film["suara"]:
        line = lines[voice["id"]]
        al = json.loads((VIDEO / "work" / "suara" / (voice["id"] + ".json")).read_text(encoding="utf-8"))
        spoken = al["teks"]
        shown = sentences(line["sari"])
        timed = spans(spoken, al["al"])
        if len(shown) != len(timed):  # caption and narration split differently: one cue for the whole line
            shown, timed = [line["sari"]], [(timed[0][0], timed[-1][1])]
        for text, (a, b) in zip(shown, timed):
            cues.append((voice["mula"] + a, voice["mula"] + b, text))
    body = ["WEBVTT", ""]
    for n, (a, b, text) in enumerate(cues, 1):
        body += [str(n), "%s --> %s" % (stamp(a), stamp(b)), text, ""]
    return "\n".join(body)


def main() -> int:
    text = build()
    if "--check" in sys.argv[1:]:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != text:
            print("video/demo.vtt is out of date: run python3 scripts/video-captions.py")
            return 1
        return 0
    OUT.write_text(text, encoding="utf-8")
    print("wrote %s (%d cues)" % (OUT.relative_to(ROOT), text.count(" --> ")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
