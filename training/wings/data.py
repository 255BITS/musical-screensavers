"""Recorded wing beats of birds and insects, cut into whole beats.

    python -I -B training/wings/data.py DOWNLOADS beats.npz     # numpy scipy

DOWNLOADS holds one folder per Zenodo record (training/wings.md). Every number
is read off a recording; nothing is made up, with one borrowed channel: the
flycatchers' wing chord was not tracked, so it is the doves' mean chord laid
across their own wing.

One frame for all: x along the flight path where there is one (level with the
body's heading when hovering), y out along the wing, z up from the path, so a
climbing bird's stroke is not tipped over by its climb. A wing is the unit
vector `s` from its shoulder to its tip and the unit vector `c` of its chord,
trailing to leading edge. A beat starts where the wing is at the top or back of
its stroke and is read at 32 equal times.
"""

import collections
import csv
import glob
import io
import math
import re
import sys
import zipfile
from pathlib import Path

import numpy as np
import scipy.io

STEPS = 32
G = 9.81
KINDS = ("dove", "songbird", "hummingbird", "hawkmoth", "silkmoth", "butterfly")
UP = np.array((0.0, 0.0, 1.0))
# The flycatchers' tracked wing points reach 0.19 m, but the species spans
# 211 mm (Yu et al. 2024, doi:10.1242/jeb.247606). The points are used only as
# shares of their own reach; the wing's size in meters is taken from that paper.
SIZES = {"songbird": 0.105}


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def across(v, s):
    """The part of v that is at right angles to s."""
    return v - (v * s).sum(-1, keepdims=True) * s


def stroke_axis(s):
    """The direction the tip mostly goes, down or forward positive."""
    d = s - np.nanmean(s, 0)
    d = d[np.isfinite(d).all(1)]
    a = np.linalg.svd(d, full_matrices=False)[2][0]
    return a if a[0] - a[2] > 0 else -a


def filled(v, most=2):
    """Short gaps drawn through; a long one stays."""
    v = np.array(v, float)
    v = v[:, None] if v.ndim == 1 else v
    for c in range(v.shape[1]):
        ok = np.flatnonzero(np.isfinite(v[:, c]))
        if len(ok) < 2:
            continue
        for a, b in zip(ok[:-1], ok[1:]):
            if 1 < b - a <= most + 1:
                v[a + 1 : b, c] = np.interp(np.arange(a + 1, b), [a, b], v[[a, b], c])
    return v


def at(v, t):
    """Catmull-Rom reading of samples v (n x c) at fractional places t."""
    n = len(v)
    k = np.clip(np.floor(t).astype(int), 0, n - 2)
    f = (t - k)[:, None]
    b, d = v[k], v[k + 1]
    a = np.where(k[:, None] > 0, v[np.maximum(k - 1, 0)], 2 * b - d)
    a = np.where(np.isfinite(a), a, 2 * b - d)
    e = np.where((k < n - 2)[:, None], v[np.minimum(k + 2, n - 1)], 2 * d - b)
    e = np.where(np.isfinite(e), e, 2 * d - b)
    return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)))


# wing lengths a beat below which a creature has no path to speak of
HOVER = 0.4


def path_angle(forward, climb):
    """The angle of the flight path above level, from the advance per beat."""
    return float(np.arctan2(climb, forward)) if math.hypot(forward, climb) > HOVER else 0.0


def tipped(v, angle):
    """Vectors read from axes turned nose up by `angle`."""
    c, s = math.cos(angle), math.sin(angle)
    v = np.asarray(v, float)
    return np.stack((c * v[..., 0] + s * v[..., 2], v[..., 1], -s * v[..., 0] + c * v[..., 2]), -1)


def on_path(series, angle):
    """A recording's samples in the frame of its path."""
    out = dict(series, angle=angle, pitch=series["pitch"] - angle)
    for key in ("s", "c", "body"):
        if series[key] is not None:
            out[key] = tipped(series[key], angle)
    return out


def closed(v):
    """A beat read 0..1 inclusive, made to end where it began."""
    return v[:-1] - np.linspace(0, 1, len(v))[:-1, None] * (v[-1] - v[0])


def bottom(q):
    """Where along a closed beat the stroke coordinate is furthest, 0..1."""
    k = int(np.argmax(q))
    a, b, c = q[k - 1], q[k], q[(k + 1) % len(q)]
    bend = a - 2 * b + c
    return ((k + (0.5 * (a - c) / bend if bend < 0 else 0)) / len(q)) % 1


def minima(q, apart):
    """Fractional places of the minima of q, at least `apart` samples from each other."""
    found = []
    for k in range(1, len(q) - 1):
        lo, hi = max(0, k - int(apart)), min(len(q), k + int(apart) + 1)
        if not np.isfinite(q[k - 1 : k + 2]).all() or q[k] > np.nanmin(q[lo:hi]):
            continue
        a, b, c = q[k - 1 : k + 2]
        bend = a - 2 * b + c
        where = k + (0.5 * (a - c) / bend if bend > 0 else 0)
        if not found or where - found[-1] >= apart:
            found.append(where)
    return found


class Beats:
    def __init__(self):
        self.rows = collections.defaultdict(list)
        self.dropped = collections.Counter()

    def add(self, kind, animal, s, c, fold, rise, surge, pitch, hz, size, forward, climb, share=None):
        """One closed beat: 32 samples of each. `size` is the wing length in m,
        rise, surge, forward (advance per beat) and climb in wing lengths."""
        size = SIZES.get(kind, size)
        a = stroke_axis(s)
        if share is None:
            share = bottom(s @ a)
        if not 0.2 < share < 0.8:
            self.dropped[kind, "downstroke share"] += 1
            return
        chord = np.zeros((STEPS, 3)) if c is None else unit(across(c, s))
        x = np.column_stack((s, chord, fold, rise - np.mean(rise), surge - np.mean(surge), pitch))
        if not np.isfinite(x).all():
            self.dropped[kind, "not finite"] += 1
            return
        row = self.rows
        row["x"].append(x)
        row["kind"].append(KINDS.index(kind))
        row["animal"].append(animal)
        row["size"].append(size)
        row["hz"].append(hz)
        row["share"].append(share)
        row["forward"].append(forward)
        row["climb"].append(climb)

    def cut(self, kind, animal, series, start, end, fps, size, **kw):
        """A beat out of a recording: `series` has n x 3 samples s, c (or None),
        body (x, y, z in the frame above, any origin) and n samples fold, pitch."""
        lo, hi = int(math.floor(start)), int(math.ceil(end))
        angle = series.pop("angle", 0.0)
        need = [series[k] for k in ("s", "c", "fold", "pitch", "body") if series[k] is not None]
        if lo < 0 or hi >= len(series["s"]) or any(not np.isfinite(v[lo : hi + 1]).all() for v in need):
            self.dropped[kind, "gap"] += 1
            return
        t = np.linspace(start, end, STEPS + 1)
        read = {k: None if v is None else at(v if v.ndim == 2 else v[:, None], t) for k, v in series.items()}
        series["angle"] = angle
        body = read["body"] / size
        way = body[-1] - body[0]
        off = body[:-1] - body[0] - np.linspace(0, 1, STEPS + 1)[:-1, None] * way
        c = None if read["c"] is None else closed(read["c"])
        self.add(
            kind,
            animal,
            unit(closed(read["s"])),
            c,
            closed(read["fold"])[:, 0],
            off[:, 2],
            off[:, 0],
            closed(read["pitch"])[:, 0],
            fps / (end - start),
            size,
            way[0],
            way[0] * math.sin(angle) + way[2] * math.cos(angle),
            **kw,
        )


def level(v):
    out = np.array(v, float)
    out[..., 2] = 0
    return unit(out)


def elevation(v):
    return np.arctan2(v[..., 2], np.hypot(v[..., 0], v[..., 1]))


def doves(data, beats):
    """Ring doves taking off from a perch, left wing, 1000 frames a second."""
    folder = data / "8377740"
    calib = {re.search(r"(2018_\d\d_\d\d)", p.name)[1]: p for p in folder.glob("*calib*.mat")}
    flights = collections.defaultdict(list)
    for p in sorted(folder.glob("*__Kinematics.mat")):
        bird = p.name.split("__")[2]
        day = re.search(r"(2018_\d\d_\d\d)", p.name.split("__")[3])[1]
        cal = scipy.io.loadmat(calib[day], squeeze_me=True)
        pts = scipy.io.loadmat(p, squeeze_me=True)["KinXYZFilt"]
        flights[bird].append(np.einsum("ij,pfj->pfi", cal["R_wn"], pts) - cal["T_nw_W"])
    for bird, list_ in sorted(flights.items()):
        size = float(np.percentile(np.concatenate([np.linalg.norm(w[7] - w[4], axis=1) for w in list_]), 95))
        for w in list_:
            head, sho, wri, tip, below, eyes, back = w[0], w[4], w[5], w[7], w[10], (w[19] + w[20]) / 2, w[23]
            fwd = level(np.nanmean(head - back, 0))
            out = np.cross(UP, fwd)  # the left wing
            R = np.stack((fwd, out, UP))
            s = unit(tip - sho) @ R.T
            c = (wri - below) @ R.T
            series = dict(
                s=s,
                c=c,
                body=back @ R.T,
                fold=np.minimum(np.linalg.norm(tip - sho, axis=1) / size, 1),
                pitch=elevation(eyes - back),
            )
            series["body"] = series["body"] / 1000
            ok = np.flatnonzero(np.isfinite(series["body"]).all(1))
            way = (series["body"][ok[-1]] - series["body"][ok[0]]) / (size / 1000)
            beat = 100 / (ok[-1] - ok[0])  # about a hundred frames a beat
            series = on_path(series, path_angle(way[0] * beat, way[2] * beat))
            marks = minima(series["s"] @ stroke_axis(series["s"]), 60)
            for a, b in zip(marks[:-1], marks[1:]):
                beats.cut("dove", "dove " + bird, series, a, b, 1000, size / 1000)


def flycatchers(data, beats):
    """Pied flycatchers climbing steeply from an escape."""
    m = scipy.io.loadmat(data / "4934033/DatabaseS1.mat", squeeze_me=True, struct_as_record=False)
    k, info = m["kinematics"], m["sequence_info"]
    get = lambda name, i: np.stack([getattr(k, a + "_" + name)[:, i] for a in "xyz"], 1) / 1000
    flights = range(len(info.birdID))
    # (the right wing tip's height is not in the file, so the left wing alone)
    reach = lambda i: get("wingtip_L", i) - get("shoulder_L", i)
    size = {}
    for bird in np.unique(info.birdID):
        spans = np.concatenate([np.linalg.norm(reach(i), axis=1) for i in flights if info.birdID[i] == bird])
        spans = spans[np.isfinite(spans)]
        if len(spans) > 20:
            size[bird] = float(np.percentile(spans, 95))
    for i in flights:
        bird = info.birdID[i]
        if bird not in size:
            continue
        bill, rump = filled(get("bill", i)), filled(get("rump", i))
        axis = bill - rump
        if np.isfinite(axis).all(1).sum() < 8:
            continue
        fwd = level(np.nanmean(axis, 0))
        left = np.cross(UP, fwd)
        # which of the two names is on the bird's left
        other = filled(get("shoulder_L", i)) - filled(get("shoulder_R", i))
        sign = 1 if np.nanmean(other @ left) > 0 else -1
        d = filled(get("wingtip_L", i)) - filled(get("shoulder_L", i))
        R = np.stack((fwd, sign * left, UP))
        s = unit(d) @ R.T
        fold = np.linalg.norm(d, axis=1) / size[bird]
        body = (bill + rump) / 2 @ np.stack((fwd, left, UP)).T
        series = dict(s=s, c=None, body=body, fold=np.minimum(fold, 1), pitch=elevation(axis))
        fps = float(info.fps[i])
        hz = k.freq_wb[:, i]
        period = fps / np.nanmedian(hz) if np.isfinite(hz).any() else fps / 19
        ok = np.isfinite(s).all(1)
        if ok.sum() < period:
            continue
        seen = np.flatnonzero(np.isfinite(body).all(1))
        way = (body[seen[-1]] - body[seen[0]]) / size[bird] * period / max(1, seen[-1] - seen[0])
        series = on_path(series, path_angle(way[0], way[2]))
        marks = minima(series["s"] @ stroke_axis(series["s"]), 0.65 * period)
        for a, b in zip(marks[:-1], marks[1:]):
            if 0.65 * period < b - a < 1.5 * period:
                beats.cut("songbird", "flycatcher %d" % bird, series, a, b, fps, size[bird])


def hummingbirds(data, beats):
    """Anna's hummingbirds at a feeder, hovering and turning, 1000 frames a
    second; the authors marked the frames where each stroke turns."""
    root = data / "4975036/x/Data/Digitized_Points"
    birds = collections.defaultdict(list)
    for p in sorted(root.glob("*/*/*xyzpts.csv")):
        X = np.genfromtxt(p, delimiter=",", skip_header=1)
        ps = list(p.parent.glob("*ps.csv"))
        if X.ndim != 2 or not ps:
            continue
        lines = ps[0].read_text().replace("\r", "\n").split("\n")
        marks = [int(float(v)) - 1 for v in lines[1].split(",") if v.strip()]
        birds[p.parts[-3]].append((X[:, :30].reshape(len(X), 10, 3) / 1000, marks))
    for bird, trials in sorted(birds.items()):
        reach = [np.linalg.norm(P[:, [1, 4]] - P[:, [0, 3]], axis=2) for P, _ in trials]
        size = float(np.nanpercentile(np.concatenate(reach), 95))
        for P, marks in trials:
            r_sho, r_tip, r_lead, l_sho, l_tip, l_lead, head, tail, r_back, l_back = (P[:, i] for i in range(10))
            body = (head + tail + r_back + l_back) / 4
            for a, sup, b in zip(marks[0::2], marks[1::2], marks[2::2]):
                if not (0 <= a < sup < b < len(P) and 12 < b - a < 45):
                    continue
                fwd = level(np.nanmean((head - tail)[a : b + 1], 0))
                left = np.cross(UP, fwd)
                sign = 1 if np.nanmean((l_sho - r_sho) @ left) > 0 else -1
                both, chords, folds = [], [], []
                for sho, tip, lead, side in ((l_sho, l_tip, l_lead, sign), (r_sho, r_tip, r_lead, -sign)):
                    R = np.stack((fwd, side * left, UP))
                    span = unit(tip - sho)
                    both.append(span @ R.T)
                    # their third point lies on the trailing edge
                    chords.append(unit(across(sho - lead, span)) @ R.T)
                    folds.append(np.linalg.norm(tip - sho, axis=1) / size)
                series = dict(
                    s=unit(both[0] + both[1]),
                    c=unit(chords[0] + chords[1]),
                    body=body @ np.stack((fwd, left, UP)).T,
                    fold=np.minimum((folds[0] + folds[1]) / 2, 1),
                    pitch=elevation(head - tail),
                )
                who, share = "hummingbird " + bird, (sup - a) / (b - a)
                beats.cut("hummingbird", who, series, a, b, 1000, size, share=share)


HAWKMOTHS = ("AF", "EA", "HL", "PM", "SO")


def moths(data, beats):
    """Ten species of moth in a wind tunnel: the authors' third order Fourier
    fits to each wingstroke (Aiello et al. 2021, their equation 1)."""
    root = data / "5597913/x"
    wing = {}
    for p in sorted((root / "Raw morphological data/Individuals").glob("*.csv")):
        row = next(csv.DictReader(p.open()))
        wing["_".join(p.name.split("_")[:2])] = float(row["wingL"])
    t = np.arange(STEPS) / STEPS
    for p in sorted((root / "Raw kinematics data/Individuals").glob("*.mat")):
        m = scipy.io.loadmat(p, squeeze_me=True)
        who = "_".join(p.name.split("_")[:2])
        size, f = wing[who], float(m["f"])
        k = np.arange(4)[:, None]
        cos, sin = np.cos(2 * np.pi * k * t), np.sin(2 * np.pi * k * t)
        series = lambda q: m["a_" + q] @ cos + m["b_" + q] @ sin
        # what a periodic velocity moves, its mean left out
        summed = lambda q: m["a_" + q][1:] @ (sin[1:] / k[1:]) - m["b_" + q][1:] @ (cos[1:] / k[1:])
        moved = lambda q: summed(q) / (2 * np.pi * f)
        phi, theta, alpha, beta = (series(q) for q in ("phi", "theta", "alpha", "beta"))
        zero = np.zeros(STEPS)
        d = np.stack((np.cos(beta), zero, -np.sin(beta)), 1)  # downstroke, in the stroke plane
        n = np.stack((np.sin(beta), zero, np.cos(beta)), 1)  # out of it, upward
        y = np.array((0.0, 1.0, 0.0))
        level = np.cos(phi)[:, None] * y - np.sin(phi)[:, None] * d
        s = np.cos(theta)[:, None] * level + np.sin(theta)[:, None] * n
        c = np.cos(alpha)[:, None] * d + np.sin(alpha)[:, None] * n
        # turn the beat so that it starts where the stroke does, like the birds'
        q = s @ stroke_axis(s)
        first = (bottom(-q) * STEPS + np.arange(STEPS)) % STEPS

        def turned(v):
            v = v if v.ndim == 2 else v[:, None]
            return at(np.concatenate((v, v[:2])), first)

        forward, climb = float(m["a_u"][0]) / (f * size), -float(m["a_w"][0]) / (f * size)  # down is positive
        angle = path_angle(forward, climb)
        body = np.stack((moved("u") / size, zero, -moved("w") / size), 1)
        body, s, c = (tipped(v, angle) for v in (body, s, c))
        beats.add(
            "hawkmoth" if who[:2] in HAWKMOTHS else "silkmoth",
            "moth " + who,
            unit(turned(s)),
            turned(c),
            np.ones(STEPS),
            turned(body)[:, 2],
            turned(body)[:, 0],
            turned(series("chi"))[:, 0] - angle,
            f,
            size,
            math.hypot(forward, climb),
            climb,
        )


def sheet(path, name):
    """Columns of numbers of one worksheet, by their heading."""
    z = zipfile.ZipFile(path)
    words = [
        "".join(re.findall(r"<t[^>]*>([^<]*)</t>", s))
        for s in re.findall(r"<si>(.*?)</si>", z.read("xl/sharedStrings.xml").decode(), re.S)
    ]
    columns = collections.defaultdict(list)
    text = z.read("xl/worksheets/%s.xml" % name).decode()
    cells = re.findall(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', text, re.S)
    for col, attr, body in cells:
        v = re.search(r"<v>([^<]*)</v>", body or "")
        if v:
            columns[col].append(words[int(v[1])] if 't="s"' in attr else float(v[1]))
    return {v[0]: np.array(v[1:], float) for v in columns.values() if isinstance(v[0], str)}


def butterfly(data, beats):
    """One measured beat of a blue tiger butterfly (Tirumala septentrionis), the
    mean the authors publish: flap, sweep and pitch about the body, and the
    body's angle and velocity. 11.03 Hz and a 45.25 mm wing from their Table 1."""
    path = data / "5154363/Lin_et_al_2021_kinematics_data.xlsx"
    k, v = sheet(path, "sheet1"), sheet(path, "sheet2")
    hz, size = 11.03, 0.04525
    n = len(k["Experiment (Flap)"])
    t = np.arange(STEPS) / STEPS * n
    loop = lambda a: at(np.concatenate((a, a[:3]))[:, None], t)[:, 0]
    angle_of = lambda c: np.radians(loop(k["Experiment (" + c + ")"]))
    pitch, sweep, flap, body = map(angle_of, ("pitch", "Sweep", "Flap", "Body"))
    s = np.stack((np.sin(sweep), np.cos(sweep) * np.cos(flap), np.cos(sweep) * np.sin(flap)), 1)
    ahead = unit(across(np.broadcast_to((1.0, 0.0, 0.0), s.shape), s))
    c = np.cos(pitch)[:, None] * ahead + np.sin(pitch)[:, None] * unit(np.cross(ahead, s))

    def levelled(u):  # from the body's axes to level ones
        cb, sb = np.cos(body), np.sin(body)
        return np.stack((cb * u[:, 0] - sb * u[:, 2], u[:, 1], sb * u[:, 0] + cb * u[:, 2]), 1)

    vx, vy = loop(v["Experiment (Vx)"]), loop(v["Experiment (Vy)"])
    forward, climb = vx.mean() / (hz * size), vy.mean() / (hz * size)
    angle = path_angle(forward, climb)
    s, c = tipped(levelled(s), angle), tipped(levelled(c), angle)

    def moved(a):
        a = a - a.mean()
        p = np.cumsum(a) - a / 2
        return (p - p.mean()) / (STEPS * hz * size)

    way = tipped(np.stack((moved(vx), np.zeros(STEPS), moved(vy)), 1), angle)
    q = s @ stroke_axis(s)
    order = (np.arange(STEPS) + int(np.argmin(q))) % STEPS
    beats.add(
        "butterfly",
        "butterfly mean",
        s[order],
        c[order],
        np.ones(STEPS),
        way[order, 2],
        way[order, 0],
        body[order] - angle,
        hz,
        size,
        math.hypot(forward, climb),
        climb,
    )


def main(downloads, out):
    data = Path(downloads)
    beats = Beats()
    for make in (doves, flycatchers, hummingbirds, moths, butterfly):
        make(data, beats)
    r = {k: np.array(v) for k, v in beats.rows.items()}
    x = r["x"]
    # the flycatchers' chord: the doves' at the same moment, laid across the wing
    dove = unit(x[r["kind"] == KINDS.index("dove")][:, :, 3:6].mean(0))
    songbird = r["kind"] == KINDS.index("songbird")
    x[songbird, :, 3:6] = unit(across(dove, x[songbird, :, :3]))
    np.savez_compressed(out, **{**r, "x": x.astype(np.float32)})
    for i, name in enumerate(KINDS):
        m = r["kind"] == i
        if not m.any():
            continue
        el = np.degrees(np.arcsin(np.clip(x[m][:, :, 2], -1, 1)))
        sw = np.degrees(np.arcsin(np.clip(x[m][:, :, 0], -1, 1)))
        # the chord's angle above level, about the wing
        tw = np.degrees(np.arcsin(np.clip(x[m][:, :, 5], -1, 1)))
        q = lambda v: "%.3g/%.3g/%.3g" % tuple(np.percentile(v, [10, 50, 90]))
        print(
            f"{name:12s} beats {m.sum():4d} animals {len(set(r['animal'][m])):3d} hz {q(r['hz'][m])}"
            f" wing m {q(r['size'][m])} share {q(r['share'][m])} forward {q(r['forward'][m])}"
            f" climb {q(r['climb'][m])}"
        )
        print(
            f"{'':12s} tip elevation {q(el.min(1))} .. {q(el.max(1))} sweep {q(sw.min(1))} .. {q(sw.max(1))}"
            f" chord up: down {q(tw[:, 8])} up {q(tw[:, 24])} fold min {q(x[m][:, :, 6].min(1))}"
            f" rise span {q(np.ptp(x[m][:, :, 7], axis=1))} surge span {q(np.ptp(x[m][:, :, 8], axis=1))}"
        )
    print("dropped", dict(beats.dropped))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
