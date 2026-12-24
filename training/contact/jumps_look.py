"""What an exported net does at the low, middle and high end of its cue, beside
the recordings of the same third of the cue. A description, not a held-out score.

    python -I training/contact/jumps_look.py NAME.json NAME.pgn DATA.npz
"""

import json
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jumps


def read(path):
    """PGN6, as src/patterns.js reads it."""
    b = Path(path).read_bytes()
    h, n, z, c, m, steps, width, channels, depth, _ = struct.unpack_from("<10H", b, 4)
    scale = struct.unpack_from("<f", b, 24)[0]
    floats = m + 1 + n * z + h * (z + c + 1) + h * (h + 1) + m * (h + 1)
    v = np.frombuffer(b, "<f4", floats, 28).astype(np.float64)
    size = steps * width * channels
    tiles = np.frombuffer(b, "<i2", (m + 1) * size, 28 + 4 * floats).reshape(m + 1, size)
    at = m + 1
    prior = v[at : at + n * z].reshape(n, z)
    at += n * z
    layers = []
    for wide, tall in ((z + c, h), (h, h), (h, m)):
        layers.append((v[at : at + wide * tall].reshape(tall, wide), v[at + wide * tall : at + wide * tall + tall]))
        at += wide * tall + tall
    basis = v[: m + 1, None] * tiles / 32767

    def run(cue, rows=4000, seed=0):
        r = np.random.default_rng(seed)
        i, j = r.integers(n, size=(2, rows))
        x = np.c_[0.84 * prior[i] + 0.16 * prior[j], np.tile(np.atleast_1d(cue) * scale, (rows, 1))]
        for k, (w, bias) in enumerate(layers):
            x = x @ w.T + bias
            if k < 2:
                x = np.where(x > 0, x, 0.2 * x)
        return (basis[0] + x @ basis[1:]).reshape(rows, steps, width, channels)

    return run


meta = json.loads(Path(sys.argv[1]).read_text())
name = meta["name"].split("-")[1]
run = read(sys.argv[2])
task = jumps.load(name, sys.argv[3])
cue = task.cue[:, 0]
third = np.argsort(np.argsort(cue)) * 3 // len(cue)
for k, title in enumerate(("low", "middle", "high")):
    mid = float(np.median(cue[third == k]))
    for who, block in (("recorded", task.x[third == k]), ("network", run(mid))):
        r = jumps.measure(task, block)
        pelvis = block[:, :, 0, 0]
        print(
            f"{name} {title:6s} cue {mid:.3f} {who:8s}",
            f"{jumps.READS[name][0]} {r[:, 0].mean():.3f}; {jumps.READS[name][1]} {r[:, 1].mean():.3f} (sd {r[:, 1].std():.3f});",
            f"pelvis at the end {pelvis[:, -1].mean():.3f}",
        )
