"""Close encounters between two moving things, cut from recorded tracks.

    python -I avoid_data.py --data DIR --out DIR

DIR holds jack/DataS{1,2}.txt (jackdaw flocks, https://zenodo.org/records/5007024,
CC0) and ped/Exp*.txt (people crossing, https://zenodo.org/records/6374768,
CC0). Writes OUT/jackdaw.npz and OUT/pedestrian.npz.

An encounter is the moment when two tracked individuals, going straight on,
would be nearest to each other one second later, and near enough. Each of the two
sees the other at a relative place and velocity (the cue, in its own heading's
frame); then its departure from the straight way is read over two seconds (the
example). Everything is level: x along the own
heading, z across. Lengths are in body sizes, speeds in sqrt(g * size). The
mirror image of each example is added. Nothing is made up.
"""

import argparse
import collections
from pathlib import Path

import numpy as np

G = 9.81
STEPS, SECONDS, LEAD = 48, 2.0, 1.0
# size: the width that has to miss the other one (wing span, shoulders).
# near: how near the straight ways must pass for it to count, metres.
# past: seconds of track before the moment, from which its velocity is fitted.
KINDS = {
    "jackdaw": {"size": 0.67, "near": 3.0, "past": 0.25, "slowest": 3.0, "lag": 0.0},
    "pedestrian": {"size": 0.45, "near": 1.5, "past": 0.6, "slowest": 0.4, "lag": 0.16},
}


def jackdaws(data):
    """{flock: {bird: (t, xy level, height)}}, one clock per flock."""
    out = {}
    for name in ("DataS1", "DataS2"):
        flock, birds = name, collections.defaultdict(list)
        for line in (data / "jack" / (name + ".txt")).read_text(encoding="latin1").splitlines():
            if line.startswith("*"):
                flock = name + " " + line.strip("* \r")
                continue
            s = line.split()
            if len(s) != 12:
                continue
            try:
                v = [float(a) for a in s]
            except ValueError:
                continue
            birds[flock, int(v[0])].append(v[1:])
        for (fl, i), rows in birds.items():
            r = np.array(rows)  # x y z t ...
            r = r[np.argsort(r[:, 3])]
            if np.isfinite(r[:, :4]).all():
                out.setdefault(fl, {})[i] = (r[:, 3], r[:, :2], r[:, 2])
    return out


def pedestrians(data):
    """{experiment: {person: (t, xy, height)}}; 25 frames a second, centimetres."""
    out = {}
    for path in sorted((data / "ped").glob("Exp*.txt")):
        who = collections.defaultdict(list)
        for line in path.read_text(errors="replace").splitlines():
            s = line.split()
            if len(s) < 5:
                continue
            who[s[0], s[1]].append((float(s[2]) / 25, float(s[3]) / 100, float(s[4]) / 100))
        people = {}
        for key, rows in who.items():
            r = np.array(rows)
            r = r[np.argsort(r[:, 0])]
            # A head sways with each step: a short moving average takes that out.
            k = 9
            if len(r) < 3 * k:
                continue
            pad = np.pad(r[:, 1:], ((k // 2, k // 2), (0, 0)), "reflect", reflect_type="odd")
            xy = np.stack([np.convolve(pad[:, c], np.ones(k) / k, "valid") for c in range(2)], 1)
            people[key] = (r[:, 0], xy, np.zeros(len(r)))
        out[path.stem] = people
    return out


def at(track, times):
    t, xy, h = track
    return np.stack((np.interp(times, t, xy[:, 0]), np.interp(times, t, xy[:, 1]), np.interp(times, t, h)), 1)


def covers(track, a, b, hole=0.1):
    t = track[0]
    if t[0] > a + 1e-3 or t[-1] < b - 1e-3:
        return False
    inside = t[max(np.searchsorted(t, a) - 1, 0) : np.searchsorted(t, b) + 1]
    return len(inside) > 1 and np.diff(inside).max() <= hole


def state(track, t0, past, lag):
    """Place and velocity at t0 from the track up to t0 - lag only."""
    times = np.linspace(t0 - lag - past, t0 - lag, 9)
    p = at(track, times)
    d = times - times.mean()
    v = d @ (p - p.mean(0)) / (d @ d)
    return p.mean(0) + v * (t0 - times.mean()), v


def encounters(groups, kind):
    size, near, past, lag = kind["size"], kind["near"], kind["past"], kind["lag"]
    unit_v = np.sqrt(G * size)
    times = np.linspace(0, SECONDS, STEPS)
    rows = collections.defaultdict(list)
    for number, (name, group) in enumerate(sorted(groups.items())):
        ids = sorted(group)
        for ai, a in enumerate(ids):
            for b in ids[ai + 1 :]:
                A, B = group[a], group[b]
                lo, hi = max(A[0][0], B[0][0]), min(A[0][-1], B[0][-1])
                if hi - lo < past + SECONDS:
                    continue
                # The moment is chosen from the past alone, as a scene would choose
                # it: the straight ways will be nearest in LEAD seconds. Picking
                # it by the closest approach that did happen would hand the
                # answer to the question.
                grid = np.arange(lo + past + lag, hi - SECONDS, 0.04)
                if len(grid) < 2:
                    continue
                r = at(B, grid) - at(A, grid)
                v = ((at(B, grid) - at(B, grid - past)) - (at(A, grid) - at(A, grid - past))) / past
                # Where they are now, not where the middle of the fit was.
                ahead = -(r * v).sum(1) / np.maximum((v * v).sum(1), 1e-9)
                miss = np.linalg.norm(r + v * np.maximum(ahead, 0)[:, None], axis=1)
                taken = -1e9
                for i in np.flatnonzero((ahead[:-1] > LEAD) & (ahead[1:] <= LEAD) & (miss[1:] < near)) + 1:
                    t0 = grid[i]
                    if t0 - taken < SECONDS:
                        continue
                    if not (covers(A, t0 - past - lag, t0 + SECONDS) and covers(B, t0 - past - lag, t0 + SECONDS)):
                        continue
                    pa, va = state(A, t0, past, lag)
                    pb, vb = state(B, t0, past, lag)
                    # A real approach, not two that keep company.
                    if np.linalg.norm(vb - va) * LEAD < size or (pb - pa) @ (vb - va) >= 0:
                        continue
                    if min(np.hypot(*va[:2]), np.hypot(*vb[:2])) < kind["slowest"]:
                        continue
                    taken = t0
                    closest = np.linalg.norm(at(A, t0 + times) - at(B, t0 + times), axis=1).min()
                    # What the whole company does (a flock wheels as one) is not
                    # a way of giving way: it is taken off both.
                    common = np.zeros((STEPS, 3))
                    others = [
                        group[o]
                        for o in ids
                        if o not in (a, b) and kind is KINDS["jackdaw"] and covers(group[o], t0 - past - lag, t0 + SECONDS)
                    ]
                    if len(others) >= 4:
                        dev = []
                        for o in others:
                            p, v = state(o, t0, past, lag)
                            if np.linalg.norm(p - pa) < 25:
                                dev.append(at(o, t0 + times) - p - times[:, None] * v)
                        if len(dev) >= 4:
                            common = np.median(dev, 0)
                    for me, you, p, v, q, w, k in ((A, B, pa, va, pb, vb, a), (B, A, pb, vb, pa, va, b)):
                        h = v[:2] / np.hypot(*v[:2])
                        turn = np.array([h, [-h[1], h[0]]])  # rows: along, across
                        dev = at(me, t0 + times) - p - times[:, None] * v - common
                        path = dev[:, :2] @ turn.T / size
                        path -= path[0]
                        cue = np.r_[turn @ (q - p)[:2] / size, turn @ (w - v)[:2] / unit_v]
                        for mirror in (1, -1):
                            rows["x"].append(path * (1, mirror))
                            rows["cue"].append(cue * (1, mirror, 1, mirror))
                            rows["group"].append(number)
                            rows["event"].append((number, a, b, round(float(t0), 2)))
                        rows["miss"] += [closest / size] * 2
    x = np.array(rows["x"], np.float32)[:, :, None]
    cue = np.array(rows["cue"], np.float32)
    # Drop what only a tracking fault does: far from anything a body manages.
    ok = np.abs(x).max((1, 2, 3)) < np.quantile(np.abs(x).max((1, 2, 3)), 0.995)
    group = np.array(rows["group"])
    return {
        "x": x[ok],
        "cue": cue[ok],
        "group": group[ok],
        "event": np.unique([str(e) for e in rows["event"]], return_inverse=True)[1][ok],
        "miss": np.array(rows["miss"], np.float32)[ok],
        "names": np.array(sorted(groups)),
        "size": size,
    }


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for name, read in (("jackdaw", jackdaws), ("pedestrian", pedestrians)):
        got = encounters(read(args.data), KINDS[name])
        np.savez_compressed(args.out / (name + ".npz"), **got)
        x, cue = got["x"], got["cue"]
        print(name, len(x), "examples; per group", np.bincount(got["group"], minlength=len(got["names"])).tolist())
        print("  cue 1/50/99", np.round(np.quantile(cue, [0.01, 0.5, 0.99], axis=0), 2).tolist())
        print("  departure rms at 0.5, 1, 2 s (along, across)", [np.round(np.sqrt((x[:, i, 0] ** 2).mean(0)), 2).tolist() for i in (12, 24, 47)])
        # Is there giving way at all? Departure against the side and nearness
        # the straight ways would have led to.
        m = cue[:, :2] + cue[:, 2:] * np.sqrt(G * float(got["size"])) / float(got["size"]) * LEAD
        far = np.linalg.norm(m, axis=1)
        away = -m / np.maximum(far, 1e-6)[:, None]
        for lo, hi in ((0, 1), (1, 2), (2, 4), (4, 99)):
            k = (far >= lo) & (far < hi)
            if k.sum():
                push = (x[k][:, :, 0] * away[k][:, None]).sum(2)
                print(f"  predicted miss {lo}..{hi}: n {k.sum()} push away at 1 s {push[:, 24].mean():+.3f} at 2 s {push[:, 47].mean():+.3f}; actual miss {np.median(got['miss'][k]):.2f}")


if __name__ == "__main__":
    main()
