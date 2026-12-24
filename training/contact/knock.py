"""The knock recordings: what a thrown cube does from the moment it strikes.

ContactNets (DAIR Lab, BSD-3): 570 tracked tosses of a 10.48 cm acrylic cube
onto wood, 148 Hz, with velocities and body rates; 537 of them are distinct.
Every impact of a toss is a row; all rows of a toss (and their mirror images) stay in one part of a split.

A "size" is the edge of the cube. Lengths are in edges, speeds in
v / sqrt(g size), spin in w sqrt(size / g).

  cue   vn     downward speed of the centre just before the impact
        vt     speed along the table
        tilt   1 - up of the face that is uppermost
        spin   body rate
  block 48 x 6, steps of 1/60 s; step 0 is the last state before the impact
        along, aside   from where it struck; along is its direction of travel
        up             height of the centre above where the toss comes to rest
        axis x, y, z   the face normal that was uppermost at the impact, followed
                       on: it starts 1-tilt from vertical and ends upright, or
                       level where the cube rolled a quarter turn onto a side

The .pt files are torch pickles and are never unpickled: pickletools reads the
five header pickles, then the float64 storage is taken as bytes.
"""

import io
import math
import pickletools
import struct

import numpy as np

SOURCE = {
    "name": "DAIR Lab ContactNets, tracked tosses of a cube onto a table",
    "url": "https://github.com/DAIRLab/contact-nets",
    "licence": "BSD-3-Clause, Copyright (c) 2020 DAIR Lab (the repository's licence, "
    "https://github.com/DAIRLab/contact-nets/blob/main/LICENSE, text in notices/contact-nets-BSD-3.txt; "
    "no separate data licence is stated)",
}
CUES = ["vn", "vt", "tilt", "spin"]
CHANNELS = ["along (sizes)", "aside (sizes)", "up above rest (sizes)", "axis along", "axis aside", "axis up"]
STEPS, HZ, RATE = 48, 60.0, 148.0
HALF_M, G = 0.0524, 9.81
EDGE = 2 * HALF_M
TIME = math.sqrt(EDGE / G)  # one unit of time, s
SPEED = math.sqrt(G * EDGE)  # one unit of speed, m/s
JOLT = 450.0  # half widths / s^2 beyond free fall that counts as an impact
QUIET = 8  # raw frames (54 ms) between two impacts


def read(path):
    f = io.BytesIO(path.read_bytes())
    for i in range(5):
        ops = [(op.name, arg) for op, arg, _ in pickletools.genops(f)]
        if i == 3:
            assert ("GLOBAL", "torch DoubleStorage") in ops, path
            ints = [a for n, a in ops if n.startswith("BININT")]
    raw = f.read()
    n = struct.unpack("<q", raw[:8])[0]
    assert len(raw) == 8 + 8 * n and n % 19 == 0 and ints[0] == n, path
    a = np.frombuffer(raw, "<f8", offset=8).reshape(-1, 19)
    assert np.isfinite(a).all()
    return a


def turns(q):
    """Rotation matrices of quaternions (w, x, y, z)."""
    w, x, y, z = (q / np.linalg.norm(q, axis=1, keepdims=True)).T
    return np.stack(
        (
            1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
            2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
            2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y),
        ),
        1,
    ).reshape(-1, 3, 3)


def knocks(a):
    """Every impact of one toss: (cue, block, which one)."""
    pos, q, v, w = a[:, :3], a[:, 3:7], a[:, 7:10], a[:, 10:13]
    r = turns(q)
    corners = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], float)
    at = pos[:, None] + np.einsum("tij,cj->tci", r, corners)
    low = at[:, :, 2].min(1)
    push = np.diff(v, axis=0) * RATE
    push[:, 2] += G / HALF_M
    hit = np.flatnonzero((np.linalg.norm(push, axis=1) > JOLT) & (np.minimum(low[:-1], low[1:]) < 0.3))
    starts = [k for n, k in enumerate(hit) if n == 0 or k - hit[n - 1] > QUIET]
    clock = np.arange(len(a)) / RATE
    out = []
    for k in starts:
        j = max(int(k) - 1, 0)
        arm = (r[j] @ corners.T).T
        speed = v[j] + np.cross(r[j] @ w[j], arm)
        near = at[j, :, 2] < low[j] + 0.15
        closing = -speed[near, 2].min() * HALF_M / SPEED
        vn = -v[j, 2] * HALF_M / SPEED
        if vn < 0.05 or closing < 0.15:
            continue  # rocking or resting, not a knock
        face = int(np.abs(r[j][2]).argmax())
        sign = np.sign(r[j][2, face])
        flat = np.hypot(*v[j, :2])
        way = v[j, :2] / flat if flat > 1e-6 else np.array((1.0, 0.0))
        side = np.array((-way[1], way[0]))
        cue = (vn, flat * HALF_M / SPEED, 1 - sign * r[j][2, face], np.linalg.norm(w[j]) * TIME)
        t = clock[j] + np.arange(STEPS) / HZ  # past the end the last pose holds
        p = np.stack([np.interp(t, clock, pos[:, c]) for c in range(3)], 1)
        n = np.stack([np.interp(t, clock, sign * r[:, c, face]) for c in range(3)], 1)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        move = (p[:, :2] - pos[j, :2]) / 2
        block = np.stack(
            (move @ way, move @ side, (p[:, 2] - pos[-1, 2]) / 2, n[:, :2] @ way, n[:, :2] @ side, n[:, 2]), 1
        )
        out.append((cue, block, len(out)))
    return out


def load(data):
    """x (rows x 48 x 1 x 6), cue, toss of each row, which impact of its toss."""
    x, cue, toss, order = [], [], [], []
    files = sorted(data.glob("*.pt"), key=lambda p: int(p.stem))
    if len(files) != 570:
        raise ValueError(f"Expected 570 tosses, found {len(files)}")
    seen = set()
    for p in files:
        a = read(p)
        # 33 tosses are in the set twice, the second time turned and moved on
        # the table: same length, heights and speeds. One copy is kept, so that
        # no toss is on both sides of a split.
        key = (len(a), np.round(a[:, 2], 6).tobytes(), np.round(np.linalg.norm(a[:, 7:10], axis=1), 6).tobytes())
        if key in seen:
            continue
        seen.add(key)
        for c, block, n in knocks(a):
            for side in (1, -1):
                x.append(block * np.array((1, side, 1, 1, side, 1)))
                cue.append(c)
                toss.append(int(p.stem))
                order.append(n)
    return (
        np.stack(x)[:, :, None].astype(np.float32),
        np.array(cue, np.float32),
        np.array(toss),
        np.array(order),
    )


# --- the one step after the network -------------------------------------------


def settle(x, first, last):
    """Every recording ends resting on a face, upright or level; a mixture of
    patterns ends some degrees off one, with an axis shorter than 1. So the axis
    is scaled to a unit vector and turned, by the rotation that lays its last step on the nearest of the two,
    eased in from step `first` to step `last`. Plain geometry, not the network;
    the player does the same."""
    y = x.astype(np.float64).copy()
    n = y[:, :, 0, 3:]
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    end = n[:, -1]
    flat = np.c_[end[:, :2], np.zeros(len(end))]
    flat /= np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-9)
    goal = np.where(end[:, 2:3] > math.sqrt(0.5), np.array((0.0, 0.0, 1.0)), flat)
    way = np.cross(end, goal)
    sine = np.linalg.norm(way, axis=1, keepdims=True)
    way = way / np.maximum(sine, 1e-12)
    angle = np.arctan2(sine, (end * goal).sum(1, keepdims=True))
    s = np.clip((np.arange(STEPS) - first) / (last - first), 0, 1)
    turn = angle * (s * s * (3 - 2 * s))[None]
    way = way[:, None]
    y[:, :, 0, 3:] = (
        n * np.cos(turn)[..., None]
        + np.cross(way, n) * np.sin(turn)[..., None]
        + way * ((way * n).sum(2) * (1 - np.cos(turn)))[..., None]
    )
    return y.astype(np.float32)


# --- what can be read off a block --------------------------------------------

READS = ["hop height, 0.07-0.4 s", "distance along at the end", "tip at step 0", "turn of the axis in 0.1 s"]


def measure(x):
    """One property per cue, in the cues' order."""
    b = x[:, :, 0]
    early = np.clip((b[:, 0, 3:] * b[:, 6, 3:]).sum(1) / np.maximum(
        np.linalg.norm(b[:, 0, 3:], axis=1) * np.linalg.norm(b[:, 6, 3:], axis=1), 1e-9), -1, 1)
    return np.stack((b[:, 4:24, 2].max(1), b[:, -1, 0], 1 - b[:, 0, 5], np.arccos(early)), 1)


def events(x):
    """First touch-down (s), number of touches, up of the axis at the end."""
    h, up = x[:, :, 0, 2], x[:, :, 0, 5]
    air = h > 0.08
    land = air[:, :-1] & ~air[:, 1:]
    first = np.where(land.any(1), land.argmax(1) + 1, 0)
    return np.stack((first / HZ, land.sum(1), up[:, -1]), 1)


# --- the floor: an equation with fitted constants ----------------------------

NAMES = [
    "height from tilt", "settling time of height", "restitution", "slide: share of vt kept",
    "slide: loss per vn", "sliding friction", "rocking decay", "rocking frequency", "roll time", "roll travel",
]
FIRST = np.array((0.8, 1.0, 0.3, 0.7, 0.3, 0.4, 1.5, 0.3, 2.0, 0.5))
LOW = np.array((0.0, 0.05, 0.0, 0.0, 0.0, 0.02, 0.05, 0.02, 0.2, -1.0))
HIGH = np.array((2.0, 20.0, 1.0, 1.5, 2.0, 3.0, 30.0, 2.0, 10.0, 2.0))


def law(k, cue, rolls, phi, kick):
    """Restitution and a friction impulse, a ballistic hop and a smaller one, a
    slide that stops, a tip that rings down or goes over a quarter turn. `kick`
    scales restitution, speed kept and time per row. Times in units of TIME."""
    ch, th, e, keep, loss, mu, decay, freq, troll, rtravel = k
    t = np.arange(STEPS)[None] / HZ / TIME
    vn, vt, tilt = cue[:, :1], cue[:, 1:2], np.clip(cue[:, 2:3], 0, 1)
    a0 = np.arccos(1 - tilt)
    h0 = ch * 0.5 * (np.cos(a0) + math.sqrt(2) * np.sin(a0) - 1)
    rest = e * kick[:, :1]
    first = rest * vn
    t1 = 2 * first
    second = rest * first
    hop = np.where(t < t1, first * t - 0.5 * t * t, np.where(t < t1 + 2 * second, second * (t - t1) - 0.5 * (t - t1) ** 2, 0))
    up = h0 * np.exp(-t / th) + hop
    v1 = np.maximum(keep * vt - loss * vn, 0) * kick[:, 1:2]
    stop = np.minimum(t, v1 / mu)
    along = v1 * stop - 0.5 * mu * stop * stop
    s = np.clip(t / (troll * kick[:, 2:3]), 0, 1)
    s = s * s * (3 - 2 * s)
    rolls = rolls[:, None]
    along = along + rolls * rtravel * s
    rock = a0 * np.exp(-t / decay) * np.cos(2 * math.pi * freq * t)
    tip = np.where(rolls > 0, a0 + (math.pi / 2 - a0) * s, rock)
    way = np.where(rolls > 0, 0.0, phi[:, None])
    path = np.stack((along, 0 * along, up, np.sin(tip) * np.cos(way), np.sin(tip) * np.sin(way), np.cos(tip)), -1)
    return path[:, :, None].astype(np.float32)


def features(cue):
    pairs = [cue[:, i : i + 1] * cue[:, j : j + 1] for i in range(4) for j in range(i, 4)]
    return np.concatenate([np.ones((len(cue), 1)), cue, *pairs], 1)


def fit(x, cue):
    """Constants by damped least squares, the roll chance by logistic regression,
    both on the training part only."""
    cue = cue.astype(np.float64)
    rolls = (x[:, -1, 0, 5] < 0.5).astype(np.float64)
    unit = np.maximum(x.reshape(-1, 6).std(0), 1e-6)
    # Direction of the rocking tip is in no cue, so its two channels are left out.
    use = np.array((1, 0, 1, 0, 0, 1)) / unit
    phi, kick = np.zeros(len(x)), np.ones((len(x), 3))

    def rest(k):
        return ((law(k, cue, rolls, phi, kick) - x)[:, :, 0] * use).ravel().astype(np.float64)

    k, damp = FIRST.copy(), 1e-2
    now = rest(k)
    for _ in range(60):
        jac = np.stack([(rest(k + 1e-4 * np.eye(len(k))[i]) - now) / 1e-4 for i in range(len(k))], 1)
        g, h = jac.T @ now, jac.T @ jac
        step = -np.linalg.solve(h + damp * np.diag(np.diag(h) + 1e-6), g)
        new = np.clip(k + step, LOW, HIGH)
        then = rest(new)
        if (then**2).sum() < (now**2).sum():
            k, now, damp = new, then, damp / 3
        else:
            damp *= 5
    a = features(cue)
    mean, sd = a.mean(0), np.maximum(a.std(0), 1e-9)
    mean[0], sd[0] = 0, 1
    a = (a - mean) / sd
    beta = np.zeros(a.shape[1])
    for _ in range(40):
        p = 1 / (1 + np.exp(-np.clip(a @ beta, -30, 30)))
        h = (a * (p * (1 - p))[:, None]).T @ a + np.eye(len(beta))
        beta += np.linalg.solve(h, a.T @ (rolls - p) - beta)
    return {"constants": k, "beta": beta, "mean": mean, "sd": sd}


def equation(cue, rng, know, scatter):
    """Draws of the law: whether it rolls by its fitted chance, the rocking
    direction at random, and a log-normal scatter chosen on validation."""
    cue = cue.astype(np.float64)
    chance = 1 / (1 + np.exp(-((features(cue) - know["mean"]) / know["sd"]) @ know["beta"]))
    rolls = (rng.random(len(cue)) < chance).astype(np.float64)
    phi = rng.random(len(cue)) * 2 * math.pi
    kick = np.exp(scatter * rng.standard_normal((len(cue), 3)))
    return law(know["constants"], cue, rolls, phi, kick)
