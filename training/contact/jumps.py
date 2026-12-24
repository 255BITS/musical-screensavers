"""Recorded jumps for models/contact/land and launch: data, floors, readings.

Every row is one jump of one person. Heights are relative to the person's own
standing and divided by the standing height of the head marker (the "size");
speeds are v / sqrt(g size). Time stays in seconds: the people are nearly one
size, so contact.js scales time by sqrt(size / g) against `size_m` in the .json.

  land    cue [touchdown speed]     pelvis, head, wrist, toe over 1.6 s from the toes meeting the floor
  launch  cue [height asked for]    the same four over the 1.0 s before the toes leave it

The wrist is the mean of both, so are the toes. Nothing is mirrored or made up:
a take that ends early holds its last measured value.
"""

from dataclasses import dataclass
from pathlib import Path

import numpy as np

G = 9.81
STEPS = 48
SPAN = {"land": (0.0, 1.6), "launch": (-1.0, 0.0)}
CHANNELS = ["pelvis height (sizes)", "head height (sizes)", "wrist height (sizes)", "toe height (sizes)"]
CUES = {"land": ["touchdown speed, downward, v / sqrt(g size)"], "launch": ["height asked for: pelvis peak above standing (sizes)"]}
SOURCE = {
    "name": "Calisti, Mohr and Federolf, countermovement jumps with markers (246 jumps used, 43 people)",
    "url": "https://figshare.com/articles/dataset/28890545",
    "licence": "CC BY 4.0 (the rights entry figshare registered for DOI 10.6084/m9.figshare.28890545.v1 at "
    "DataCite, read 2026-12-23; also stated in https://pmc.ncbi.nlm.nih.gov/articles/PMC12528683/)",
}
NOTES = {
    "land": [
        "Two-legged laboratory landings, hands on the hips: no arm swing, the wrists ride on the pelvis.",
        "Most takes end still bent; standing up again is not in the data.",
    ],
    "launch": [
        "Two-legged countermovement jumps, hands on the hips: no arm swing.",
        "About one jump in twenty is already dipping at the first step.",
    ],
}


@dataclass
class Task:
    name: str
    x: np.ndarray  # n x 48 x 1 x 4
    cue: np.ndarray  # n x 1
    person: np.ndarray
    size: float  # median standing height of the head marker, m
    times: np.ndarray  # s
    held: float  # share of steps past the end of a take
    speeds: dict


def load(name, path):
    z = np.load(Path(path), allow_pickle=False)
    h, person, rate = z["h"].astype(np.float64), z["person"].astype(int), int(z["rate"])
    off, down = z["takeoff"], z["touchdown"]
    # One size for each person, over all their takes.
    size = np.array([np.median(z["head_standing_m"][person == p]) for p in person])
    times = np.linspace(*SPAN[name], STEPS)
    x, cue, held, flight = [], [], 0, []
    for i in range(len(h)):
        anchor = down[i] if name == "land" else off[i]
        at = anchor + times * rate
        columns = []
        for c in range(4):
            ok = np.flatnonzero(np.isfinite(h[i, :, c]))
            columns.append(np.interp(at, ok, h[i, ok, c]))
            if c == 0:
                held += int((at > ok[-1] + 1).sum())
        x.append(np.stack(columns, 1) / size[i])
        speed = np.sqrt(G * size[i])
        if name == "land":
            p = h[i, :, 0]
            cue.append(-(p[down[i]] - p[down[i] - 8]) / (8 / rate) / speed)
            flight.append(G * (down[i] - off[i]) / rate / 2 / speed)
        else:
            cue.append(np.nanmax(h[i, off[i] : down[i], 0]) / size[i])
    x = np.stack(x)[:, :, None].astype(np.float32)
    cue = np.array(cue, np.float32)[:, None]
    speeds = {}
    if flight:
        speeds["r of measured pelvis speed with g x flight time / 2"] = float(np.corrcoef(cue[:, 0], flight)[0, 1])
    return Task(name, x, cue, person, float(np.median(size)), times, held / (len(h) * STEPS), speeds)


# --- what can be read off a block --------------------------------------------


def measure(task, x):
    """k x readings. Both readings of a block are held against its one cue."""
    b = x[:, :, 0].astype(np.float64)
    step = (task.times[1] - task.times[0]) * np.sqrt(G / task.size)  # one step, in units of sqrt(size / g)
    pelvis = b[:, :, 0]
    if task.name == "land":
        return np.stack((-(pelvis[:, 2] - pelvis[:, 0]) / (2 * step), -pelvis.min(1)), 1)
    return np.stack(((pelvis[:, -1] - pelvis[:, -3]) / (2 * step), -pelvis.min(1)), 1)


READS = {
    "land": ["pelvis speed over the first 68 ms", "depth of the pelvis"],
    "launch": ["pelvis speed at take-off", "depth of the crouch"],
}


# --- the floor: an equation with fitted constants ----------------------------


def smooth(u):
    u = np.clip(u, 0, 1)
    return u * u * (3 - 2 * u)


def landing(k, v, t, start, rate):
    """One height after touchdown: the landing posture dies away, the body takes
    the speed like a critically damped spring, and sinks to a bent stance."""
    give, end0, end1, fast, slow = k
    a = t / np.maximum(fast, 0.02)
    b = t / np.maximum(slow, 0.02)
    return (
        start * np.exp(-a)
        - give * v * rate * t * np.exp(-a)
        + (end0 + end1 * v) * (1 - (1 + b) * np.exp(-b))
    )


def toes_after(k, v, t, start, rate):
    rest, fast = k
    return rest + (start - rest) * np.exp(-t / np.maximum(fast, 0.005))


def crouching(k, h, t):
    """One height before take-off: a dip with its own way down and up, then the
    rise to where the body is as the toes leave."""
    deep0, deep1, at, down, up, end0, end1, rise = k
    w = np.where(t < at, np.maximum(down, 0.03), np.maximum(up, 0.03))
    dip = (deep0 + deep1 * h) * np.exp(-(((t - at) / w) ** 2))
    fade = smooth(t / min(at, -0.02))  # no dip left at take-off
    return -dip * fade + (end0 + end1 * h) * smooth((t + rise) / np.maximum(rise, 0.02))


def toes_before(k, h, t):
    end0, end1, rise = k
    return (end0 + end1 * h) * smooth((t + rise) / np.maximum(rise, 0.02)) ** 2


def damped(residual, first, rounds=80):
    """Levenberg-Marquardt with a finite-difference Jacobian."""
    k, damp = np.array(first, np.float64), 1e-2
    now = residual(k)
    for _ in range(rounds):
        jac = np.stack([(residual(k + 1e-5 * e) - now) / 1e-5 for e in np.eye(len(k))], 1)
        grad, hess = jac.T @ now, jac.T @ jac
        step = -np.linalg.solve(hess + damp * np.diag(np.diag(hess) + 1e-6), grad)
        then = residual(k + step)
        if np.isfinite(then).all() and (then**2).sum() < (now**2).sum():
            k, now, damp = k + step, then, damp / 3
        else:
            damp *= 4
    return k


def fit(task, rows):
    """Constants on the training part only; of several starts, the best."""
    x, cue = task.x[rows, :, 0].astype(np.float64), task.cue[rows].astype(np.float64)
    t = task.times[None]
    rate = np.sqrt(G / task.size)
    start = x[:, 0].mean(0)
    out = []
    for c in range(4):
        if task.name == "land":
            if c < 3:
                law = lambda k: landing(k, cue, t, start[c], rate)
                firsts = [(1, 0, -0.3, 0.12, 0.3), (0.5, -0.2, 0, 0.08, 0.15), (1.5, 0, -0.5, 0.2, 0.5)]
            else:
                law = lambda k: toes_after(k, cue, t, start[c], rate)
                firsts = [(0.0, 0.05)]
        elif c < 3:
            law = lambda k: crouching(k, cue, t)
            firsts = [(0.1, 0.3, at, 0.2, 0.12, 0.08, 0.1, 0.25) for at in (-0.45, -0.3, -0.22)]
        else:
            law = lambda k: toes_before(k, cue, t)
            firsts = [(0.03, 0.0, 0.15)]
        residual = lambda k, law=law, c=c: (law(k) - x[:, :, c]).ravel()
        out.append(min((damped(residual, f) for f in firsts), key=lambda k: (residual(k) ** 2).sum()))
    return {"constants": out, "start": start, "rate": rate}


def equation(task, cue, rng, know, scatter):
    """Draws of the fitted law: each jump stretched in depth and in time by a
    log-normal factor whose width is chosen on validation."""
    v = cue.astype(np.float64)
    kick = np.exp(scatter * rng.standard_normal((len(v), 3)))
    t = task.times[None] / kick[:, 2:3] if task.name == "land" else task.times[None] * kick[:, 2:3]
    out = []
    for c, k in enumerate(know["constants"]):
        k = [np.full((len(v), 1), a) for a in k]
        if task.name == "land":
            if c < 3:
                k[0] = k[0] * kick[:, :1]
                k[1], k[2] = k[1] * kick[:, 1:2], k[2] * kick[:, 1:2]
                out.append(landing(k, v, t, know["start"][c], know["rate"]))
            else:
                out.append(toes_after(k, v, t, know["start"][c], know["rate"]))
        elif c < 3:
            k[0], k[1] = k[0] * kick[:, :1], k[1] * kick[:, :1]
            k[5], k[6] = k[5] * kick[:, 1:2], k[6] * kick[:, 1:2]
            out.append(vector_crouch(k, v, t))
        else:
            out.append(toes_before(k, v, t))
    return np.stack(np.broadcast_arrays(*out), -1)[:, :, None].astype(np.float32)


def vector_crouch(k, h, t):
    """crouching() with constants that differ from draw to draw."""
    deep0, deep1, at, down, up, end0, end1, rise = k
    w = np.where(t < at, np.maximum(down, 0.03), np.maximum(up, 0.03))
    dip = (deep0 + deep1 * h) * np.exp(-(((t - at) / w) ** 2))
    fade = smooth(t / np.minimum(at, -0.02))
    return -dip * fade + (end0 + end1 * h) * smooth((t + rise) / np.maximum(rise, 0.02))
