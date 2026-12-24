"""Pack the trained pen for the player, and choose the hands it writes in.

    python hand_export.py DATA.npz OUT SERVED.pt words.json HAND_DATA.js

Weights go as one byte each. Of the particles, the ones whose letters the reader
names best are kept, and of those sixteen which differ most from one another.
"""

import base64
import json
import sys
from pathlib import Path

import torch

import numpy as np

import hand_gan as G
import hand_model as M
import hand_space as S
from hand_judge import per_char, usual
from hand_prep import CHARS, SPACE, STROKES

HANDS = 16
# Where a look at the sheet would overrule the reader. Nothing does now.
BY_EYE = {}


def b64(t):
    return base64.b64encode(t.cpu().numpy().tobytes()).decode()


def main(data_path, out, served, words, target):
    out = Path(out)
    torch.set_num_threads(8)
    s = torch.load(served, map_location=G.DEV)
    pen = M.Pen().to(G.DEV).eval()
    pen.load_state_dict(s["pen"])
    rows = (s["rows"] if "rows" in s else s["hands"]).to(G.DEV)
    eye = G.load_reader(out)
    torch.manual_seed(1)
    pick = torch.arange(0, len(rows), 8, device=G.DEV)
    # In how many strokes to write each character: the usual way, unless the
    # reader names the network's letter much more often another way.
    data = G.Data(data_path)
    counts = usual(data)
    tried = []
    for k in range(1, STROKES + 1):
        acc = per_char(pen, rows, eye, torch.full_like(counts, k), pick).mean(0)
        share = torch.stack([(data.count[data.cur == c] == k).float().mean() for c in range(len(CHARS))])
        tried.append(torch.where(share > 0.08, acc, -1.0))
    tried = torch.stack(tried)
    own = tried.gather(0, counts[None] - 1)[0]
    counts = torch.where(tried.amax(0) > own + 0.1, tried.argmax(0) + 1, counts)
    # And where a look at the sheet disagrees with the reader, the eye wins.
    for c, k in BY_EYE.items():
        counts[CHARS.index(c)] = k
    before = per_char(pen, rows, eye, counts, pick)
    # Enough particles to choose sixteen hands from.
    every_third = torch.arange(0, len(rows), 3 if len(rows) > 500 else 1, device=G.DEV)
    # One byte a weight, each row of a table with its own step. The last table
    # places the ink and needs two.
    packed, steps, shapes = [], [], []
    with torch.no_grad():
        for name, p in pen.named_parameters():
            fine = name == "out.weight"
            top = 32767 if fine else 127
            rows_of = p.view(len(p), -1) if p.dim() > 1 else p.view(1, -1)
            step = rows_of.abs().amax(1).clamp_min(1e-8) / top
            q = (rows_of / step[:, None]).round().clamp(-top, top)
            p.copy_((q * step[:, None]).view_as(p))
            packed.append(q.to(torch.int16 if fine else torch.int8).flatten().cpu().numpy().tobytes())
            steps.append(step.float())
            shapes.append((name, list(p.shape)))
    after = per_char(pen, rows, eye, counts, pick)
    every = per_char(pen, rows, eye, counts, every_third)
    # Capitals and small letters matter most in a title.
    weight = torch.ones(len(CHARS), device=G.DEV)
    weight[:26] = 3
    weight[26:52] = 2
    # The letters which most often fail are asked more of.
    for c in "xkfHT":
        weight[CHARS.index(c)] *= 3
    score = (every * weight).sum(1) / weight.sum()
    good = score.topk(min(64, len(score))).indices
    # What each of them makes of some letters, to tell the hands apart.
    shown = torch.tensor([CHARS.index(c) for c in "aefghknrstySG"], device=G.DEV)
    z = rows[every_third[good]].repeat_interleave(len(shown), 0)
    cur = shown.repeat(len(good))
    space = torch.full_like(cur, SPACE)
    v = G.written(pen, z, cur, space, space, counts[cur], noise=0.0)
    style = torch.cat((v[:, :2 * M.BODY], v[:, M.SHEAR:M.SHEAR + 1] * 3), 1).view(len(good), -1)
    chosen = [0]
    far = (style - style[0]).norm(dim=1)
    while len(chosen) < HANDS:
        # Farthest from those taken, but not at any price in legibility.
        k = int((far * score[good] ** 8).argmax())
        chosen.append(k)
        far = torch.minimum(far, (style - style[k]).norm(dim=1))
    chosen = good[chosen]
    hands = every_third[chosen]
    # The spacing network, and for each hand the word spaces of a real writer
    # who leaves them neither cramped nor wide.
    between = S.Space()
    between.load_state_dict(torch.load(out / "space.pt", map_location="cpu"))
    flat = [p.detach().float().numpy() for p in between.parameters()]
    table = np.array(json.load(open(words)))
    fit = table[(np.median(table, 1) > 0.95) & (np.median(table, 1) < 1.35)]
    spaces = fit[np.random.default_rng(3).choice(len(fit), HANDS, replace=False)]
    blocks = [M.spline(n) for n in (32, 16, 11, 10, 8)]
    smoothers = b"".join(np.round(m * 16384).astype(np.int16).tobytes() for m in blocks)
    report = {
        "steps": int(s.get("step", 0)),
        "legible, full precision": round(float(before[:, :52].mean()), 3),
        "legible, one byte": round(float(after[:, :52].mean()), 3),
        "all particles, small": round(float(every[:, :26].mean()), 3),
        "all particles, capitals": round(float(every[:, 26:52].mean()), 3),
        "chosen hands, small": round(float(every[chosen, :26].mean()), 3),
        "chosen hands, capitals": round(float(every[chosen, 26:52].mean()), 3),
        "chosen hands, digits and signs": round(float(every[chosen, 52:].mean()), 3),
        "chosen": hands.tolist(),
    }
    print(json.dumps(report, indent=1))
    weights = b"".join(packed)
    text = f"""// The pen network's weights and the hands it writes in, made by
// training/hand_export.py. Do not edit. A ParticleGAN 0.20.0 generator trained on
// PluColl (L. Schomaker, NICI and HP, 1994), doi:10.5281/zenodo.7894283, and UJI
// Pen Characters v2 (Llorens et al., 2008), UCI dataset 177. Both CC BY 4.0. Word
// spaces are measured on NIST Special Database 19. See notices/handwriting.txt.
export const signs = {json.dumps(CHARS)};
// In how many strokes each of them is written.
export const strokes = '{"".join(str(int(c)) for c in counts)}';
export const shapes = {json.dumps([list(sh) for _, sh in shapes], separators=(",", ":"))};
// The table whose weights take two bytes.
export const fine = {[n for n, _ in shapes].index("out.weight")};
// The step of each row of each table, float32.
export const steps = '{b64(torch.cat(steps))}';
export const weights =
  '{base64.b64encode(weights).decode()}';
// Mean and spread of the network's numbers, float32.
export const middle = '{b64(pen.mean.float())}';
export const spread = '{b64(pen.scale.float())}';
// The projections which smooth a letter's strokes, int16 in 1/16384.
export const smoothers = '{base64.b64encode(smoothers).decode()}';
// p(gap | two letters, hand): the heights a side is felt at, then the network.
export const heights = {json.dumps(list(S.HEIGHTS))};
export const spaceShapes = {json.dumps([list(p.shape) for p in flat], separators=(",", ":"))};
export const space =
  '{base64.b64encode(b"".join(p.tobytes() for p in flat)).decode()}';
// Quantiles of a writer's word spaces, one writer a hand, in x heights.
export const spaces = {json.dumps([[round(float(v), 2) for v in r] for r in spaces], separators=(",", ":"))};
// Each hand is one particle.
export const hands = {json.dumps([[round(v, 4) for v in rows[h].tolist()] for h in hands], separators=(",", ":"))};
"""
    Path(target).write_text(text)
    torch.save({"pen": pen.state_dict(), "rows": rows[hands].cpu(), "all": rows.cpu(), "counts": counts.cpu(),
                "space": between.state_dict(), "spaces": spaces.tolist()}, out / "packed.pt")
    print(len(text), "bytes,", sum(p.numel() for p in pen.parameters()), "weights")


if __name__ == "__main__":
    main(*sys.argv[1:6])
