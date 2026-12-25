"""A conditional ParticleGAN over filmed bars of the waltz, exported as PGN6.

    python -B training/gait/waltz.py bars.npz OUT --residual 2            # particlegan on the path
    python -B training/gait/waltz.py bars.npz OUT --residual 2 --split 1  # to measure it only

The network is asked for one of four waltzes and for the first or second of two bars. It
paints that bar for both dancers: how the turn runs ahead of an even one or falls behind it, how far each sinks and
rises, and which way each leans. Only adversarial training moves it; the
machinery is fit.py's. Every fourth run of three bars is held out by --split 1
to 4; the weights that ship (--split 0) have seen all of them.
"""

import json
import math

import numpy as np
import torch

import fit

STEPS = 32
SOURCES = [
    {
        "name": "An American Ballroom Companion: Dance Instruction Manuals, ca. 1490-1920, video clips 47, 58, 62 and 76, "
        "Library of Congress, Music Division, 1998. Danced by Cheryl Stafford and Thomas Baird, reconstructed by "
        "Elizabeth Aldrich",
        "url": "https://www.loc.gov/collections/dance-instruction-manuals-from-1490-to-1920/",
        "licence": "Produced by the Library of Congress; its records say: No known restrictions on use or reproduction",
        "changes": "The joints of both dancers read off every frame by a pose network (waltz_track.py), then heading, "
        "rise and lean over each bar (waltz_bars.py). No picture is kept.",
    }
]


def load(path):
    d = np.load(path)
    x = d["x"][:, :, None, :].astype(np.float64)
    film, half = d["film"], d["cue"][:, 2]
    cue = np.c_[np.eye(len(d["styles"]))[film], 2 * half - 1]
    return x, film * 2 + half.astype(int), cue, d


def measures(make, index, x, cue, unit, draws=16):
    real = x[index]
    made = np.stack([make(index, 100 + k) for k in range(draws)])
    flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(STEPS * len(unit))
    g, y = flat(made), flat(real)
    near = np.linalg.norm(g - y[None], axis=-1).mean()
    among = np.linalg.norm(g[: draws // 2] - g[draws // 2 :], axis=-1).mean()
    m, r = made.mean(0)[:, :, 0], real[:, :, 0]
    rms = lambda v: float(np.sqrt(np.mean(np.square(v))))
    swing = lambda v: np.ptp(v[..., 1:3], axis=-2).mean()
    return {
        "score": float(near - 0.5 * among),
        "rise cm": 100 * rms(m[..., 1:3] - r[..., 1:3]),
        "lean cm": 100 * rms(m[..., 3:] - r[..., 3:]),
        "turn deg": math.degrees(rms(m[..., 0] - r[..., 0])),
        # one bar against another of the same cue, and how far a bar rises
        "spread": float((made.std(0) / unit).mean()),
        "swing cm": float(100 * swing(made[:, :, :, 0])),
        "swing recorded cm": float(100 * swing(r)),
    }


def gaussian(basis, x, cue, group, tr):
    """A mean for each film, one step from half to half, and one covariance."""
    codes = basis.project(x).astype(np.float64)
    a = np.c_[cue[:, :4], cue[:, :4] * cue[:, 4:]]
    beta = np.linalg.solve(a[tr].T @ a[tr] + 1e-3 * np.eye(a.shape[1]), a[tr].T @ codes[tr])
    value, vector = np.linalg.eigh(np.cov((codes[tr] - a[tr] @ beta).T))
    root = vector * np.sqrt(np.maximum(value, 0))

    def make(index, seed):
        noise = np.random.default_rng([seed, 1]).standard_normal((len(index), basis.m))
        return basis.decode((a[index] @ beta + noise @ root.T).astype(np.float32))

    return make


def replay(x, group, tr):
    def make(index, seed):
        rng = np.random.default_rng([seed, 2])
        return x[[rng.choice(tr[group[tr] == group[i]]) for i in index]]

    return make


def equation(x, film, tr):
    """What one would write: up and down once a bar on a cosine, a constant lean
    and an even turn, its sizes fitted to the training bars of each film."""
    p = 2 * np.pi * np.arange(STEPS) / STEPS
    a = np.c_[np.ones(STEPS), -np.cos(p)]
    y = {}
    for f in np.unique(film):
        m = x[tr[film[tr] == f]].mean(0)[:, 0]
        out = np.repeat(m.mean(0)[None], STEPS, 0)
        out[:, 0] = 0
        out[:, 1:3] = a @ np.linalg.lstsq(a, m[:, 1:3], rcond=None)[0]
        y[f] = out[:, None]
    return lambda index, seed: np.stack([y[film[i]] for i in index])


def crossed(x, film, group, tr):
    """More examples than so few bars give: how a recorded bar departs from the
    others of its film, about the mean bar of each other film. The two dancers are
    the same in all four. For training only, never held out against anything."""
    mean = {g: x[tr[group[tr] == g]].mean(0) for g in np.unique(group[tr])}
    of, to = zip(*[(i, g) for i in tr for g in mean if g % 2 == group[i] % 2 and g != group[i]])
    return np.stack([x[i] - mean[group[i]] + mean[g] for i, g in zip(of, to)]), np.array(to)


def train(args):
    x, group, cue, d = load(args.data)
    film, runs = d["film"], d["bar"] // 3 + d["film"]
    held = np.flatnonzero(runs % 4 == args.split - 1) if args.split else np.arange(len(x))
    tr = np.setdiff1d(np.arange(len(x)), held) if args.split else held
    mu, sd = np.zeros(cue.shape[1]), np.ones(cue.shape[1])
    unit = np.array([x[tr][..., 0].std()] + [x[tr][..., 1:3].std()] * 2 + [(x[tr][..., 3:] - x[tr][..., 3:].mean((0, 1, 2))).std()] * 4)

    # (the step is chosen on the bars trained on: there are none to spare)
    def score_of(make, basis):
        return measures(make, tr, x, cue, unit, 8)["score"]

    more, its = crossed(x, film, group, tr)
    every = np.r_[tr, np.arange(len(more)) + len(x)]
    kinds = np.r_[group, its]
    cues = np.r_[cue, [cue[group == g][0] for g in its]]
    # patterns, critic and network see both; a step is judged on recorded bars alone
    made = fit.adversarial(args, np.r_[x, more], kinds, kinds, every, cues, mu, sd, score_of, pool=len(every))
    basis = made["basis"]
    makers = {
        "network": made["make"],
        "gaussian": gaussian(basis, x, cue, group, tr),
        "replay": replay(x, group, tr),
        "equation": equation(x, film, tr),
    }
    report = {name: measures(make, held, x, cue, unit) for name, make in makers.items()}
    for name, row in report.items():
        print("  %-9s" % name, " ".join("%s=%.3g" % (k.replace(" ", "_"), v) for k, v in row.items()))
    print("selected", made["record"]["selected"], "kept", made["record"]["patterns_kept"], len(tr), "of", len(x), "bars")
    if args.split:
        args.out.mkdir(parents=True, exist_ok=True)
        (args.out / ("split%d.json" % args.split)).write_text(json.dumps(report))
        return
    rates = [round(float(np.median(d["cue"][film == f, 1])), 3) for f in range(len(d["styles"]))]
    turns = [round(float(np.median(d["cue"][film == f, 0])), 2) for f in range(len(d["styles"]))]
    meta = {
        "channels": [str(c) for c in d["channels"]],
        "cues": [*map(str, d["styles"]), "half"],
        "styles": {str(s): {"bars a second": rates[k], "turn": turns[k], "bars": int((film == k).sum())} for k, s in enumerate(d["styles"])},
        # hips to shoulders, meters, and how the two hold themselves on average
        "trunk": 0.5,
        "posture": {who: {"on": round(float(x[..., k].mean()), 4), "out": round(float(x[..., k + 1].mean()), 4)} for who, k in (("he", 3), ("she", 5))},
        "sources": SOURCES,
        "seen": report,
    }
    splits = [json.loads(p.read_text()) for p in sorted(args.data.parent.glob("held/split?.json"))]
    if splits:
        meta["holdout"] = {n: {k: round(float(np.mean([s[n][k] for s in splits])), 4) for k in splits[0][n]} for n in splits[0]}
    fit.export(args.out, "waltz", made, meta, cue[tr[0]], mu, sd)


if __name__ == "__main__":
    args = fit.options(__doc__, patterns=12, power=0.5, steps=5000, width=64, z=8, particles=512)
    torch.set_num_threads(1)
    train(args)
