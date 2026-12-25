"""Bars of a waltz from the tracked joints of a filmed couple.

    python -I waltz_bars.py JOINTS_DIR bars.npz

JOINTS_DIR holds <film>.npz of waltz_track.py. One fixed camera sees the pair
turn, so what it cannot see at one moment (how far they lean toward the lens) it
sees a quarter turn later. In order:

- who is who: the man's shoulders are the higher ones; a cheapest path over the
  film keeps both apart where they hide each other;
- the scale at every place on the floor, from the man's height against the row
  his lower ankle stands on (he is taken to be 1.36 m from ankle to shoulder);
- which way he faces, from the signed widths of both pairs of shoulders and how
  far she is to his side in the picture;
- the bar, from the rise of both, which peaks at one clear rate a film; phase 0
  is where the pair is lowest on average;
- the lean, along the line from him to her and across it: what the camera saw,
  shared between the two directions by a smooth curve over the bar that holds for
  the whole film, and then by what is left of each moment.
"""

import sys
from pathlib import Path

import numpy as np

FPS = 30000 / 1001
N = 32  # moments of a bar
CHANNELS = [
    "turn",  # of the pair, less an even turn, radians, positive the way they turn
    "his rise", "her rise",  # of the shoulders over the film's mean, meters
    "his lean on", "his lean out", "her lean on", "her lean out",
    # of the trunk from hips to shoulders, meters over a trunk of about half a
    # meter: on is from him to her, out is the side the turn throws them to
]
FILMS = {
    # frames in which they dance, name
    "058": (165, 935, "mid"),
    "062": (170, 1195, "late"),
    "076": (170, 1080, "standard"),
    "047": (560, 945, "slow"),
}
SHOULDERS, HIPS, ANKLES = [5, 6], [11, 12], [15, 16]


# --- who is who --------------------------------------------------------------


def people(path):
    d = np.load(path)
    out = []
    for key, score in zip(d["key"], d["score"]):
        found = []
        for p, s in sorted(zip(key, score), key=lambda t: -t[1][[5, 6, 11, 12, 15, 16]].mean()):
            if np.isnan(p[0, 0]) or s[[5, 6, 11, 12]].mean() < 0.35:
                continue
            if all(np.abs(p[[5, 6, 11, 12]] - q[[5, 6, 11, 12]]).mean() > 3 for q, _ in found):
                found.append((p, s))
        out.append(found)
    return out


def assign(found):
    """The cheapest path through (man, lady), either of whom may be hidden."""
    spot = lambda p: np.r_[p[SHOULDERS].mean(0), p[HIPS].mean(0)]
    states, back, best = [], [], None
    for k, seen in enumerate(found):
        m = range(-1, len(seen))
        state = [(a, b) for a in m for b in m if a != b or a == -1]
        cost = np.zeros(len(state))
        for x, (a, b) in enumerate(state):
            cost[x] = 6 * (a < 0) + 6 * (b < 0) + sum(4 * (1 - seen[q][1].mean()) for q in (a, b) if q >= 0)
            if a >= 0 and b >= 0:
                lower = seen[b][0][SHOULDERS, 1].mean() - seen[a][0][SHOULDERS, 1].mean()
                cost[x] += 0.6 * max(0, 8 - lower)
        if best is not None:
            step = np.zeros((len(state), len(states[-1])))
            for x, pair in enumerate(state):
                for y, before in enumerate(states[-1]):
                    for q, r in zip(pair, before):
                        if q >= 0 and r >= 0:
                            step[x, y] += min(12, np.abs(spot(seen[q][0]) - spot(found[k - 1][r][0])).mean())
                        elif (q >= 0) != (r >= 0):
                            step[x, y] += 2
            total = step + best[None]
            back.append(total.argmin(1))
            cost += total.min(1)
        best = cost
        states.append(state)
    key = np.full((len(found), 2, 17, 2), np.nan)
    x = int(best.argmin())
    for k in range(len(found) - 1, -1, -1):
        for who, q in enumerate(states[k][x]):
            if q >= 0:
                key[k, who] = found[k][q][0]
        if k:
            x = back[k - 1][x]
    return key


# --- heading -----------------------------------------------------------------


def second(n):
    d = np.zeros((n - 2, n))
    k = np.arange(n - 2)
    d[k, k], d[k, k + 1], d[k, k + 2] = 1, -2, 1
    return d


def smooth(y, weight, stiff):
    d = second(len(y))
    return np.linalg.solve(np.diag(weight) + stiff * d.T @ d, weight * np.nan_to_num(y))


def follow(c, s, angles=72, fastest=8, change=6.0):
    """The path of an angle and its speed through (cos, sin) seen with gaps."""
    grid = 2 * np.pi * np.arange(angles) / angles
    speeds = np.arange(-fastest, fastest + 1) / 2  # cells a frame
    loss = lambda e: np.nan_to_num(np.minimum(np.square(e / 0.3), 6))
    cost = sum(loss(q[:, None] - np.cos(grid)[None]) for q in c) + loss(s[:, None] - np.sin(grid)[None])
    n, v = len(s), len(speeds)
    fine = 2 * angles
    cost = np.repeat(cost, 2, 1)  # half cells, so that speeds are whole
    best, back = np.repeat(cost[0][:, None], v, 1), np.zeros((n, fine, v), np.int16)
    jump = change * np.square(speeds[:, None] - speeds[None])
    for k in range(1, n):
        total = best[:, None, :] + jump[None]  # state, new speed, old speed
        pick = total.argmin(2)
        value = np.take_along_axis(total, pick[..., None], 2)[..., 0]
        for j, q in enumerate((2 * speeds).astype(int)):
            value[:, j], back[k, :, j] = np.roll(value[:, j], q), np.roll(pick[:, j], q)
        best = value + cost[k][:, None]
    a, j = np.unravel_index(best.argmin(), best.shape)
    path = np.zeros(n)
    turned = 0
    trail = []
    for k in range(n - 1, -1, -1):
        trail.append(a)
        if k:
            older = back[k, a, j]
            a, j = (a - int(2 * speeds[j])) % fine, older
    path = np.unwrap(2 * np.pi * np.array(trail[::-1]) / fine)
    return path


def heading(c, s):
    """Refines follow() over all sightings, and finds the constant angles between them."""
    phi = follow(c, s)
    d = second(len(phi))
    stiff = 12 * d.T @ d
    off = np.zeros(3)
    for _ in range(40):
        e = np.stack([c[0] - np.cos(phi + off[0]), c[1] - np.cos(phi + off[1]), s - np.sin(phi + off[2])], 1)
        slope = np.stack([-np.sin(phi + off[0]), -np.sin(phi + off[1]), np.cos(phi + off[2])], 1)
        weight = np.where(np.isnan(e), 0, 1 / (1 + (e / 0.3) ** 2))
        e = np.nan_to_num(e)
        phi = phi + np.linalg.solve(
            np.diag((weight * slope**2).sum(1) + 1e-6) + stiff, (weight * slope * e).sum(1) - stiff @ phi
        )
        step = (weight * slope * e).sum(0) / np.maximum((weight * slope**2).sum(0), 1e-6)
        off += 0.5 * (step - step.mean())
    return phi, off, np.nanstd(e, 0)


# --- a film ------------------------------------------------------------------


def film(path, first, last):
    key = assign(people(path))[first:last]
    n, t = len(key), np.arange(last - first) / FPS
    shoulder, hip = key[:, :, SHOULDERS].mean(2), key[:, :, HIPS].mean(2)
    low = np.where(np.isnan(key[:, :, 15, 1]), np.nan, np.fmax(key[:, :, 15, 1], key[:, :, 16, 1]))
    seen = ~np.isnan(low)
    # pixels from his ankle to his shoulder by where he stands
    a, tall = np.c_[np.ones(n), low[:, 0]][seen[:, 0]], (low[:, 0] - shoulder[:, 0, 1])[seen[:, 0]]
    for _ in range(8):
        size = np.linalg.lstsq(a, tall, rcond=None)[0]
        off = np.abs(tall - a @ size)
        keep = off < 2 * np.median(off) + 0.5
        a, tall = a[keep], tall[keep]
    ground = smooth(np.nanmean(low, 1), (seen.any(1)).astype(float), 3000.0)
    scale = (size[0] + size[1] * ground) / 1.36  # pixels a meter
    wide = lambda who: (key[:, who, 5, 0] - key[:, who, 6, 0]) / scale
    apart = (shoulder[:, 1, 0] - shoulder[:, 0, 0]) / scale
    unit = lambda v, q: v / np.nanpercentile(np.abs(v), q)
    phi, angles, left = heading([unit(wide(0), 92), -unit(wide(1), 92)], unit(apart, 90))
    # nearer the lens a dancer stands lower in the picture: half the distance
    # between them, in pixels a meter, from their ankles
    near = np.cos(phi)[:, None] * scale[:, None] * np.array([-1.0, 1.0])
    e = low - ground[:, None]
    ok = seen & (np.abs(e) < 8)
    deep = (near * e)[ok].sum() / (near**2)[ok].sum()
    rise = (ground[:, None] + deep * near - shoulder[:, :, 1]) / scale[:, None]
    lean = (shoulder[:, :, 0] - hip[:, :, 0]) / scale[:, None]
    return dict(t=t, phi=phi, rise=rise, lean=lean, x=shoulder[:, :, 0], left=left, angles=angles, deep=deep)


def tempo(t, rise):
    """The rate of the bar and its phase, from the rise of both."""
    y = np.nanmean(level(rise, t * 0.85), 1)
    ok = ~np.isnan(y)
    y = np.where(ok, y, 0)
    rates = np.linspace(0.6, 1.0, 801)
    power = np.abs((y[None] * np.exp(-2j * np.pi * rates[:, None] * t[None])).sum(1))
    rate = rates[power.argmax()]
    turn = np.exp(-2j * np.pi * rate * t) * y
    window = np.exp(-0.5 * ((t[:, None] - t[None]) * rate / 1.6) ** 2)
    drift = np.unwrap(np.angle(window @ turn))
    return rate, rate * t + drift / (2 * np.pi), power.max() / np.median(power)


def level(rise, bar):
    """The rise over its own level of the bars around it: the camera was tilted a
    little in the middle of one film, and the floor is not found to a centimeter."""
    near = np.exp(-0.5 * ((bar[:, None] - bar[None]) / 1.2) ** 2)
    ok = np.isfinite(rise)
    mean = (near @ np.where(ok, rise, 0)) / (near @ ok)
    return rise - mean


def waves(phase, order):
    k = np.arange(1, order + 1)
    return np.c_[np.ones(len(phase)), np.cos(2 * np.pi * phase[:, None] * k), np.sin(2 * np.pi * phase[:, None] * k)]


def lean_of(f, bar, sense, order=6):
    """Both directions of both trunks. What a film shares repeats every two bars."""
    n = len(bar)
    on, out = np.sin(f["phi"]), sense * np.cos(f["phi"])
    w = waves(bar / 2, order)
    d = second(n)
    result = []
    for who in (0, 1):
        y = f["lean"][:, who]
        ok = np.isfinite(y)
        # (verticals lean outward toward the edges of a picture taken from above)
        a = np.c_[w * on[:, None], w * out[:, None], (f["x"][:, who] - 160) / 160]
        ridge = 1.0 * np.eye(a.shape[1])
        for _ in range(6):
            c = np.linalg.solve(a[ok].T @ a[ok] + ridge, a[ok].T @ y[ok])
            e = y - a @ c
            ok = np.isfinite(y) & (np.abs(e) < 3 * np.nanstd(e[ok]))
        m = w.shape[1]
        shared = np.stack([w @ c[:m], w @ c[m : 2 * m]], 1)
        e = np.where(ok, e, 0)
        # what is left, laid on the direction the lens saw, smooth over a few frames
        g = np.zeros((2 * n, 2 * n))
        i = np.arange(n)
        g[i, i], g[i, n + i], g[n + i, i], g[n + i, n + i] = ok * on**2, ok * on * out, ok * on * out, ok * out**2
        stiff = 20 * d.T @ d + 0.25 * np.eye(n)
        g[:n, :n] += stiff
        g[n:, n:] += stiff
        own = np.linalg.solve(g, np.r_[e * on, e * out]).reshape(2, n).T
        result.append(shared + own)
    return np.concatenate(result, 1)


def main(source, target):
    rows, cues, films, bars_of = [], [], [], []
    first_apart, unit = None, np.array([0.2, 0.05, 0.05, 0.02, 0.02, 0.02, 0.02])
    for number, (name, (first, last, style)) in enumerate(FILMS.items()):
        f = film(Path(source) / (name + ".npz"), first, last)
        rate, bar, clear = tempo(f["t"], f["rise"])
        f["rise"] = level(f["rise"], bar)
        fold = waves(bar, 6)
        # phase 0: where the pair is lowest over the film
        y = np.nanmean(f["rise"], 1)
        ok = np.isfinite(y)
        curve = np.linalg.lstsq(fold[ok], y[ok], rcond=None)[0]
        p = np.arange(400) / 400
        bar = bar - p[(waves(p, 6) @ curve).argmin()]
        speed = np.gradient(f["phi"], f["t"])
        slow = smooth(speed, np.ones(len(speed)), 3e5)
        sense = np.sign(slow)
        d = second(len(bar))
        lean = lean_of(f, bar, sense)
        rise = np.stack([smooth(f["rise"][:, w], np.isfinite(f["rise"][:, w]) * 1.0, 2.0) for w in (0, 1)], 1)
        there = np.isfinite(f["rise"])
        phi = f["phi"]
        made = 0
        for b in range(int(np.ceil(bar[0])), int(np.floor(bar[-1]))):
            at = np.interp(b + np.arange(N) / N, bar, np.arange(len(bar)))
            ends = np.interp([b, b + 1], bar, np.arange(len(bar)))
            read = lambda v: np.interp(at, np.arange(len(bar)), v)
            inside = slice(int(ends[0]), int(ends[1]) + 1)
            if there[inside].mean(0).min() < 0.45:  # one of them was hidden for most of it
                continue
            whole = np.interp(ends, np.arange(len(bar)), phi)
            turned = whole[1] - whole[0]
            way = np.sign(turned) if abs(turned) > 0.5 else 1.0
            if abs(turned) > 0.5 and way != sense[inside].mean().round():
                continue
            even = whole[0] + turned * np.arange(N) / N
            flip = way * sense[inside.start]
            rows.append(np.stack([way * (read(phi) - even), read(rise[:, 0]), read(rise[:, 1]), read(lean[:, 0]),
                                  flip * read(lean[:, 1]), read(lean[:, 2]), flip * read(lean[:, 3])], 1))
            cues.append([abs(turned), rate, b % 2, way])
            films.append(number)
            bars_of.append(b)
            made += 1
        x = np.array(rows[-made:])
        c = np.array(cues[-made:])
        # which of two bars is the first one is the same in every film
        apart = x[c[:, 2] == 0].mean(0) - x[c[:, 2] == 1].mean(0)
        if first_apart is None:
            first_apart = apart
        elif (apart / unit * first_apart / unit).sum() < 0:
            c[:, 2] = 1 - c[:, 2]
            cues[-made:] = c.tolist()
        print(f"{style:9s} bars {made:2d}  {60 * rate:.1f} a minute (peak {clear:.0f} x)  turn a bar {np.median(c[:, 0]):.2f}"
              f"  heading misses {np.round(f['left'], 2)}  depth {f['deep']:.2f}")
        half = [x[c[:, 2] == q].mean(0) for q in (0, 1)]
        for q, title in enumerate(CHANNELS):
            m = x[..., q].mean(0)
            print(f"   {title:13s} swing {np.ptp(m):.3f}  low at {m.argmin() / N:.2f} high at {m.argmax() / N:.2f}"
                  f"  one bar from the mean {x[..., q].std(0).mean():.3f}  halves apart {np.abs(half[0][:, q] - half[1][:, q]).mean():.3f}")
    np.savez(target, x=np.array(rows, np.float32), cue=np.array(cues, np.float32), film=np.array(films), bar=np.array(bars_of),
             styles=[v[2] for v in FILMS.values()], channels=CHANNELS)
    print(len(rows), "bars")


if __name__ == "__main__":
    main(*sys.argv[1:3])
