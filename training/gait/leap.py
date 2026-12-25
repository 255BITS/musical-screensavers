"""A conditional ParticleGAN over whole recorded leaps, exported as PGN6.

    python -B training/gait/leap.py - OUT --residual 3 --seed 2    # all recordings
    python -B training/gait/leap.py - OUT --residual 3 --seed 2 --without 642

(particlegan on the path; the recordings are read by leaps.py from the marks in
the repository, so the DATA argument is not used.) The network is asked for the
animal and the length and height of the leap over the height of the withers, and
paints one leap over its own progress. Only adversarial training moves it; the
machinery is fit.py's.

There are six recordings. The network remembers them: with one animal's one
or two leaps a cue says which recording is meant, not how a leap changes with
its size. Holding one of the three horse jumps out measures how little it knows
of a jump it has not seen.
"""

import json
import math
from pathlib import Path

import numpy as np
import torch

import fit
import leaps

COPIES = 48
WIDTH = len(leaps.CHANNELS)
HEIGHT = 1.6  # meters at the withers, to say errors in centimeters
JUMPING = ("639", "640", "642")

SOURCES = [
    {
        "name": "Eadweard Muybridge, Animal Locomotion (1887), plates 639, 640, 642 (horses over a hurdle), "
        "691 (deer jumping) and 720 (a cat running), scans of Wellcome Collection",
        "url": "https://wellcomecollection.org/works/z7vrdwvh",
        "more": ["https://wellcomecollection.org/works/" + w for w in ("dum2zysp", "djrxq89p", "s6eapwr2", "prqxj7y6")],
        "licence": "Public Domain Mark",
        "changes": "Points marked by eye on each frame (training/gait/leap_marks.py), resampled over the progress of "
        "the leap; points moved a few pixels at random for copies. The fawn of 691 is given the descent of the "
        "horse of 642. Heights of withers are estimated.",
    },
    {
        "name": "Eadweard Muybridge, Animal Locomotion (1887), plate 709 (hound), scan of Wellcome Collection",
        "url": "https://wellcomecollection.org/works/kskuxjd5",
        "licence": "Public Domain Mark",
        "changes": "The gallop stride of the stride network (animals.py), read from the hind feet down to the "
        "forefeet down.",
    },
]
STANDINS = {"fox": "cat", "tiger": "cat", "stag": "deer"}


def rows_of(seed, copies):
    rng = np.random.default_rng(seed)
    out = leaps.recordings()
    for _ in range(copies - 1):
        out += leaps.recordings(rng)
    return out


def table(rows, names):
    """Examples, their animal, their cue; the cue of a recording is that of its
    unjittered reading, so copies are asked for alike."""
    clean = {r["plate"]: r for r in rows[: len(names)]}
    x = np.stack([r["x"] for r in rows])[:, :, None, :].astype(np.float32)
    animal = np.array([leaps.ANIMALS.index(r["animal"]) for r in rows])
    size = np.array([[clean[r["plate"]]["length"], clean[r["plate"]]["height"]] for r in rows])
    cue = np.c_[np.eye(len(leaps.ANIMALS))[animal], size]
    return x, animal, size, cue


# --- floors ------------------------------------------------------------------


def gaussian(basis, x, cue, train):
    """A mean linear in the cue and one covariance round it."""
    codes = basis.project(x[train]).astype(np.float64)
    a = np.c_[np.ones(len(train)), cue[train]]
    beta = np.linalg.lstsq(a, codes, rcond=1e-6)[0]
    rest = codes - a @ beta
    value, vector = np.linalg.eigh(rest.T @ rest / max(1, len(train) - 1))
    root = vector * np.sqrt(np.maximum(value, 0))

    def make(want, seed):
        rng = np.random.default_rng([seed, 1])
        mean = np.c_[np.ones(len(want)), want] @ beta
        return basis.decode(mean + rng.standard_normal((len(want), basis.m)) @ root.T)

    return make


def replay(x, cue, train):
    """The training leap with the nearest cue."""

    def make(want, seed):
        rng = np.random.default_rng([seed, 3])
        out = []
        for c in want:
            d = np.linalg.norm(cue[train] - c, axis=1)
            out.append(x[rng.choice(train[d < d.min() + 1e-6])])
        return np.stack(out)

    return make


def equation(x, cue, train):
    """A leap as one would write it: a parabola over the flight, legs folded by a
    sine, the trunk tipped up and then down. Its four sizes are fitted."""
    p = leaps.AT
    s = np.clip((p - 0.25) / 0.5, 0, 1)
    mine = x[train, :, 0]
    fold = float(mine[:, 8:24, 1:16:4].mean())  # how high paws are in flight
    pitch = float(mine[:, :, 18].max(1).mean() - mine[:, :, 18].min(1).mean()) / 2

    def make(want, seed):
        out = np.zeros((len(want), leaps.N, 1, WIDTH), np.float32)
        for n, c in enumerate(want):
            length, height = c[-2:]
            y = out[n, :, 0]
            air = (p > 0.25) & (p < 0.75)
            y[:, 16] = y[:, 17] = height * 4 * s * (1 - s)
            y[:, 18] = y[:, 19] = pitch * np.cos(np.pi * p) * np.sin(np.pi * p) * 2
            total = length * 2.5
            y[:, 20], y[:, 21] = p, total
            for leg in range(4):
                y[:, 4 * leg + 1] = np.where(air, (fold + height) * np.sin(np.pi * s), 0)
                y[:, 4 * leg + 2] = np.where(leg % 2, 1, -1) * np.sin(np.pi * s)
                y[:, 4 * leg + 3] = y[:, 4 * leg + 2]
                y[:, 24 + leg] = ~air
            y[:, 22], y[:, 23] = 0.5, 0.4
        return out

    return make


# --- measures ----------------------------------------------------------------


def measures(make, want, real, unit, draws=24):
    """Against one recording asked for by its cue."""
    made = np.stack([make(want[None], 100 + k)[0] for k in range(draws)])
    flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(leaps.N * WIDTH)
    g, y = flat(made), flat(real)
    near = np.linalg.norm(g - y, axis=-1).mean()
    among = np.linalg.norm(g[: draws // 2] - g[draws // 2 :], axis=-1).mean()
    mean, real = made.mean(0)[:, 0], real[:, 0]
    rmse = lambda c: float(np.sqrt(((mean[:, c] - real[:, c]) ** 2).mean()))
    paws = [4 * leg for leg in range(4)]
    return {
        "score": float(near - 0.5 * among),
        "paw x cm": rmse(paws) * HEIGHT * 100,
        "paw y cm": rmse([c + 1 for c in paws]) * HEIGHT * 100,
        "cannon deg": math.degrees(rmse([c + 2 for c in paws])),
        "trunk rise cm": rmse([16, 17]) * HEIGHT * 100,
        "pitch deg": math.degrees(rmse([18])),
        "travel %": rmse([20]) * 100,
        "contact %": float(((mean[:, 24:] > 0.5) == (real[:, 24:] > 0.5)).mean() * 100),
    }


def train(args):
    names = [r["plate"] for r in leaps.recordings()]
    rows = rows_of(1, COPIES)
    other = rows_of(2, 6)[len(names) :]  # other readings of the same leaps, to choose a step by
    x, animal, size, cue = table(rows, names)
    tr = np.array([i for i, r in enumerate(rows) if r["plate"] != args.without])
    ox = np.stack([r["x"] for r in other])[:, :, None, :].astype(np.float32)
    ocue = np.array([cue[names.index(r["plate"])] for r in other])
    keep = [i for i, r in enumerate(other) if r["plate"] != args.without]
    mu = np.r_[np.zeros(len(leaps.ANIMALS)), size[tr].mean(0)]
    sd = np.r_[np.ones(len(leaps.ANIMALS)), size[tr].std(0)]
    unit = np.maximum(x[tr, :, 0].std((0, 1)), 0.05)

    def score_of(make, basis):
        # one number for all recordings it was trained on
        index = np.array([names.index(other[i]["plate"]) for i in keep])
        made = np.stack([make(index, 100 + k) for k in range(8)])
        flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(leaps.N * WIDTH)
        g, y = flat(made), flat(ox[keep])
        return float(np.linalg.norm(g - y[None], axis=-1).mean() - 0.5 * np.linalg.norm(g[:4] - g[4:], axis=-1).mean())

    # Every recording counts alike, and only copies of it are one cue: two horse
    # jumps of nearly the same size were blurred into one otherwise.
    which = np.array([names.index(r["plate"]) for r in rows])
    made = fit.adversarial(args, x, which, which.astype(float), tr, cue, mu, sd, score_of)

    basis = made["basis"]
    with torch.no_grad():
        table_ = made["weights"][0]

    def network(want, seed):
        g = torch.Generator().manual_seed(7919 * seed + 17)
        i, j = torch.randint(len(table_), (2, len(want)), generator=g)
        z = (1 - fit.BLEND) * table_[i] + fit.BLEND * table_[j]
        c = torch.from_numpy(((want - mu) / sd).astype(np.float32))
        with torch.no_grad():
            return basis.decode(made["net"](torch.cat((z, c), 1)).numpy())

    makers = {
        "network": network,
        "gaussian": gaussian(basis, x, cue, tr),
        "replay": replay(x, cue, tr),
        "equation": equation(x, cue, tr),
    }
    report = {}
    for i, name in enumerate(names):
        part = "held out " + name if name == args.without else "remembered " + name
        report[part] = {key: measures(make, cue[i], x[i], unit) for key, make in makers.items()}

    animals = {}
    clean = rows[: len(names)]
    for a in leaps.ANIMALS:
        mine = [r for r in clean if r["animal"] == a]
        bones = np.median([r["bones"] for r in mine], 0)
        animals[a] = {
            "recordings": [
                {"plate": r["plate"], "kind": r["kind"], "length": round(r["length"], 3), "height": round(r["height"], 3)}
                for r in mine
            ],
            "length": [round(min(r["length"] for r in mine), 3), round(max(r["length"] for r in mine), 3)],
            "height": [round(min(r["height"] for r in mine), 3), round(max(r["height"] for r in mine), 3)],
            "bones": {
                side: dict(zip(("cannon", "pastern", "flat"), (round(float(q), 3) for q in bones[k])))
                for k, side in enumerate(("hind", "fore"))
            },
        }
    meta = {
        "without": args.without,
        "channels": leaps.CHANNELS,
        "cues": [*leaps.ANIMALS, "flight length / withers height", "trunk rise / withers height"],
        "events": {"takeoff": 0.25, "apex": 0.5, "touchdown": 0.75},
        "animals": animals,
        "standins": STANDINS,
        "sources": SOURCES,
        "holdout": report,
    }
    meta = fit.export(args.out, "leap", made, meta, cue[0], mu, sd)
    for part, floors in meta["holdout"].items():
        print(part)
        for key, row in floors.items():
            print("  %-9s" % key, " ".join("%s=%.3g" % (k.replace(" ", "_"), v) for k, v in row.items()))
    print("selected", meta["selected"], "kept", meta["patterns_kept"], "particlegan", json.dumps(meta["particlegan"]))


if __name__ == "__main__":
    args = fit.options(__doc__, patterns=12, power=0.5, steps=16000, width=96, z=8, particles=512)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)
