"""A conditional ParticleGAN over whole recorded approaches, exported as PGN6.

    PYTHONPATH=path/to/particlegan python -B training/homing/approach.py paths.npz models/gait

paths.npz is data.py's. The network is asked for the length of the run-in
alone; its prior noise is the individual. It paints the weights of principal
patterns of the training paths, and only adversarial training moves it
(training/gait/fit.py, whose machinery this is).

The bees are not told apart in the records, so a whole set of the experiment is
held out (set 3, filmed apart from the other two) and never chosen by.
"""

import math
import sys
from pathlib import Path

import numpy as np
import torch

here = Path(__file__).resolve().parent
sys.path[:0] = [str(here), str(here.parent), str(here.parent / "gait")]
import fit as horse  # noqa: E402  (training/gait/fit.py)

STEPS = 48
CHANNELS = ("along", "side", "up")
SOURCES = [
    {
        "name": "Data for: Visual guidance of honeybees approaching a vertical landing surface: "
        "307 filmed approaches to touchdown",
        "url": "https://zenodo.org/records/7349751",
        "licence": "CC0 1.0",
        "changes": "Each flight laid along the straight line from its first to its last position and read at "
        "48 equal times, as shares of that line's length.",
    }
]


def equation(x, train):
    """An approach as one would write it: straight in, slowing by a power law
    fitted to the training flights."""
    u = np.linspace(0, 1, STEPS)
    mean = x[train, :, 0, 0].mean(0)
    k = min(np.linspace(1, 5, 401), key=lambda k: ((1 - (1 - u) ** k - mean) ** 2).sum())
    curve = np.zeros((STEPS, 1, 3), np.float32)
    curve[:, 0, 0] = 1 - (1 - u) ** k

    def make(index, seed):
        return np.repeat(curve[None], len(index), 0)

    return make


def gaussian(basis, x, cue, train):
    codes = basis.project(x[train]).astype(np.float64)
    a = np.c_[np.ones(len(train)), cue[train]]
    beta = np.linalg.lstsq(a, codes, rcond=None)[0]
    value, vector = np.linalg.eigh(np.cov((codes - a @ beta).T))
    root = vector * np.sqrt(np.maximum(value, 0))

    def make(index, seed):
        rng = np.random.default_rng([seed, 1])
        mean = np.c_[np.ones(len(index)), cue[index]] @ beta
        return basis.decode(mean + rng.standard_normal((len(index), basis.m)) @ root.T)

    return make


def replay(x, long, train):
    def make(index, seed):
        rng = np.random.default_rng([seed, 3])
        out = []
        for i in index:
            near = train[np.argsort(np.abs(long[train] - long[i]))[:40]]
            out.append(x[rng.choice(near)])
        return np.stack(out)

    return make


def reached(path, share):
    """The share of the time at which a path has covered `share` of the way."""
    return np.argmax(path >= share, axis=-1) / (STEPS - 1)


def measures(make, index, x, unit, draws=24):
    """A proper score over the whole path, then what a viewer would notice:
    where it is, how it slows, how much it wanders, how smooth it is."""
    real = x[index]
    made = np.stack([make(index, 100 + k) for k in range(draws)])
    flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(STEPS * 3)
    y, g = flat(real), flat(made)
    near = np.linalg.norm(g - y[None], axis=-1).mean()
    among = np.linalg.norm(g[: draws // 2] - g[draws // 2 :], axis=-1).mean()
    r, m = real[:, :, 0], made[:, :, :, 0]
    mean = m.mean(0)
    rough = lambda v: float(np.abs(np.diff(v, 2, axis=-2)).mean())
    end = lambda v: float(((v[..., -1, 0] - v[..., -5, 0]) * (STEPS - 1) / 4).mean())
    halves = lambda v: np.quantile(reached(v[..., 0], 0.5), [0.1, 0.5, 0.9])
    return {
        "score": float(near - 0.5 * among),
        "along % length": float(np.sqrt(((mean[..., 0] - r[..., 0]) ** 2).mean(1)).mean() * 100),
        "side and up % length": float(np.sqrt(((mean[..., 1:] - r[..., 1:]) ** 2).mean((1, 2))).mean() * 100),
        "half way at 10/50/90 %": [round(float(q) * 100) for q in halves(m)],
        "half way recorded": [round(float(q) * 100) for q in halves(r)],
        "speed at the end / mean": end(m),
        "speed at the end recorded": end(r),
        "sway / recorded": float(m[..., 1:].std((0, 1)).mean() / r[..., 1:].std(0).mean()),
        "roughness / recorded": rough(m) / rough(r),
        "variety": float(m.std(0).mean() / r.std(0).mean()),
    }


def train(args):
    z = np.load(args.data)
    x, long, group = z["x"].astype(np.float32), z["long"], z["group"]
    te = np.flatnonzero(group == 3)
    rest = np.flatnonzero(group != 3)
    np.random.default_rng(1000 + args.split).shuffle(rest)
    va, tr = np.sort(rest[:40]), np.sort(rest[40:])
    cue = np.log10(long)[:, None]
    mu, sd = cue[tr].mean(0), cue[tr].std(0)

    def score_of(make, basis):
        return measures(make, va, x, basis.unit, 12)["score"]

    made = horse.adversarial(args, x, np.zeros(len(x), int), cue[:, 0], tr, cue, mu, sd, score_of)
    basis = made["basis"]
    makers = {
        "network": made["make"],
        "gaussian": gaussian(basis, x, cue, tr),
        "equation": equation(x, tr),
        "replay": replay(x, long, tr),
    }
    report = {
        part: {key: measures(make, rows, x, basis.unit) for key, make in makers.items()}
        for part, rows in (("held out", te), ("validation", va))
    }
    meta = {
        "split": args.split,
        "channels": list(CHANNELS),
        "cues": ["log10 length of the run-in, m"],
        "length m": [round(float(q), 3) for q in np.quantile(long[tr], [0.05, 0.5, 0.95])],
        "seconds": [round(float(q), 2) for q in np.quantile(z["seconds"][tr], [0.05, 0.5, 0.95])],
        "approaches": {"train": len(tr), "validation": len(va), "held out": len(te)},
        "sources": SOURCES,
        "holdout": report,
    }
    meta = horse.export(args.out, "homing", made, meta, cue[tr[0]], mu, sd)
    print("selected", meta["selected"], "patterns kept", meta["patterns_kept"])
    for part, rows in report.items():
        print(part)
        for key, row in rows.items():
            print("  %-9s" % key, " ".join(
                "%s=%s" % (k.replace(" ", "_"), round(v, 4) if isinstance(v, float) else v) for k, v in row.items()
            ))


if __name__ == "__main__":
    args = horse.options(__doc__, patterns=12, power=0.5, steps=8000)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)
