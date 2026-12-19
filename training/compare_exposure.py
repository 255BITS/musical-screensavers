"""Compare music passages from two viewers. No graphics libraries required.

Read the published CSV by default. To rebuild it, give the directory containing
WebGL/before-overtones.txt, WebGL/after-overtones.txt, etc. Results go to
stdout as CSV and a short summary to stderr. See antiphon.md.
"""

import argparse
import csv
import json
import math
import sys
from pathlib import Path
from statistics import median

SONGS = [
    "overtones",
    "gravity",
    "lightwriting",
    "afterimages",
    "electric-reef",
    "crossings",
    "night-drive",
]
ENGINES = ("WebGL", "Canvas")


def gather(directory):
    def peaks(file):
        values = {}
        for line in file.read_text().splitlines():
            if not line.startswith("peak "):
                continue
            item = json.loads(line[5:])
            name = item["name"]
            if name in values or item["lane"] != "100ms":
                raise ValueError(f"Expected one 100 ms measurement of {name} in {file}")
            values[name] = item["net"]
        return values

    for engine in ENGINES:
        for song in SONGS:
            old, new = (
                peaks(directory / engine / f"{v}-{song}.txt")
                for v in ("before", "after")
            )
            if old.keys() != new.keys():
                raise ValueError(f"Unpaired pictures in {engine} {song}")
            for name in sorted(old):
                yield {
                    "renderer": engine,
                    "song": song,
                    "scene": name,
                    "before": f"{old[name]:.6f}",
                    "after": f"{new[name]:.6f}",
                }


def report(rows):
    scenes = {row["scene"] for row in rows}
    if len(scenes) != 53 or len(rows) != len(scenes) * len(SONGS) * len(ENGINES):
        raise ValueError("Expected 53 scenes per song and renderer")
    for engine in ENGINES:
        pairs = []
        for song in SONGS:
            values = [r for r in rows if r["renderer"] == engine and r["song"] == song]
            if {r["scene"] for r in values} != scenes:
                raise ValueError(f"Incomplete {engine} {song}")
            pairs.extend((float(r["before"]), float(r["after"])) for r in values)
        if any(
            not math.isfinite(x) or not 0 <= x <= 255 for pair in pairs for x in pair
        ):
            raise ValueError("Out of range")
        before, after = zip(*pairs)
        a, b = median(before), median(after)
        lower = sum(y < x for x, y in pairs)
        print(
            f"{engine}    median {a:.3f} to {b:.3f}    max {max(before):.3f} to {max(after):.3f}    "
            f"lower in {lower}/{len(pairs)}",
            file=sys.stderr,
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?")
    source = parser.parse_args().directory
    if source:
        entries = list(gather(source))
        report(entries)
        writer = csv.DictWriter(
            sys.stdout, fieldnames=list(entries[0]), lineterminator="\n"
        )
        writer.writeheader()
        writer.writerows(entries)
    else:
        with Path(__file__).with_name("antiphon-frames.csv").open() as stream:
            report(list(csv.DictReader(stream)))
