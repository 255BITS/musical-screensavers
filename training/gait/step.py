"""A conditional ParticleGAN over single recorded steps, exported as PGN6.

    python -I -B training/gait/steps.py 100STYLE.zip steps.npz
    python -B training/gait/step.py steps.npz OUT --residual 2   # particlegan on the path

The network is asked for a way of walking, how the body moves and turns during
one step, and where the two feet are now; it paints the step over the ground
covered, down to where the swinging foot lands. Only adversarial training moves
it; the machinery is fit.py's. Two takes of hands-held-back and arms-folded
walking are never trained on; they count as plain walking and measure it.
"""

import json
import math

import numpy as np
import torch

import fit
import steps

WIDTH = len(steps.CHANNELS)
LEG = 87.0  # the performer's thigh and shin, cm: to say errors in centimeters
NUMBERS = ["move x", "move z", "turn", "stance x", "stance z", "swing x", "swing z"]

SOURCES = [
    {
        "name": "100STYLE locomotion dataset (Ian Mason, Sebastian Starke, Taku Komura, 2022)",
        "url": "https://doi.org/10.5281/zenodo.8127870",
        "licence": "CC BY 4.0",
        "changes": "Single steps cut out of walking takes of 16 styles by foot contact, turned into the frame of the "
        "body as the step begins, mirrored to one swinging side, resampled over the ground covered, and only the "
        "feet and hips kept (training/gait/steps.py).",
    }
]


def load(path):
    d = np.load(path)
    x = d["x"][:, :, None, :]
    style, take = d["style"], d["take"]
    cue = np.c_[np.eye(len(d["styles"]))[style], d["cue"]]
    held = np.flatnonzero(np.isin(take, steps.UNSEEN))
    rest = np.flatnonzero(~np.isin(take, steps.UNSEEN))
    # every twentieth run of 40 steps chooses the training step and is not trained on
    va = rest[(np.arange(len(rest)) // 40) % 20 == 7]
    tr = np.setdiff1d(rest, va)
    return x, style, cue, tr, va, held, d


# --- the step as a scene would see it ----------------------------------------


def feet(x, cue):
    """Where the swinging foot's middle is along the step, and where it lands, in
    the frame of the body as the step began (forward, right), leg lengths."""
    y = x[..., 0, :]
    move, turn, a = cue[..., -7:-5], cue[..., -5], cue[..., -2:]
    land = y[..., 14:16].mean(-2)
    c, s = np.cos(turn), np.sin(turn)
    end = move + np.stack((land[..., 0] * c + land[..., 1] * s, -land[..., 0] * s + land[..., 1] * c), -1)
    line = end - a
    unit = line / np.maximum(np.linalg.norm(line, axis=-1, keepdims=True), 1e-6)
    side = np.stack((-unit[..., 1], unit[..., 0]), -1)  # right of the line, in (forward, right)
    path = a[..., None, :] + y[..., 0:1] * line[..., None, :] + y[..., 1:2] * side[..., None, :]
    return path, end


def measures(make, index, x, cue, draws=16):
    """Against the recorded step of each cue."""
    real, c = x[index], cue[index]
    made = np.stack([make(index, 100 + k) for k in range(draws)])
    unit = np.maximum(x.reshape(-1, WIDTH).std(0), 0.02)
    flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(steps.N * WIDTH)
    g, y = flat(made), flat(real)
    near = np.linalg.norm(g - y[None], axis=-1).mean()
    among = np.linalg.norm(g[: draws // 2] - g[draws // 2 :], axis=-1).mean()
    mean = made.mean(0)
    path, end = feet(mean, c)
    real_path, real_end = feet(real, c)
    m, r = mean[:, :, 0], real[:, :, 0]
    rms = lambda v: float(np.sqrt(np.mean(np.square(v))))
    return {
        "score": float(near - 0.5 * among),
        "swing foot cm": rms(np.linalg.norm(path - real_path, axis=-1)) * LEG,
        "landing cm": rms(np.linalg.norm(end - real_end, axis=-1)) * LEG,
        "ankle height cm": rms(m[:, :, [2, 5]] - r[:, :, [2, 5]]) * LEG,
        "foot pitch deg": math.degrees(rms(m[:, :, [3, 6]] - r[:, :, [3, 6]])),
        "foot heading deg": math.degrees(rms(m[:, :, [4, 7]] - r[:, :, [4, 7]])),
        "hips cm": rms(m[:, :, 8:11] - r[:, :, 8:11]) * LEG,
        "foot up %": float(((m[:, :, 16] > 0.5) == (r[:, :, 16] > 0.5)).mean() * 100),
    }


# --- floors ------------------------------------------------------------------


def gaussian(basis, x, cue, tr):
    """For each style, a mean linear in the cue and one covariance round it."""
    codes = basis.project(x).astype(np.float64)
    style = cue[:, :-7].argmax(1)
    parts = {}
    for k in np.unique(style[tr]):
        rows = tr[style[tr] == k]
        a = np.c_[np.ones(len(rows)), cue[rows, -7:]]
        beta = np.linalg.lstsq(a, codes[rows], rcond=1e-8)[0]
        value, vector = np.linalg.eigh(np.cov((codes[rows] - a @ beta).T))
        parts[k] = beta, vector * np.sqrt(np.maximum(value, 0))

    def make(index, seed):
        rng = np.random.default_rng([seed, 1])
        noise = rng.standard_normal((len(index), basis.m))
        out = np.stack([np.r_[1, cue[i, -7:]] @ parts[style[i]][0] + parts[style[i]][1] @ n for i, n in zip(index, noise)])
        return basis.decode(out)

    return make


def replay(x, cue, tr, scale):
    """The recorded training step of the same style with the nearest cue."""
    pick = {}

    def make(index, seed):
        for i in index:
            if i not in pick:
                rows = tr[(cue[tr, :-7] == cue[i, :-7]).all(1)]
                pick[i] = rows[np.argmin((((cue[rows, -7:] - cue[i, -7:]) / scale) ** 2).sum(1))]
        return x[[pick[i] for i in index]]

    return make


def equation(x, tr):
    """A step as one would write it: the foot eased from a to b and lifted on a
    sine, the hips level. Its sizes are fitted to the training steps."""
    mine = x[tr, :, 0].astype(np.float64)
    flat = float(np.median(mine[:, 0, 5]))
    lift = float(np.median(mine[:, :, 2].max(1))) - flat
    pitch = float(np.median(mine[:, 0, 6]))
    p = np.linspace(0, 1, steps.N)
    s = np.clip((p - 0.2) / 0.75, 0, 1)
    y = np.zeros((steps.N, 1, WIDTH), np.float32)
    y[:, 0, 0] = s * s * (3 - 2 * s)
    y[:, 0, 2] = flat + lift * np.sin(np.pi * s)
    y[:, 0, 5] = flat
    y[:, 0, 3] = y[:, 0, 6] = pitch
    y[:, 0, 10] = np.median(mine[:, :, 10])
    y[:, 0, 12] = np.median(mine[:, :, 12])
    y[:, 0, 14:16] = np.median(mine[:, 0, 14:16], 0)
    y[:, 0, 16] = (s > 0) & (s < 1)

    def make(index, seed):
        return np.repeat(y[None], len(index), 0)

    return make


# --- training ----------------------------------------------------------------


def train(args):
    x, style, cue, tr, va, held, d = load(args.data)
    k = len(d["styles"])
    number = cue[tr, k:]
    mu = np.r_[np.zeros(k), number.mean(0)]
    sd = np.r_[np.ones(k), np.maximum(number.std(0), 0.05)]
    scaled = (cue - mu) / sd
    near = {}
    for g in np.unique(style[tr]):
        rows = tr[style[tr] == g]
        v = scaled[rows, k:]
        distance = (v**2).sum(1)[:, None] - 2 * v @ v.T + (v**2).sum(1)[None]
        for i, order in zip(rows, np.argsort(distance, 1, kind="stable")[:, :32]):
            near[i] = rows[order]
    unit = np.maximum(x[tr].reshape(-1, WIDTH).std(0), 0.02)
    sample = va[:: max(1, len(va) // 200)]

    def score_of(make, basis):
        made = np.stack([make(sample, 100 + n) for n in range(4)])
        flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(steps.N * WIDTH)
        g, y = flat(made), flat(x[sample])
        return float(np.linalg.norm(g - y[None], axis=-1).mean() - 0.5 * np.linalg.norm(g[:2] - g[2:], axis=-1).mean())

    made = fit.adversarial(args, x, style, cue[:, k], tr, cue, mu, sd, score_of, near=near)
    basis = made["basis"]
    makers = {
        "network": made["make"],
        "gaussian": gaussian(basis, x, cue, tr),
        "replay": replay(x, cue, tr, sd[k:]),
        "equation": equation(x, tr),
    }
    report = {
        "steps trained on": int(len(tr)),
        "unseen takes": {name: measures(make, held, x, cue) for name, make in makers.items()},
        "unused runs": {name: measures(make, va, x, cue) for name, make in makers.items()},
    }
    # how much floor a step covers: going ahead or back, sideways and turning
    move, turn = cue[:, k : k + 2], steps.TURN * np.abs(cue[:, k + 2])
    span = np.linalg.norm(move, axis=1) + turn
    most = np.argmax(np.c_[np.abs(move), turn], 1)
    body = dict(zip(("hip", "thigh", "shin", "foot", "toe"), (round(float(v), 4) for v in d["body"])))
    body["toe"] = round(math.radians(body["toe"]), 4)
    meta = {
        "channels": steps.CHANNELS,
        "cues": [*map(str, d["styles"]), *NUMBERS],
        "styles": {
            str(name): {
                "span": [round(float(np.median(span[tr][(style[tr] == i) & (most[tr] == w)])), 3) for w in range(3)],
                "takes": steps.STYLES[str(name)],
            }
            for i, name in enumerate(d["styles"])
        },
        "unseen": list(steps.UNSEEN),
        "turn": steps.TURN,
        "range": [np.percentile(number, q, 0).round(3).tolist() for q in (1, 99)],
        "body": body,
        "sources": SOURCES,
        "holdout": report,
    }
    meta = fit.export(args.out, "step", made, meta, cue[tr[0]], mu, sd)
    for part, floors in report.items():
        print(part)
        if isinstance(floors, dict):
            for name, row in floors.items():
                print("  %-9s" % name, " ".join("%s=%.3g" % (n.replace(" ", "_"), v) for n, v in row.items()))
    print("selected", meta["selected"], "kept", meta["patterns_kept"], "styles", json.dumps(meta["styles"]))


if __name__ == "__main__":
    args = fit.options(__doc__, patterns=40, power=0.3, steps=48000, width=128, z=16, particles=1024)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)
