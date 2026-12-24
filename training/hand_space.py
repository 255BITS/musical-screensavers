"""The space between two letters of a word, learned from the recordings.

    python hand_space.py DATA.npz OUT

p(gap | the right side of the letter before, the left side of this one, hand):
a mixture of three normals, told only what the two letters look like, so that
it also spaces capitals and pairs never recorded. A hand is the warm start's
row for that writer, which lies where the particles lie. Gaps are those the
writers left between the two letters' boxes, in x heights.
"""

import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

import hand_model as M
from hand_prep import CHARS, HELD, UNSEEN

# The heights at which a letter's side is felt.
HEIGHTS = (-0.7, -0.3, 0.1, 0.35, 0.6, 0.85, 1.3, 1.9)
NEAR, PARTS = 0.2, 3


def side(v, count, right):
    """[n, 16]: how far the ink stands back from the letter's right (or left)
    edge at each height, and whether there is any there."""
    x, y = v[:, :M.BODY], v[:, M.BODY:2 * M.BODY]
    # Points along the strokes, not across the lifts.
    s = torch.linspace(0, 1, 4)
    ink = v[:, 2 * M.BODY + 1:3 * M.BODY] <= 0
    px = (x[:, :-1, None] * (1 - s) + x[:, 1:, None] * s).flatten(1)
    py = (y[:, :-1, None] * (1 - s) + y[:, 1:, None] * s).flatten(1)
    px = torch.where(ink.repeat_interleave(len(s), 1), px, x[:, :1].expand_as(px))
    py = torch.where(ink.repeat_interleave(len(s), 1), py, y[:, :1].expand_as(py))
    edge = x.amax(1, keepdim=True) if right else x.amin(1, keepdim=True)
    out, has = [], []
    for h in HEIGHTS:
        there = (py - h).abs() < NEAR
        reach = torch.where(there, px, -1e9 if right else 1e9)
        reach = reach.amax(1) if right else reach.amin(1)
        any_ = there.any(1)
        out.append(torch.where(any_, (reach - edge[:, 0]).clamp(-1.5, 1.5), -1.5 if right else 1.5))
        has.append(any_.float())
    return torch.cat((torch.stack(out, 1), torch.stack(has, 1)), 1)


class Space(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(2 * 2 * len(HEIGHTS) + M.Z, 40), nn.LeakyReLU(0.2),
                                 nn.Linear(40, 40), nn.LeakyReLU(0.2), nn.Linear(40, 3 * PARTS))

    def forward(self, before, after, z):
        out = self.net(torch.cat((before, after, z), 1))
        weigh, mean, wide = out.split(PARTS, 1)
        return F.log_softmax(weigh, 1), mean, F.softplus(wide) * 0.2 + 0.03


def nll(net, a, b, z, gap):
    weigh, mean, wide = net(a, b, z)
    logp = weigh - 0.5 * ((gap[:, None] - mean) / wide) ** 2 - wide.log() - 0.9189
    return -torch.logsumexp(logp, 1).mean()


def main(data, out):
    torch.manual_seed(6)
    d = {k: torch.from_numpy(v) for k, v in np.load(data).items() if k != "names"}
    names = [str(n) for n in np.load(data)["names"]]
    held = torch.tensor([n in HELD for n in names])[d["writer"]]
    hands = torch.load(Path(out) / "warm.pt", map_location="cpu")["hands"]
    v = M.tidy(d["x"], d["count"])
    left, right = side(v, d["count"], False), side(v, d["count"], True)
    i = torch.arange(len(v) - 1)
    ok = (d["word"][i] == d["word"][i + 1]) & d["follows"][i + 1]
    a = i[ok]
    b = a + 1
    unseen = torch.zeros(len(CHARS) ** 2, dtype=torch.bool)
    for p, q in UNSEEN:
        unseen[CHARS.index(p) * len(CHARS) + CHARS.index(q)] = True
    new = unseen[d["cur"][a] * len(CHARS) + d["cur"][b]]
    # The space before the second letter of each pair.
    gap = d["x"][b, M.GAP]
    train = ~held[a] & ~new
    net = Space()
    opt = torch.optim.AdamW(net.parameters(), lr=4e-3, weight_decay=0.02)
    ids = torch.nonzero(train)[:, 0]
    steps = 4000
    for step in range(steps):
        opt.param_groups[0]["lr"] = 4e-3 * (1 - step / steps)
        k = ids[torch.randint(len(ids), (512,))]
        z = hands[d["writer"][a[k]]] + 0.08 * torch.randn(len(k), M.Z)
        loss = nll(net, right[a[k]], left[b[k]], z, gap[k])
        opt.zero_grad()
        loss.backward()
        opt.step()
    with torch.no_grad():
        for name, m in (("unseen pairs, seen writers", new & ~held[a]), ("seen pairs, seen writers", train)):
            k = torch.nonzero(m)[:, 0][:8000]
            z = hands[d["writer"][a[k]]]
            flat = gap[ids].mean(), gap[ids].std()
            base = float((0.5 * ((gap[k] - flat[0]) / flat[1]) ** 2 + flat[1].log() + 0.9189).mean())
            print(name, "nll", round(float(nll(net, right[a[k]], left[b[k]], z, gap[k])), 3),
                  "one bell for all pairs", round(base, 3))
    torch.save(net.state_dict(), Path(out) / "space.pt")


if __name__ == "__main__":
    torch.set_num_threads(1)
    main(sys.argv[1], sys.argv[2])
