"""The held-out table over the splits that training/contact/avoid.py ran.

    python -I training/contact/avoid_table.py RUN...   # folders holding avoid.json

Every number is the mean over the runs, with the lowest and highest beside it.
"""

import json
import sys
from pathlib import Path

ROWS = ("real", "network", "gaussian", "equation", "equation, no scatter", "replay")
COLUMNS = ("w1 path", "w1 velocity", "w1 joint", "energy path", "score", "score shuffled", "copies")
FOLLOWS = ("step away, near passes", "draws stepping away", "r of the sorts", "error of the sorts")


def cell(values):
    return f"{sum(values) / len(values):.4f} [{min(values):.4f},{max(values):.4f}]" if values else "-"


def main(folders):
    runs = [json.loads((Path(f) / "avoid.json").read_text()) for f in folders]
    for name in runs[0]["holdout"]:
        held = [r["holdout"][name] for r in runs]
        print(f"\n{name}: held out {[h['held out']['groups'] for h in held]}, examples {[h['held out']['examples'] for h in held]}")
        for row in ROWS:
            print(f"  {row}")
            for c in COLUMNS:
                print(f"    {c:28s}{cell([h[row][c] for h in held if c in h[row]])}")
            for c in FOLLOWS:
                print(f"    {c:28s}{cell([h[row]['follows'][c] for h in held if c in h[row]['follows']])}")
            if "follows shuffled cues" in held[0][row]:
                for c in FOLLOWS:
                    print(f"    shuffled cues: {c:13.13s}{cell([h[row]['follows shuffled cues'][c] for h in held])}")


if __name__ == "__main__":
    main(sys.argv[1:])
