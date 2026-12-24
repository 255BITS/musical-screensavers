"""Is the spread of what the pen writes that of people who were never shown to it?

    python hand_measure.py DATA.npz PACKED.pt [replay.json]

The same words are written by eight held-out writers, by the pen's chosen hands
and by random particles. Each measure is taken word by word; the distance is the
Wasserstein-1 distance to the held-out writers' words, in units of their spread.
The floor is the training writers, real against real.
"""

import json
import sys

import numpy as np
import torch

import hand_model as M
from hand_prep import CHARS, HELD
from hand_sheet import load, write

NAMES = ("slant", "width a letter", "strokes a letter", "speed", "seconds a letter", "going back",
         "top", "bottom")


def measure(strokes, text):
    n = len(text.replace(" ", ""))
    every = np.concatenate([s[:, :2] for s in strokes])
    dx = dy = path = down = 0.0
    far, back = -1e9, 0
    for s in strokes:
        d = np.diff(s[:, :2], axis=0)
        steep = d[np.abs(d[:, 1]) > np.abs(d[:, 0])]
        dx += float(np.sum(steep[:, 0] * np.sign(steep[:, 1])))
        dy += float(np.sum(np.abs(steep[:, 1])))
        path += float(np.hypot(*d.T).sum())
        down += float(s[-1, 2] - s[0, 2])
        if s[:, 0].max() < far - 0.5:
            back += 1
        far = max(far, float(s[:, 0].max()))
    return [dx / max(dy, 1e-3), np.ptp(every[:, 0]) / n, len(strokes) / n, path / max(down, 1e-3), down / n,
            back / n, np.percentile(every[:, 1], 98), np.percentile(every[:, 1], 2)]


def distance(a, b):
    q = np.linspace(0.005, 0.995, 200)
    return np.abs(np.quantile(a, q, axis=0) - np.quantile(b, q, axis=0)).mean(0) / (b.std(0) + 1e-9)


def main(data, packed, replay=None):
    d = np.load(data)
    x, cur, word, writer, uji = (d[k] for k in ("x", "cur", "word", "writer", "uji"))
    many = d["count"]
    counts = [int(np.bincount(many[cur == c]).argmax()) for c in range(len(CHARS))]
    names = [str(n) for n in d["names"]]
    rng = np.random.default_rng(7)
    starts = np.flatnonzero(np.r_[True, word[1:] != word[:-1]])
    ends = np.r_[starts[1:], len(word)]
    words = [(int(writer[a]), "".join(CHARS[c] for c in cur[a:b]), a, b)
             for a, b in zip(starts, ends) if not uji[a] and b - a >= 3]
    held = [w for w in words if names[w[0]] in HELD]
    seen = [w for w in words if names[w[0]] not in HELD]
    held = [held[i] for i in rng.choice(len(held), 640, replace=False)]
    seen = [seen[i] for i in rng.choice(len(seen), 640, replace=False)]
    real = lambda group: np.array([measure(M.compose([x[i] for i in range(a, b)], t, many[a:b])[0], t) for _, t, a, b in group])
    out = {"held-out writers": (real(held), [w for w, *_ in held]),
           "training writers": (real(seen), [w for w, *_ in seen])}
    pen, rows = load(packed)
    full = torch.load(packed, map_location="cpu")["all"]
    counts = torch.load(packed, map_location="cpu")["counts"].tolist()
    for name, table, count in (("pen, chosen hands", rows, len(rows)), ("pen, random particles", full, 64)):
        torch.manual_seed(3)
        ids = rng.choice(len(table), count, replace=False)
        made, who = [], []
        for k, (_, text, *_) in enumerate(held):
            p = int(ids[k % count])
            made.append(measure(write(pen, table[p][None], text, counts, seed=k)[0], text))
            who.append(p)
        out[name] = (np.array(made), who)
    if replay:
        made, who = [], []
        for item in json.load(open(replay)):
            p = np.array(item["data"], float).reshape(-1, 4)
            cut = np.flatnonzero(p[:, 3] == 1)
            strokes = [np.c_[s[:, :2] / 256, s[:, 2] / 500] for s in np.split(p, cut[1:])]
            made.append(measure(strokes, item["text"]))
            who.append(item["hand"])
        out["replay (yardstick only)"] = (np.array(made), who)
    else:
        json.dump([t for _, t, *_ in held], open("held-texts.json", "w"))
    truth = out["held-out writers"][0]
    print("measure:", ", ".join(NAMES))
    print("held-out mean", np.round(truth.mean(0), 2).tolist())
    print("held-out spread of words", np.round(truth.std(0), 2).tolist())
    for name, (values, who) in out.items():
        hands = np.array([values[np.array(who) == w].mean(0) for w in sorted(set(who))])
        if name == "held-out writers":
            spread = hands.std(0)
        print(f"{name:26s} mean", np.round(values.mean(0), 2).tolist())
        print(f"{name:26s} distance", np.round(distance(values, truth), 2).tolist(),
              "average", round(float(distance(values, truth).mean()), 2))
        print(f"{name:26s} spread between hands / held-out", np.round(hands.std(0) / spread, 2).tolist())


if __name__ == "__main__":
    torch.set_num_threads(1)
    main(*sys.argv[1:])
