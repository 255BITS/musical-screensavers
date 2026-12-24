"""24 departures, 12 recorded on held-out runs and 12 drawn for the same cues,
shuffled and unmarked: can they be told apart? The key goes to stdout.

    python -I training/contact/avoid_look.py LOOK.npz OUT.png [seed]

Each panel: the departure seen from above (along is up, across is right, dots
every third of a second, grid one body size), and below it along (dark) and
across (red) over the two seconds.
"""

import sys

import numpy as np
from PIL import Image, ImageDraw

z = np.load(sys.argv[1], allow_pickle=False)
rng = np.random.default_rng(int(sys.argv[3]) if len(sys.argv) > 3 else 1)
pick = rng.choice(len(z["cue"]), 12, replace=False)
paths = np.concatenate((z["real"][pick, :, 0], z["made"][pick, :, 0]))
order = rng.permutation(24)
W, H, T, S = 300, 300, 120, 50  # panel, plot, time curves, pixels per size
img = Image.new("RGB", (W * 6, (H + T) * 4), "white")
d = ImageDraw.Draw(img)
for slot, k in enumerate(order):
    x0, y0 = (slot % 6) * W, (slot // 6) * (H + T)
    cx, cy = x0 + W / 2, y0 + H / 2
    for g in range(-2, 3):
        d.line([(cx + g * S, y0 + 10), (cx + g * S, y0 + H - 10)], fill=(225, 225, 225))
        d.line([(x0 + 10, cy + g * S), (x0 + W - 10, cy + g * S)], fill=(225, 225, 225))
    p = paths[k]
    pts = [(float(np.clip(cx + a * S, x0, x0 + W)), float(np.clip(cy - l * S, y0, y0 + H))) for l, a in p]
    d.line(pts, fill=(20, 60, 140), width=2)
    for i in range(0, 48, 8):
        d.ellipse([pts[i][0] - 3, pts[i][1] - 3, pts[i][0] + 3, pts[i][1] + 3], fill=(20, 60, 140))
    d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], outline=(0, 0, 0))
    mid = y0 + H + T / 2
    d.line([(x0 + 10, mid), (x0 + W - 10, mid)], fill=(200, 200, 200))
    for c, color in ((0, (40, 40, 40)), (1, (200, 40, 40))):
        d.line([(x0 + 10 + i * (W - 20) / 47, float(np.clip(mid - p[i, c] * 25, y0 + H, y0 + H + T))) for i in range(48)], fill=color, width=2)
    d.rectangle([x0, y0, x0 + W - 1, y0 + H + T - 1], outline=(120, 120, 120))
    d.text((x0 + 6, y0 + 4), str(slot + 1), fill=(0, 0, 0))
img.save(sys.argv[2])
print("recorded panels:", sorted(int(s) + 1 for s, k in enumerate(order) if k < 12))
