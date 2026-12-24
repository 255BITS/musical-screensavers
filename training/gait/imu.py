"""Whole strides of horses from inertial sensors (DataverseNL doi:10.34894/PEWAK6).

    python -B training/gait/imu.py DATA OUT.npz

DATA holds IMU_data/ and Segment_timings/ (the sound horses led in hand). Needs
numpy, scipy and h5py. One row per stride, from one left-hind touchdown to the
next, in units of an assumed withers height:

  legs   (4, 4, N)  LH LF RH RF x hoof fore-aft, hoof height, cannon angle, hoof angle
  body   (4, N)     withers rise, croup rise, withers pitch, croup pitch
  on     (4,)       touchdown phase of each hoof
  duty   (4,)       share of the stride each hoof is down
  length            stride length

The hoof is at rest while it is down, so its acceleration integrated from one
rest to the next, with the drift taken out, is its path. Angles come from the
gyroscopes, closed over the stride. Nothing here assumes a shape for a gait.
"""

import glob
import os
import re
import sys

import h5py
import numpy as np
import scipy.io
from scipy.ndimage import binary_closing, binary_opening, uniform_filter1d

FS = 500.0
G = 9.81
HEIGHT = 1.36  # withers of an Icelandic horse, meters; the recordings give none
N = 32
LAG = 3
HOOVES = ("lbh", "lfh", "rbh", "rfh")  # LH LF RH RF
CANNONS = ("lb", "lf", "rb", "rf")


def load(path):
    """Acceleration (m/s2) and rate (rad/s) of each node on one clock."""
    f = h5py.File(path)
    h = f["h"]
    nodes = {}
    for name in HOOVES + CANNONS + ("wth", "sac"):
        d = h[name]["data"][()]
        c = h[name]["columns"]
        at = {k: int(np.ravel(c[k][()])[0]) - 1 for k in ("ax", "ay", "az", "gx", "gy", "gz", "axhg", "ayhg", "azhg")}
        a = d[[at["ax"], at["ay"], at["az"]]].T.copy()
        high = d[[at["axhg"], at["ayhg"], at["azhg"]]].T
        # the fine accelerometer stops at 16 g and the coarse one is biased: past
        # 15 g take the coarse one, fitted to the fine one where both can read
        both = np.isfinite(high).all(1) & (np.abs(a).max(1) < 15 * G) & (np.linalg.norm(a, axis=1) > 4 * G)
        clipped = (np.abs(a).max(1) > 15 * G) & np.isfinite(high).all(1)
        if clipped.any() and both.sum() > 100:
            fit = np.linalg.lstsq(np.c_[high[both], np.ones(both.sum())], a[both], rcond=None)[0]
            a[clipped] = np.c_[high[clipped], np.ones(clipped.sum())] @ fit
        w = np.radians(d[[at["gx"], at["gy"], at["gz"]]].T)
        # the two clocks inside a sensor differ: 6 ms is where the hoof's velocity
        # comes back to zero and its path stops dipping under the ground
        a = np.concatenate([np.repeat(a[:1], LAG, 0), a[:-LAG]])
        nodes[name] = (d[0], np.nan_to_num(a), np.nan_to_num(w))
    clock = nodes["wth"][0]
    out = {}
    for name, (t, a, w) in nodes.items():
        out[name] = tuple(np.stack([np.interp(clock, t, v[:, k]) for k in range(3)], 1) for v in (a, w))
    return out


def still(a, w):
    """Where a hoof rests: it hardly turns and feels only gravity."""
    turn = uniform_filter1d(np.linalg.norm(w, axis=1), 11)
    pull = uniform_filter1d(np.abs(np.linalg.norm(a, axis=1) - G), 11)
    s = (turn < 1.6) & (pull < 4.0)
    s = binary_closing(s, np.ones(21))
    return binary_opening(s, np.ones(31))


def spans(mask, shortest):
    edge = np.flatnonzero(np.diff(np.r_[0, mask.astype(np.int8), 0]))
    return [(a, b) for a, b in zip(edge[::2], edge[1::2]) if b - a >= shortest]


def contact(a, w, first, last):
    """When a hoof at rest from `first` to `last` really landed and left.

    It lands with a blow shortly before it lies still, and after the heel has
    lifted it leaves when it turns fastest (the toe stays down until then).
    """
    early = max(0, first - 30)
    blow = np.flatnonzero(np.abs(np.linalg.norm(a[early:first], axis=1) - G) > 20)
    turn = np.linalg.norm(w[last : last + 100], axis=1)
    off = last + (int(np.argmax(turn > 0.9 * turn.max())) if len(turn) else 0)
    return (early + blow[0] if len(blow) else first), off


def rotations(w):
    """Orientation of each sample relative to the first, by the gyroscope."""
    out = np.empty((len(w), 3, 3))
    r = np.eye(3)
    for i, v in enumerate(w / FS):
        out[i] = r
        angle = np.linalg.norm(v)
        if angle > 1e-12:
            x, y, z = v / angle
            k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
            r = r @ (np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k)
    return out


def path(a, w, i, j):
    """Hoof positions from rest sample i to rest sample j: along travel and up."""
    rot = rotations(w[i : j + 1])
    world = np.einsum("nij,nj->ni", rot, a[i : j + 1])
    first = world[:8].mean(0)
    last = world[-8:].mean(0)
    # gravity as seen at both rests; the gyroscope's drift is spread between them
    u = np.linspace(0, 1, len(world))[:, None]
    g = first * (1 - u) + last * u
    acc = world - g
    vel = np.cumsum(acc, 0) / FS
    vel -= u * vel[-1]  # at rest at both ends
    pos = np.cumsum(vel, 0) / FS
    up = (first + last) / 2
    up /= np.linalg.norm(up)
    z = pos @ up
    z -= u[:, 0] * z[-1]  # the ground is level
    flat = pos - np.outer(pos @ up, up)
    reach = np.linalg.norm(flat[-1])
    x = flat @ (flat[-1] / max(reach, 1e-9))
    return x, z, reach


def axis_of(w):
    """The side-to-side axis of a sensor: the one it mostly swings about."""
    _, v = np.linalg.eigh(w.T @ w)
    return v[:, -1]


def closed(rate):
    """Angle over one stride from its rate, ending where it began."""
    angle = np.cumsum(rate - rate.mean()) / FS
    return angle


def vertical(a, w, i, j):
    """Rise of a point on the trunk over one stride, periodic, meters."""
    a, w = a[i:j], w[i:j]
    turned = np.cumsum((w - w.mean(0)) / FS, 0)
    turned -= turned.mean(0)
    g = a.mean(0)
    up = g / np.linalg.norm(g)
    # small rotations of the trunk: up seen from the sensor turns the other way
    ups = up + np.cross(np.broadcast_to(up, turned.shape), turned)
    acc = (a * ups).sum(1)
    acc -= acc.mean()
    vel = np.cumsum(acc) / FS
    vel -= vel.mean()
    pos = np.cumsum(vel) / FS
    return pos - pos.mean()


def resample(v, n=N):
    return np.interp(np.arange(n) / n * len(v), np.arange(len(v) + 1), np.r_[v, v[:1]])


def strides(data, start, stop):
    lo, hi = max(0, start - 400), min(len(data["wth"][0]), stop + 400)
    stance = [spans(still(*[v[lo:hi] for v in data[n]]), 30) for n in HOOVES]
    stance = [[(a + lo, b + lo) for a, b in s] for s in stance]
    if min(len(s) for s in stance) < 4:
        return
    # which way the cannons and hooves swing, and about which axis
    axes = {n: axis_of(data[n][1][start:stop]) for n in CANNONS + HOOVES}
    for n, stances in zip(CANNONS, stance):
        swing = [np.sum(data[n][1][a:b] @ axes[n]) / FS for a, b in stances if start <= a < stop]
        if np.median(swing) > 0:  # the knee passes forward over the fetlock: the angle falls
            axes[n] = -axes[n]
    for n, stances in zip(HOOVES, stance):
        swing = [np.sum(data[n][1][b : b + 60] @ axes[n]) / FS for a, b in stances if start <= a < stop]
        if np.median(swing) > 0:  # the heel leaves first: the toe tips down
            axes[n] = -axes[n]
    down = [[contact(*data[n], a, b) for a, b in s] for n, s in zip(HOOVES, stance)]
    hind = down[0]
    for (on0, _), (on1, _) in zip(hind[:-1], hind[1:]):
        length = on1 - on0
        if on0 < start or on1 > stop or not 0.35 * FS < length < 2.0 * FS:
            continue
        row = dict(legs=np.zeros((4, 4, N)), body=np.zeros((4, N)), on=np.zeros(4), duty=np.zeros(4))
        reaches, ok = [], True
        for leg, (hoof, cannon, stances) in enumerate(zip(HOOVES, CANNONS, stance)):
            inside = [k for k, (a, b) in enumerate(down[leg]) if on0 - 0.02 * length <= a < on1 - 0.02 * length]
            if len(inside) != 1:
                ok = False
                break
            k = inside[0]
            a, b = stances[k]  # at rest
            touch, leave = down[leg][k]
            if k == 0 or k + 1 >= len(stances):
                ok = False
                break
            mids = [(p + q) // 2 for p, q in stances[k - 1 : k + 2]]
            if not all(0.6 * length < mids[m + 1] - mids[m] < 1.4 * length for m in range(2)):
                ok = False
                break
            # two swings, from mid-rest to mid-rest, cover any stride window
            x, z, pos = [], [], 0.0
            for m in range(2):
                px, pz, reach = path(*data[hoof], mids[m], mids[m + 1])
                reaches.append(reach)
                x.append(pos + px[:-1])
                z.append(pz[:-1])
                pos += px[-1]
            x, z = np.concatenate(x), np.concatenate(z)
            want = np.arange(on0, on1)
            if want[0] < mids[0] or want[-1] >= mids[2]:
                # shift by a whole stride: the motion repeats
                want = np.where(want < mids[0], want + length, want)
                want = np.where(want >= mids[2], want - length, want)
            t = want - mids[0]
            speed = (x[-1] - x[0]) / len(x)
            # body frame: the hoof's place minus how far the body has come
            body = x[t] - speed * t
            mid = (a + b) // 2
            at_mid = x[mids[1] - mids[0]] - speed * (mids[1] - mids[0])
            body -= at_mid
            row["legs"][leg, 0] = resample(body) / HEIGHT
            row["legs"][leg, 1] = resample(np.clip(z[t], -0.02, None)) / HEIGHT
            phase_mid = (mid - on0) % length
            for ch, node, flat in ((2, cannon, False), (3, hoof, True)):
                angle = closed(data[node][1][on0:on1] @ axes[node])
                if flat:  # flat on the ground while down
                    rest = np.arange(a - on0, b - on0) % length
                    angle -= np.median(angle[rest])
                else:  # the cannon stands upright halfway through its stance
                    angle -= angle[phase_mid]
                row["legs"][leg, ch] = resample(angle)
            row["on"][leg] = ((touch - on0) / length) % 1.0
            row["duty"][leg] = (leave - touch) / length
        if not ok:
            continue
        reach = float(np.median(reaches))
        if not 0.5 < reach < 4.5 or np.std(reaches) > 0.3 * reach:
            continue
        row["length"] = reach / HEIGHT
        row["seconds"] = length / FS
        for k, node in enumerate(("wth", "sac")):
            row["body"][k] = resample(vertical(*data[node], on0, on1)) / HEIGHT
            # the sensor's y axis points to the side: its turning is pitch
            row["body"][2 + k] = resample(closed(data[node][1][on0:on1, 1]))
        row["body"][2:] -= row["body"][2:].mean(1, keepdims=True)
        yield row


def main(folder, out):
    rows = []
    for timing in sorted(glob.glob(folder + "/Segment_timings/*.mat")):
        name = os.path.basename(timing)
        horse = re.match(r"Horse([A-Z])", name).group(1)
        data = load(folder + "/IMU_data/" + name)
        segments = np.atleast_1d(scipy.io.loadmat(timing, squeeze_me=True, struct_as_record=False)["result_mat"])
        count = {}
        for s in segments:
            if str(s.direction) != "straight":
                continue
            for row in strides(data, int(s.start), int(s.stop)):
                row.update(horse=horse, gait=str(s.gait_class))
                rows.append(row)
                count[row["gait"]] = count.get(row["gait"], 0) + 1
        print(horse, count, flush=True)
    np.savez_compressed(out, **{k: np.array([r[k] for r in rows]) for k in rows[0]})
    for gait in sorted({r["gait"] for r in rows}):
        pick = [r for r in rows if r["gait"] == gait]
        med = lambda k: np.median([r[k] for r in pick], 0)
        speed = np.median([r["length"] * HEIGHT / r["seconds"] for r in pick])
        print(gait, len(pick), "length m %.2f" % (med("length") * HEIGHT), "time s %.2f" % med("seconds"),
              "speed m/s %.2f" % speed, "on", np.round(med("on"), 2), "duty", np.round(med("duty"), 2))


if __name__ == "__main__":
    main(*sys.argv[1:3])
