"""The held-out score of what is really played for a knock, and how long a box
stands on a corner, in the recordings and in the answers.

    python -I training/contact/played.py --data DATA/tosses_processed [--net FILE.pgn] [--split 0]

Needs numpy, torch (knock_train.py imports it) and node. Reads the held-out
tosses, so choose nothing by what it prints.
"""

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import knock  # noqa: E402
import knock_train  # noqa: E402

DRAWS = 24


def standing(x):
    """Per block, the longest time (s) within the first 0.5 s that it stands
    tipped more than 20 degrees off a face with its axis turning less than 2
    degrees a step (1/60 s) and its centre moving less than 0.01 sizes up or
    down."""
    b = x[:, :31, 0].astype(np.float64)
    n = b[..., 3:] / np.maximum(np.linalg.norm(b[..., 3:], axis=-1, keepdims=True), 1e-9)
    off = np.degrees(np.arccos(np.clip(np.abs(n).max(-1), 0, 1)))
    turn = np.degrees(np.arccos(np.clip((n[:, 1:] * n[:, :-1]).sum(-1), -1, 1)))
    still = (off[:, 1:] > 20) & (turn < 2) & (np.abs(np.diff(b[..., 2], axis=1)) < 0.01)
    run = longest = np.zeros(len(x))
    for s in range(still.shape[1]):
        run = np.where(still[:, s], run + 1, 0)
        longest = np.maximum(longest, run)
    return longest / knock.HZ


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", type=Path, required=True)
    p.add_argument("--net", type=Path, default=HERE.parents[1] / "models/contact/knock.pgn")
    p.add_argument("--split", type=int, default=0)
    args = p.parse_args()
    x, cue, toss, _ = knock.load(args.data)
    cue = cue.astype(np.float64)
    tr, _, te = knock_train.split(toss, args.split)
    with tempfile.TemporaryDirectory() as d:
        cues, out = Path(d) / "cues.json", Path(d) / "out.f32"
        cues.write_text(json.dumps(cue[te].tolist()))
        subprocess.run(["node", str(HERE / "played.mjs"), str(args.net), str(cues), str(out), str(DRAWS)], check=True)
        got = np.fromfile(out, "<f4").reshape(3, DRAWS, len(te), knock.STEPS, 1, 6)
    know = knock.fit(x[tr], cue[tr])
    meta = json.loads((HERE.parents[1] / "models/contact/knock.json").read_text())
    law = np.stack([knock.equation(cue[te], np.random.default_rng([200 + k, 2]), know, meta["equation"]["scatter"])
                    for k in range(DRAWS)])
    made = {"network": got[0], "network+settle": got[1], "played": got[2], "equation": law}
    whole, high = knock_train.Ruler(x[tr]), knock_train.Ruler(x[tr][..., 2:3])
    print(f"split {args.split}: {len(te)} held-out rows, {DRAWS} draws, energy score (lower is better)")
    for name, draws in made.items():
        print(f"{name:15s} all {knock_train.energy_score(whole, draws, x[te]):.3f}"
              f"  height alone {knock_train.energy_score(high, draws[..., 2:3], x[te][..., 2:3]):.3f}")
    print("standing on a corner or edge, share of blocks over 0.10 s, over 0.15 s; 99th percentile (s)")
    for name, blocks in (("recordings", x[te]), *((n, d.reshape(-1, knock.STEPS, 1, 6)) for n, d in made.items())):
        t = standing(blocks)
        print(f"{name:15s} {(t > 0.099).mean():.4f} {(t > 0.149).mean():.4f} {np.quantile(t, 0.99):.3f}")


if __name__ == "__main__":
    main()
