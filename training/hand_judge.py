"""Which signs the pen writes legibly, by the reader, for every particle.

    python hand_judge.py DATA.npz OUT SERVED.pt
"""

import sys
from pathlib import Path

import torch

import hand_gan as G
import hand_model as M
from hand_prep import CHARS, SPACE


@torch.no_grad()
def usual(data):
    """In how many strokes each character is most often made."""
    return torch.tensor([int(data.count[data.cur == c].mode().values) for c in range(len(CHARS))], device=G.DEV)


@torch.no_grad()
def per_char(pen, rows, eye, counts, z_pick=None, noise=0.7, chars=range(len(CHARS))):
    """Accuracy [particles, chars]: each character in a few companies."""
    rows = rows if z_pick is None else rows[z_pick]
    cur = torch.tensor(list(chars), device=G.DEV)
    out = torch.zeros(len(rows), len(cur), device=G.DEV)
    for k in range(3):
        n = len(cur)
        z = rows.repeat_interleave(n, 0)
        c = cur.repeat(len(rows))
        lower = c < 26
        prev = torch.where(lower & (k > 0), torch.randint(26, (len(c),), device=G.DEV), SPACE)
        nxt = torch.where(lower & (k < 2), torch.randint(26, (len(c),), device=G.DEV), SPACE)
        v = G.written(pen, z, c, prev, nxt, counts[c], noise=noise, seed=k)
        v[c == CHARS.index("i"), M.HAS_MARK] = 1
        v[c == CHARS.index("j"), M.HAS_MARK] = 1
        v = M.tidy(v, counts[c])
        named = torch.cat([eye(G.raster(part)).argmax(1) for part in v.split(4096)])
        out += (named == G.same(c)).view(len(rows), n).float()
    return out / 3


if __name__ == "__main__":
    out = Path(sys.argv[2])
    counts = usual(G.Data(sys.argv[1]))
    s = torch.load(sys.argv[3], map_location=G.DEV)
    pen = M.Pen().to(G.DEV).eval()
    pen.load_state_dict(s["pen"])
    rows = s["rows"] if "rows" in s else s["hands"]
    rows = rows.to(G.DEV)
    torch.manual_seed(1)
    eye = G.load_reader(out)
    pick = torch.randint(len(rows), (100,), device=G.DEV)
    for noise in (0.0, 0.4, 0.7, 1.0):
        a = per_char(pen, rows, eye, counts, pick, noise)
        print("noise", noise, "small", round(float(a[:, :26].mean()), 3), "capitals", round(float(a[:, 26:52].mean()), 3),
              "digits, signs", round(float(a[:, 52:].mean()), 3))
    a = per_char(pen, rows, eye, counts, pick).mean(0)
    print(" ".join(f"{c}:{float(v):.2f}" for c, v in zip(CHARS, a)))
    every = per_char(pen, rows, eye, counts, chars=range(52)).mean(1)
    top = every.topk(64).indices
    print("best 64 particles, small and capitals", round(float(every[top].mean()), 3), "median of all", round(float(every.median()), 3))
