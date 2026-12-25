"""Conditional ParticleGANs over closed cycles of sea animals.

    PYTHONPATH=path/to/particlegan python -B training/gait/sea/fit.py CREATURE WORK OUT

WORK/CREATURE_cycles.npz comes from cycles.py. Animals are split, never
cycles: each is left out once and the network fitted to the rest is compared on
it with a conditional Gaussian, an equation and replay. The file that ships is
then fitted to all of them. The step that is kept is chosen on training cycles
only.
"""

import math
import sys
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fit  # noqa: E402
from sources import CREATURES  # noqa: E402

STEPS = 32


def read(work, creature):
    z = np.load(Path(work) / f"{creature}_cycles.npz")
    spec = CREATURES[creature]
    cue = z["cue"].astype(np.float64)
    # only what the scene can sensibly ask for: a cue no two cycles share would
    # let a network of so few cycles just look each one up
    cue = cue[:, spec["use"]] if spec["use"] else np.ones((len(cue), 1))
    group = z["cue"][:, 0].astype(int) if spec["grouped"] else np.zeros(len(cue), int)
    rest = {k[5:]: z[k].round(5).tolist() for k in z.files if k.startswith("rest ")}
    return z["x"].astype(np.float32), cue, group, z["who"].astype(str), [str(c) for c in z["channels"]], rest


def equation(x, group, tr):
    """What one would write: every quantity its mean and one sine a cycle."""
    t = 2 * np.pi * np.arange(STEPS) / STEPS
    a = np.stack((np.ones(STEPS), np.cos(t), np.sin(t)), 1)
    models = {}
    for g in np.unique(group[tr]):
        mean = x[tr[group[tr] == g], :, 0].mean(0)
        models[g] = a @ np.linalg.lstsq(a, mean, rcond=None)[0]

    def make(index, seed):
        return np.stack([models[group[i]] for i in index])[:, :, None].astype(np.float32)

    return make


def any_of(x, group, tr):
    """A recorded training cycle of the same kind, whichever."""

    def make(index, seed):
        rng = np.random.default_rng([seed, 3])
        return np.stack([x[rng.choice(tr[group[tr] == group[i]])] for i in index])

    return make


def measures(make, rows, x, unit, draws=24):
    real = x[rows]
    made = np.stack([make(rows, 100 + k) for k in range(draws)])
    flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(x.shape[1] * x.shape[3])
    y, g = flat(real), flat(made)
    near = np.linalg.norm(g - y[None], axis=-1).mean()
    among = np.linalg.norm(g[: draws // 2] - g[draws // 2 :], axis=-1).mean()
    mean = made.mean(0)
    moving = lambda v: (v - v.mean(-3, keepdims=True))
    return {
        "score": float(near - 0.5 * among),
        "rmse in spreads": float(np.sqrt((((mean - real) / unit) ** 2).mean((1, 2, 3))).mean()),
        "travel %": float(np.median(np.abs(moving(made).std(-3).mean((0, -1, -2)) / moving(real).std(-3).mean((-1, -2)) - 1)) * 100),
        "variety": float(made.std(0).mean() / max(real.std(0).mean(), 1e-9)),
    }


def one(args, x, cue, group, tr, spec):
    mu = cue[tr].mean(0)
    sd = np.maximum(cue[tr].std(0), 1e-3)
    if spec["grouped"]:
        mu[0], sd[0] = 0, 1
    scaled = (cue - mu) / sd

    def score_of(make, basis):
        return measures(make, tr, x, basis.unit, 12)["score"]

    # with no number to be near in, every cycle of the kind stands for the cue
    pool = None if spec["speed"] else len(x)
    made = fit.adversarial(args, x, group, scaled[:, -1], tr, cue, mu, sd, score_of, pool=pool)
    return made, mu, sd


def main():
    creature = sys.argv.pop(1)
    only = "--folds-only" in sys.argv  # to compare training settings
    if only:
        sys.argv.remove("--folds-only")
    spec = CREATURES[creature]
    base = dict(steps=4000, width=64, particles=256, critic=128, patterns=12)
    # each creature's own settings were picked among a few by these comparisons
    args = fit.options(__doc__, **{**base, **{k: v for k, v in spec.get("options", {}).items() if k != "residual"}})
    if "--residual" not in sys.argv:
        args.residual = spec.get("options", {}).get("residual", args.residual)
    torch.set_num_threads(1)
    x, cue, group, who, channels, rest = read(args.data, creature)
    animals = sorted(set(who))
    folds = {}
    for left in animals if len(animals) > 1 else []:
        tr, te = np.flatnonzero(who != left), np.flatnonzero(who == left)
        if not set(group[te]) <= set(group[tr]):
            continue
        made, _, _ = one(args, x, cue, group, tr, spec)
        basis = made["basis"]
        speed = cue[:, -1]
        makers = {
            "network": made["make"],
            "gaussian": fit.gaussian(basis, x, group, speed, tr),
            "equation": equation(x, group, tr),
            "replay": fit.replay(x, group, speed, tr) if spec["speed"] else any_of(x, group, tr),
        }
        folds[left] = {key: measures(make, te, x, basis.unit) for key, make in makers.items()}
        folds[left]["cycles"] = int(len(te))
        print("left out", left, {k: round(v["score"], 3) for k, v in folds[left].items() if k != "cycles"}, flush=True)
    if only:
        for key in ("network", "gaussian", "equation", "replay"):
            print(key, round(float(np.mean([f[key]["score"] for f in folds.values()])), 4), "mean score", flush=True)
        return
    everyone = np.arange(len(x))
    made, mu, sd = one(args, x, cue, group, everyone, spec)
    basis = made["basis"]
    mean = {}
    if folds:
        for key in ("network", "gaussian", "equation", "replay"):
            mean[key] = {
                m: round(float(np.mean([f[key][m] for f in folds.values()])), 4) for m in folds[next(iter(folds))][key]
            }
    fitted = measures(made["make"], everyone, x, basis.unit)
    meta = {
        "channels": channels,
        "rest": rest,
        "cues": spec["cues"],
        "animals": {a: int((who == a).sum()) for a in animals},
        "cue range": [np.quantile(cue, q, 0).round(4).tolist() for q in (0.05, 0.5, 0.95)],
        "sources": spec["sources"],
        "holdout": {"each animal left out, mean": mean, "by animal": folds, "fit to all": fitted},
    }
    if spec["grouped"]:
        meta["cue range by group"] = {
            str(g): [np.quantile(cue[group == g], q, 0).round(4).tolist() for q in (0.05, 0.5, 0.95)]
            for g in np.unique(group)
        }
    meta = fit.export(args.out, creature, made, meta, cue[0], mu, sd)
    print(creature, "selected", meta["selected"], "kept", meta["patterns_kept"], "bytes", (args.out / f"{creature}.pgn").stat().st_size)
    print("fit to all", {k: round(v, 3) for k, v in fitted.items()})
    for key, row in mean.items():
        print("  %-9s" % key, row)


if __name__ == "__main__":
    main()
