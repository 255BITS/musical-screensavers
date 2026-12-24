"""Twelve held-out recordings beside twelve answers of the network to the same cues.

    python -I training/contact/jumps_plot.py NAME-plot.npz OUT.png [--blind]

--blind shuffles all 24 and leaves the key (h held out, n network) in OUT.png.key.txt.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

W, H = 380, 210
COLOURS = [(31, 119, 180), (255, 127, 14), (44, 160, 44), (214, 39, 40)]  # pelvis, head, wrist, toe

z = np.load(sys.argv[1], allow_pickle=False)
order = np.argsort(z["cue"])
pick = order[((np.arange(12) + 0.5) * len(order) / 12).astype(int)]
items = [("held out", i, z["held"][i]) for i in pick] + [("network", i, z["network"][i]) for i in pick]
blind = "--blind" in sys.argv
if blind:
    items = [items[i] for i in np.random.default_rng(12).permutation(24)]
    Path(sys.argv[2] + ".key.txt").write_text(" ".join(f"{n}:{kind[0]}" for n, (kind, _, _) in enumerate(items)) + "\n")
low = min(a.min() for _, _, a in items) - 0.02
high = max(a.max() for _, _, a in items) + 0.02
sheet = Image.new("RGB", (4 * W, 6 * H), "white")
draw = ImageDraw.Draw(sheet)
for n, (kind, i, block) in enumerate(items):
    row, col = (n // 4, n % 4) if blind else (n % 12 // 2, n % 2 + (2 if n >= 12 else 0))
    x0, y0 = col * W, row * H
    across = lambda t: x0 + 8 + (W - 16) * (t - z["times"][0]) / (z["times"][-1] - z["times"][0])
    up = lambda v: y0 + 20 + (H - 28) * (high - v) / (high - low)
    draw.rectangle([x0, y0, x0 + W - 1, y0 + H - 1], outline=(180, 180, 180))
    draw.line([across(z["times"][0]), up(0), across(z["times"][-1]), up(0)], fill=(190, 190, 190))
    draw.text((x0 + 8, y0 + 4), f"{n}" if blind else f"{kind}, cue {z['cue'][i]:.3f}", fill="black")
    for c in range(4):
        draw.line([(across(t), up(v)) for t, v in zip(z["times"], block[:, c])], fill=COLOURS[c], width=2)
if not blind:
    draw.line([2 * W, 0, 2 * W, 6 * H], fill="black", width=4)
sheet.save(sys.argv[2])
