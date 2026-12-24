"""A conditional ParticleGAN over one tail beat of swimming fishes.

    PYTHONPATH=path/to/particlegan python -B training/gait/swim.py DATA OUT --split 0

DATA holds MidlinesAdj.csv and Megakine.csv of Di Santo et al., "Convergence of
undulatory swimming kinematics across a diversity of fishes" (PNAS 2021, data
CC0, https://doi.org/10.5061/dryad.bg79cnp9x). Each clip is one fish for about
one tail beat: its midline some ten times. The network is asked for a swimming
mode and a speed in body lengths a second and paints the sideways place of 25
points along the body over the beat, and how far the fish gets in it.

Species are split, never clips.
"""

import csv
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import torch

import fit

MODES = ("Anguilliform", "Sub-carangiform", "Carangiform", "Thunniform")
STEPS, POINTS = 16, 25
SOURCE = {
    "name": "Di Santo, Goerig, Wainwright, Akanyeti, Liao, Castro-Santos & Lauder, fish midline kinematics",
    "url": "https://doi.org/10.5061/dryad.bg79cnp9x",
    "licence": "CC0 1.0",
    "changes": "One beat per clip resampled to 16 phases and 25 points, the mean posture taken out, phase 0 at the "
    "tail tip's furthest reach to one side.",
}


def periodic(times, values, at):
    """Values (k x n) sampled at phases `times`, read at phases `at`, round the cycle."""
    keep = times < 0.999
    t, v = times[keep], values[keep]
    return np.stack([np.interp(at, t, v[:, j], period=1) for j in range(v.shape[1])], 1)


def load(data):
    measured = {r["clip_id"]: r for r in csv.DictReader(open(Path(data) / "Megakine.csv"))}
    clips = defaultdict(lambda: defaultdict(list))
    with open(Path(data) / "MidlinesAdj.csv") as f:
        for r in csv.DictReader(f):
            clips[r["clip_id"]][int(r["frame"])].append((int(r["location"]), float(r["X"]), float(r["Y"])))
    xs, mode, speed, species, lags = [], [], [], [], []
    body = np.linspace(0, 1, POINTS)
    for clip, frames in clips.items():
        m = measured.get(clip)
        if not m or m["UsBL"] in ("", "NA") or m["Swimmingmode"] not in MODES:
            continue
        beat = float(m["fps"]) / float(m["TBF"])
        order = sorted(frames)
        rows = []
        for k in order:
            p = np.array(sorted(frames[k]))
            rows.append(np.interp(body, (p[:, 0] - 1) / (p[:, 0].max() - 1), p[:, 2]))
        times = (np.array(order) - order[0]) / beat
        at = np.arange(STEPS) / STEPS
        y = periodic(times, np.array(rows), at)
        y -= y.mean(0)
        # phase 0 where the tail tip's first harmonic peaks
        wave = np.exp(-2j * np.pi * at) @ y
        start = (-np.angle(wave[-1]) / (2 * np.pi)) % 1
        y = periodic(at, y, (at + start) % 1)
        # how much later each point of the hind half peaks than the one before
        wave = np.exp(-2j * np.pi * at) @ y
        lag = np.angle(wave[POINTS // 2 : -1] * np.conj(wave[POINTS // 2 + 1 :])) / (2 * np.pi)
        lags.append(lag.sum())
        length = float(m["UsBL"]) / float(m["TBF"])
        xs.append(np.c_[y, np.full(STEPS, length)])
        mode.append(MODES.index(m["Swimmingmode"]))
        speed.append(float(m["UsBL"]))
        species.append(m["species"])
    lags = np.array(lags)
    print(len(xs), "clips,", len(set(species)), "species; wave runs head to tail in %.0f %%" % (100 * np.mean(lags > 0)))
    x = np.array(xs)[:, :, None, :].astype(np.float32)
    return x, np.array(mode), np.array(speed), np.array(species), lags


def waves(y):
    """Tail amplitude, and the lag (in beats) from mid body to tail tip."""
    at = np.arange(STEPS) / STEPS
    w = np.einsum("t,ntp->np", np.exp(-2j * np.pi * at), y[:, :, 0, :POINTS].astype(np.float64))
    lag = np.angle(w[:, POINTS // 2 : -1] * np.conj(w[:, POINTS // 2 + 1 :])).sum(1) / (2 * np.pi)
    return 2 * np.abs(w[:, -1]) / STEPS, lag


def floors(basis, x, mode, speed, train):
    def equation_maker():
        """A travelling sine whose reach grows along the body, one per mode."""
        fitted = {}
        at, s = np.arange(STEPS) / STEPS, np.linspace(0, 1, POINTS)
        for g in np.unique(mode[train]):
            rows = train[mode[train] == g]
            wave = np.einsum("t,ntp->np", np.exp(-2j * np.pi * at), x[rows, :, 0, :POINTS]) * 2 / STEPS
            reach = np.polyfit(s, np.abs(wave).mean(0), 2)
            turn = np.angle(wave[:, :-1] * np.conj(wave[:, 1:]))[:, POINTS // 4 :]
            slope = float(np.median(turn) * (POINTS - 1) / (2 * np.pi))
            a = np.c_[np.ones(len(rows)), speed[rows]]
            fitted[g] = (reach, slope, np.linalg.lstsq(a, x[rows, 0, 0, POINTS], rcond=None)[0])

        def make(index, seed):
            out = np.zeros((len(index), STEPS, 1, POINTS + 1), np.float32)
            for n, i in enumerate(index):
                reach, slope, coef = fitted[mode[i]]
                out[n, :, 0, :POINTS] = np.polyval(reach, s) * np.cos(2 * np.pi * (at[:, None] - slope * (s - 1)))
                out[n, :, 0, POINTS] = coef[0] + coef[1] * speed[i]
            return out

        return make

    return {
        "gaussian": fit.gaussian(basis, x, mode, speed, train),
        "equation": equation_maker(),
        "replay": fit.replay(x, mode, speed, train),
    }


def measures(make, index, x, unit, draws=24):
    real = x[index]
    made = np.stack([make(index, 100 + k) for k in range(draws)])
    flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(STEPS * (POINTS + 1))
    y, g = flat(real), flat(made)
    score = np.linalg.norm(g - y[None], axis=-1).mean() - 0.5 * np.linalg.norm(g[: draws // 2] - g[draws // 2 :], axis=-1).mean()
    mean = made.mean(0)
    amp, lag = waves(real)
    got_amp, got_lag = waves(made.reshape(-1, *made.shape[2:]))
    got_amp, got_lag = got_amp.reshape(draws, -1), got_lag.reshape(draws, -1)
    return {
        "score": float(score),
        "midline % of body": float(np.sqrt(((mean - real)[:, :, 0, :POINTS] ** 2).mean((1, 2))).mean() * 100),
        "tail amplitude %": float(np.median(np.abs(got_amp.mean(0) / amp - 1)) * 100),
        "wave lag beats": float(np.abs(got_lag.mean(0) - lag).mean()),
        "length %": float(np.median(np.abs(mean[:, 0, 0, POINTS] / real[:, 0, 0, POINTS] - 1)) * 100),
        "variety": float(made[..., :POINTS].std(0).mean() / max(real[..., :POINTS].std(0).mean(), 1e-9)),
        "wave head to tail %": float((got_lag > 0).mean() * 100),
    }


def train(args):
    x, mode, speed, species, lags = load(args.data)
    # a fifth of the species of each swimming mode to choose by, another never seen
    rng = np.random.default_rng(1000 + args.split)
    held, chosen = [], []
    for g in range(len(MODES)):
        who = np.unique(species[mode == g])
        rng.shuffle(who)
        n = max(1, len(who) // 5) if len(who) > 2 else 0  # a mode needs someone to train on
        held += list(who[:n])
        chosen += list(who[n : 2 * n])
    held, chosen = np.array(held), np.array(chosen)
    tr = np.flatnonzero(~np.isin(species, np.r_[held, chosen]))
    va = np.flatnonzero(np.isin(species, chosen))
    te = np.flatnonzero(np.isin(species, held))
    mu = np.r_[np.zeros(len(MODES)), speed[tr].mean()]
    sd = np.r_[np.ones(len(MODES)), speed[tr].std()]
    cue = np.c_[np.eye(len(MODES))[mode], speed]

    def score_of(make, basis):
        return measures(make, va, x, basis.unit, 12)["score"]

    made = fit.adversarial(args, x, mode, speed, tr, cue, mu, sd, score_of)
    basis = made["basis"]
    makers = {"network": made["make"], **floors(basis, x, mode, speed, tr)}
    report = {
        part: {key: measures(make, rows, x, basis.unit) for key, make in makers.items()}
        for part, rows in (("held out", te), ("validation", va))
    }
    amp, lag = waves(x[te])
    report["recording"] = {"wave head to tail %": float((lags > 0).mean() * 100)}
    speeds = {
        MODES[g]: [round(float(q), 3) for q in np.quantile(speed[tr][mode[tr] == g], [0.02, 0.5, 0.98])]
        for g in np.unique(mode[tr])
    }
    meta = {
        "split": args.split,
        "channels": ["y at %.3f of the body" % s for s in np.linspace(0, 1, POINTS)] + ["length per beat"],
        "cues": [*MODES, "speed body lengths/s"],
        "modes": list(MODES),
        "speeds": speeds,
        "strides": {MODES[g]: int((mode[tr] == g).sum()) for g in np.unique(mode[tr])},
        "species": {"held out": sorted(held.tolist()), "validation": sorted(chosen.tolist()), "train": len(set(species[tr]))},
        "sources": [SOURCE],
        "holdout": report,
    }
    meta = fit.export(args.out, "swim", made, meta, cue[tr[0]], mu, sd)
    print("split", args.split, "selected", meta["selected"], "kept", meta["patterns_kept"])
    print("best validation", min(s for _, s in meta["history"]))
    for part, rows in report.items():
        if part == "recording":
            print(part, rows)
            continue
        print(part)
        for key, row in rows.items():
            print("  %-9s" % key, " ".join("%s=%.3g" % (k.replace(" ", "_"), v) for k, v in row.items()))


if __name__ == "__main__":
    args = fit.options(__doc__, patterns=12, power=0.5, particles=512, pack=4)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)
