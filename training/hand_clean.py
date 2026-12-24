"""Keep only the careful letters: for each sign the share of what real writers
made which has the sign's plain form (hand_draws.form) and which a reader can
name. A scrawled r teaches the pen to scrawl, a tall e to write an l.

    python hand_clean.py DATA.npz OUT_DIR(with reader.pt) CLEAN.npz
"""

import sys
from pathlib import Path

import numpy as np
import torch

import hand_draws as D
import hand_gan as G
import hand_model as M
from hand_prep import CHARS

# The share kept of each sign, and of the ones which failed on the TV.
SHARE, HARD, HARD_SHARE = 0.45, "xrktfGnhluvyeiYI", 0.25
# What a letter loses for every x height by which its form is wrong.
FORM = 6.0


@torch.no_grad()
def main(path, out, target):
    data = G.Data(path)
    eye = G.load_reader(Path(out))
    v = M.tidy(data.x, data.count)
    prob = torch.cat([eye(G.raster(part)).softmax(1) for part in v.split(4096)])
    right = prob[torch.arange(len(v)), G.same(data.cur)].clamp_min(1e-6).log().clamp_min(-6)
    sizes = D.usual_sizes(data)
    for c in range(len(CHARS)):
        ids = torch.nonzero(data.cur == c)[:, 0]
        if len(ids):
            right[ids] -= torch.cat([D.form(CHARS[c], v[part], sizes[c]) * FORM for part in ids.split(4096)])
    keep = torch.zeros(len(v), dtype=torch.bool)
    for c in range(len(CHARS)):
        for pool in (data.uji, ~data.uji):
            ids = torch.nonzero((data.cur == c) & pool & data.train)[:, 0]
            if not len(ids):
                continue
            share = HARD_SHARE if CHARS[c] in HARD else SHARE
            n = max(min(8, len(ids)), int(share * len(ids)))
            keep[ids[right[ids].topk(n).indices]] = True
        # Held-out writers stay whole.
        keep[(data.cur == c) & ~data.train] = True
    d = dict(np.load(path))
    d["keep"] = keep.numpy()
    np.savez(target, **d)
    print("kept", int((keep & data.train).sum()), "of", int(data.train.sum()))


if __name__ == "__main__":
    main(*sys.argv[1:4])
