"""The held-out table over the splits of training/contact/jumps_train.py.

    python -I training/contact/jumps_table.py RUN...   # folders holding land.json or launch.json

Mean over the runs with lowest and highest.
"""

import json
import sys
from pathlib import Path

COLUMNS = ("w1 path", "energy path", "w1 velocity", "energy velocity", "score", "score shuffled", "copies", "toes below floor")


def main(folders):
    for name in ("land", "launch"):
        metas = [json.loads((Path(f) / f"{name}.json").read_text()) for f in folders if (Path(f) / f"{name}.json").exists()]
        if not metas:
            continue
        print(f"\n{name}: splits {[m['split'] for m in metas]}, held out {[m['people']['held out']['people'] for m in metas]} people")
        print(f"{'':10s}" + "".join(f"{c:>24s}" for c in COLUMNS))
        for row in ("people", "network", "gaussian", "equation", "replay"):
            cells = []
            for column in COLUMNS:
                v = [m["holdout"][row][column] for m in metas if column in m["holdout"][row]]
                cells.append(f"{sum(v) / len(v):.4f} [{min(v):.3f},{max(v):.3f}]" if v else "-")
            print(f"{row:10s}" + "".join(f"{c:>24s}" for c in cells))
        for reading in metas[0]["holdout"]["people"]["follows"]:
            print(f"  {reading}:")
            for row in ("people", "network", "gaussian", "equation", "replay"):
                f = [m["holdout"][row]["follows"][reading] for m in metas]
                line = f"    {row:9s} r {sum(a['r'] for a in f) / len(f):.3f} [{min(a['r'] for a in f):.3f},{max(a['r'] for a in f):.3f}]"
                line += f" slope {sum(a['slope'] for a in f) / len(f):.3f}"
                if "r shuffled" in f[0]:
                    line += f" shuffled r {sum(a['r shuffled'] for a in f) / len(f):.3f}"
                print(line)


if __name__ == "__main__":
    main(sys.argv[1:])
