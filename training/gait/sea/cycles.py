"""Cut the marked and tracked recordings into closed cycles.

    python -I training/gait/sea/cycles.py WORK

WORK holds what the trackers left (jelly_raw.npz, crab_*.npz, ...). Each animal
gets WORK/<animal>_cycles.npz: x (cycles x steps x 1 x channels), cue, group,
who (which individual) and channels (their names).
"""

import sys
from pathlib import Path

import numpy as np

STEPS = 32


def closed(v, at):
    """v (frames x n) from index at[0] to at[1], on STEPS phases, the drift from
    one end to the other taken out so that the cycle closes."""
    a, b = at
    t = a + (b - a) * np.arange(STEPS) / STEPS
    out = np.stack([np.interp(t, np.arange(len(v)), v[:, j]) for j in range(v.shape[1])], 1)
    end = np.array([np.interp(b, np.arange(len(v)), v[:, j]) for j in range(v.shape[1])])
    return out - np.outer(np.arange(STEPS) / STEPS, end - out[0])


def about_rest(x, k):
    """The first k channels as movement about each cycle's own middle; the
    middle (the animal's build and stance) comes back beside them."""
    x = np.array(x)
    rest = x[:, :, :k].mean(1)
    x[:, :, :k] -= rest[:, None]
    return x, rest


def smooth(x, k, harmonics):
    """The first k channels without the trackers' jitter."""
    wave = np.fft.rfft(x[:, :, :k], axis=1)
    wave[:, harmonics + 1 :] = 0
    x[:, :, :k] = np.fft.irfft(wave, x.shape[1], axis=1)
    return x


def mean_filter(v, n):
    k = np.ones(n) / n
    return np.convolve(np.pad(v, n // 2, mode="edge"), k, "valid")[: len(v)]


# --- jellyfish ----------------------------------------------------------------


def strokes(width, ok):
    """(start, end) of each stroke and refill: from the high at which the bell
    starts to close (it goes on to lose a tenth) to the next such high, or, where
    the clip has none, to where the bell is as wide again."""
    starts, high, low, closing = [], 0, 0, False
    for i in range(len(width)):
        if not ok[i]:
            continue
        if not closing:
            if width[i] >= width[high]:
                high = i
            elif width[i] < 0.9 * width[high]:
                starts.append(high)
                closing, low = True, i
        elif width[i] < width[low]:
            low = i
        elif width[i] > width[low] * 1.15:
            closing, high = False, i
    out = []
    for n, a in enumerate(starts):
        if n + 1 < len(starts):
            out.append((a, starts[n + 1]))
            continue
        low = a
        for i in range(a, len(width)):
            if not ok[i]:
                break
            if width[i] < width[low]:
                low = i
            if width[low] < 0.85 * width[a] and width[i] > 0.97 * width[a]:
                out.append((a, i))
                break
    return out


def jelly(work):
    raw = np.load(work / "jelly_raw.npz")
    x, cue, who = [], [], []
    for name in sorted(raw.files):
        r = raw[name]
        number, mid, apex, half = r[:, 0], r[:, 1], r[:, 2], r[:, 3]
        sides = r[:, 4:].reshape(len(r), 2, -1, 2)
        ok = (apex > 8) & (mid - half > 3) & (mid + half < 407)
        width = mean_filter(np.where(ok, half, np.nan_to_num(half)), 5)
        for a, b in strokes(width, ok):
            if not ok[a : b + 1].all() or not 800 < number[b] - number[a] < 2600:
                continue
            size = width[a : b + 1].max()
            seconds = (number[b] - number[a]) / 1000  # filmed at 1000 frames a second
            rise = (apex[a] - apex) / size
            total = rise[b] - rise[a]
            for side, sign in enumerate((-1, 1)):
                out = sign * (sides[:, side, :, 0] - mid[:, None]) / size
                down = (sides[:, side, :, 1] - apex[:, None]) / size
                v = np.concatenate((out, down, rise[:, None]), 1)
                v = np.stack([mean_filter(v[:, j], 3) for j in range(v.shape[1])], 1)
                c = closed(v, (a, b))
                k = out.shape[1]
                c = np.concatenate((c, np.full((STEPS, 1), total), np.full((STEPS, 1), seconds)), 1)
                c[:, 2 * k] -= c[0, 2 * k]
                x.append(c)
                cue.append([seconds])
                who.append(name)
    k = (x[0].shape[1] - 3) // 2
    channels = [f"out {i}" for i in range(k)] + [f"down {i}" for i in range(k)]
    channels += ["rise beyond steady", "rise per cycle", "seconds"]
    x, rest = about_rest(x, 2 * k)
    return x, cue, who, channels, {"all": rest.mean(0)}


# --- crabs --------------------------------------------------------------------

FPS = 25


def crab(work):
    """One side of the body over one stride: four tips and four knees, across
    the body (outward) and along it (to the claws), in half carapace widths."""
    x, cue, who, lead_all = [], [], [], []
    lags = []
    for path in sorted(work.glob("crab_?.npz")):
        z = np.load(path)
        name = path.stem.split("_")[1]
        tip, knee, seen = z[name + "_tip"], z[name + "_knee"], z[name + "_seen"]
        legs = [str(s) for s in z[name + "_legs"]]
        centre = z[name + "_centre"]
        front = z[name + "_front"] / np.linalg.norm(z[name + "_front"])
        right = np.array([-front[1], front[0]])  # picture y runs down
        unit = float(max(z[name + "_half"]))
        u = (tip - centre) @ right / unit  # + to the crab's right
        sides = sorted({l[0] for l in legs}, reverse=True)
        bouts = {}
        for side in sides:
            ids = [i for i, l in enumerate(legs) if l[0] == side]
            sign = 1 if side == "R" else -1
            v = np.concatenate(
                [
                    sign * u[:, ids],
                    (tip[:, ids] - centre) @ front / unit,
                    sign * (knee[:, ids] - centre) @ right / unit,
                    (knee[:, ids] - centre) @ front / unit,
                ],
                1,
            )
            v = np.stack([mean_filter(v[:, j], 3) for j in range(v.shape[1])], 1)
            # the alternating legs: second and fourth against third and fifth
            slow = np.stack([mean_filter(u[:, i], 31) for i in ids], 1)
            s = mean_filter(sign * ((u[:, ids] - slow) @ np.array([1, -1, 1, -1])) / 4, 5)
            up = [i + s[i] / (s[i] - s[i + 1]) for i in range(len(s) - 1) if s[i] <= 0 < s[i + 1]]
            bouts[side] = up
            for k, a in enumerate(up):
                later = [b for b in up[k + 1 :] if 14 <= b - a <= 45]
                if not later:
                    continue
                b = later[0]
                i, j = int(a), int(np.ceil(b))
                if j >= len(s) or seen[i:j][:, ids].mean() < 0.6 or seen[i:j][:, ids].mean(0).min() < 0.3:
                    continue
                if np.ptp(s[i:j]) < 0.08:
                    continue
                # walking direction: the swings are the quick strokes
                du = np.diff(u[max(0, i - 25) : j + 25][:, : len(legs)], axis=0)
                du = du - du.mean(0)
                skew = float((du**3).sum())
                to_right = skew > 0
                lead = (side == "R") == to_right
                # ground covered: how far a planted tip goes back, per stride
                w = v[i : j + 1, :4] * (1 if lead else -1)
                gone = float(np.mean(np.clip(-np.diff(w, axis=0), 0, None).sum(0)))
                if not 0.1 < gone < 2.0:
                    continue
                c = closed(v, (a, b))
                seconds = (b - a) / FPS
                extra = np.stack((np.full(STEPS, gone), np.full(STEPS, seconds)), 1)
                x.append(np.concatenate((c, extra), 1))
                cue.append([1.0 if lead else 0.0, gone / seconds])
                who.append(name)
        if len(sides) == 2:
            for a in bouts["R"]:
                nxt = [b for b in bouts["R"] if 14 <= b - a <= 45]
                other = [b for b in bouts["L"] if nxt and a <= b < nxt[0]]
                if other:
                    lags.append((other[0] - a) / (nxt[0] - a))
    turn = np.exp(2j * np.pi * np.array(lags)).mean() if lags else 1
    print("left side behind right, strides:", round(float(np.angle(turn) / (2 * np.pi)) % 1, 3), "agreement", round(float(abs(turn)), 2), "of", len(lags))
    channels = [f"{p} {a} leg {k}" for p, a in (("tip", "out"), ("tip", "ahead"), ("knee", "out"), ("knee", "ahead")) for k in (2, 3, 4, 5)]
    channels += ["ground per stride", "seconds"]
    x, rest = about_rest(x, 16)
    x = smooth(x, 16, 6)
    lead = np.array([c[0] for c in cue]) > 0.5
    return x, cue, who, channels, {"trailing": rest[~lead].mean(0), "leading": rest[lead].mean(0)}


# --- sea turtle ----------------------------------------------------------------

# the two printed records (figures 3 and 4), as pdfimages takes them out of the
# paper: where the axes are, in pixels
PRINTS = {
    "hatchling A": dict(file="turtle_fig3.png", dark=True, x0=84.5, second=31.22, force=(283.5, 0.509),
                        angle=(563.5, 1.597), panels=((12, 281), (300, 560)), right=549,
                        inset=(455, 495), label=(75, 20), words=(0, 0, 0)),
    "hatchling B": dict(file="turtle_fig4.png", dark=False, x0=284.0, second=75.78, force=(838.0, 1.488),
                        angle=(1657.0, 4.68), panels=((25, 833), (872, 1650)), right=1642,
                        inset=None, label=(220, 60), words=(320, 520, 180)),
}


def curve(mask, rows, x0, right, skip):
    """Top, middle and bottom of the printed line in each column."""
    out = np.full((right, 3), np.nan)
    for x in range(int(x0) + 4, right):
        y = np.flatnonzero(mask[rows[0] : rows[1], x]) + rows[0]
        if skip and x >= skip[0]:
            y = y[y < skip[1]]
        if len(y):
            out[x] = y.min(), (y.min() + y.max()) / 2, y.max()
    return out


def peaks_kept(c):
    """One value a column: the middle of the line, its far end at a turn."""
    v = c[:, 1].copy()
    for i in range(1, len(v) - 1):
        if v[i] <= v[i - 1] and v[i] <= v[i + 1]:
            v[i] = c[i, 0]
        elif v[i] >= v[i - 1] and v[i] >= v[i + 1]:
            v[i] = c[i, 2]
    return v


def turtle(work):
    """One flipper stroke, top to top: how high the front flipper is (radians
    above level) and the thrust on the tether."""
    from PIL import Image

    x, cue, who = [], [], []
    for name, p in PRINTS.items():
        grey = np.array(Image.open(work / p["file"]).convert("L"))
        mask = grey < 150 if p["dark"] else grey > 127
        # printed labels stand in the force panel: keep only the long traces there
        printed = unlabelled(mask, p["panels"][0], p["x0"], p["right"], *p["label"])
        left, right, row = p["words"]  # one line of words is crossed by two of the peaks
        printed[:row, left:right] = False
        force = curve(printed, p["panels"][0], p["x0"], p["right"], None)
        flip = curve(mask, p["panels"][1], p["x0"], p["right"], p["inset"])
        angle = (p["angle"][0] - peaks_kept(flip)) / p["angle"][1]
        thrust = np.clip((p["force"][0] - peaks_kept(force)) / p["force"][1], 0, None)
        w = int(round(0.11 * p["second"]))
        tops = []
        for i in range(2 * w, len(angle) - 2 * w):
            near, wide = angle[i - w : i + w + 1], angle[i - 2 * w : i + 2 * w + 1]
            if np.isfinite(angle[i]) and angle[i] >= np.nanmax(near) and angle[i] - np.nanmin(wide) > 25:
                if not tops or i - tops[-1] > w:
                    tops.append(i)
        for a, b in zip(tops, tops[1:]):
            seconds = (b - a) / p["second"]
            v = np.stack((np.radians(angle[a : b + 1] - 90), thrust[a : b + 1] / 200), 1)
            if not 0.25 < seconds < 0.55 or not np.isfinite(v).all() or v[:, 1].max() < 0.2:
                continue
            c = closed(v, (0, b - a))
            x.append(np.concatenate((c, np.full((STEPS, 1), seconds)), 1))
            cue.append([seconds])
            who.append(name)
    return x, cue, who, ["front flippers above level", "thrust (200 mN)", "seconds"], {}


def unlabelled(mask, rows, x0, right, low, tall):
    """A panel without its printed words: they are the small marks near the top."""
    part = np.zeros_like(mask)
    part[rows[0] : rows[1], int(x0) + 4 : right] = mask[rows[0] : rows[1], int(x0) + 4 : right]
    seen = np.zeros_like(mask)
    for start in zip(*np.nonzero(part)):
        if seen[start]:
            continue
        seen[start] = True
        stack, found = [start], [start]
        while stack:
            y, x = stack.pop()
            for q in ((y + j, x + i) for j in (-1, 0, 1) for i in (-1, 0, 1)):
                if part[q] and not seen[q]:
                    seen[q] = True
                    stack.append(q)
                    found.append(q)
        ys = [q[0] for q in found]
        if max(ys) < low and max(ys) - min(ys) < tall:
            for q in found:
                part[q] = False
    return part


# --- cuttlefish ---------------------------------------------------------------


def cuttle(work):
    """One beat of a side fin: at 15 stations from the tail end to the neck,
    how much further out (mantle lengths) the fin's edge is than it rests."""
    z = np.load(work / "cuttle_raw.npz")
    frames, reach = z["frames"], z["reach"]
    x, cue, who, still = [], [], [], []
    # the brown fin over the weed is not found reliably before frame 361
    for side, name, first in ((0, "left fin", 361), (1, "right fin", 301)):
        v = reach[frames >= first, side]
        v[v < 0.3] = np.nan  # no fin edge is that close in: the tracker stopped short
        t = np.arange(len(v))
        for k in range(v.shape[1]):
            ok = np.isfinite(v[:, k])
            v[:, k] = np.interp(t, t[ok], v[ok, k])
        v = np.array([np.median(v[max(0, i - 2) : i + 3], axis=0) for i in t])
        # a fin is one sheet: a station that strays from its neighbours is the tracker
        v = np.stack([np.median(v[:, max(0, k - 2) : k + 3], axis=1) for k in range(v.shape[1])], 1)
        v = np.stack([mean_filter(v[i], 3) for i in range(len(v))])
        still.append(v.mean(0))
        slow = np.stack([mean_filter(v[:, k], 61) for k in range(v.shape[1])], 1)
        d = v - slow
        taken = []
        for k in (7, 3, 11):  # a beat may be read from anywhere along the fin
            q = mean_filter(d[:, k], 15)
            up = [i + q[i] / (q[i] - q[i + 1]) for i in range(len(q) - 1) if q[i] <= 0 < q[i + 1]]
            for a, b in zip(up, up[1:]):
                if not 30 <= b - a <= 90 or any(abs(a - c) < 6 for c in taken):
                    continue
                c = closed(d, (a, b))
                c -= c.mean(0)
                if np.median(c.std(0)) < 0.01:
                    continue
                wave = np.exp(-2j * np.pi * np.arange(STEPS) / STEPS) @ c
                turn = np.angle(wave[1:] * np.conj(wave[:-1]))  # later towards the neck > 0 is negative
                lag = float(np.sum(turn * np.abs(wave[1:])) / np.sum(np.abs(wave[1:])))
                seconds = (b - a) / 29.97
                taken.append(a)
                x.append(np.concatenate((c, np.full((STEPS, 1), seconds)), 1))
                # 1: the wave runs from the head end to the tail end
                cue.append([1.0 if lag > 0 else 0.0, seconds])
                who.append(name)
    rest = np.mean(still, axis=0)
    channels = [f"reach at {s:.2f} of the mantle" for s in z["stations"]] + ["seconds"]
    return x, cue, who, channels, {"all": rest}


# --- blue blubber jellies -----------------------------------------------------


def median(v, n):
    pad = np.pad(v, ((n // 2, n // 2),) + ((0, 0),) * (v.ndim - 1), mode="edge")
    return np.median(np.stack([pad[i : len(v) + i] for i in range(n)]), 0)


# the frames of each film whose outline followed the bell, looked at by eye
READ = {"1": (100, 800), "2": (4, 460), "3": (96, 330)}


def blubber(work):
    """Strokes of the three films (blubber.py), from the bell at its widest to the
    same again, in the form of the moon jelly's: either flank from the apex to the
    margin, how far the apex has gone along the animal's own axis, the way of a
    whole stroke and its seconds. Lengths are half widths of the open bell."""
    x, cue, who = [], [], []
    for film, (first, last) in READ.items():
        r = np.load(work / f"blubber_{film}.npz")["rows"]
        r = r[(r[:, 0] >= first) & (r[:, 0] <= last)]
        fair = lambda v, n, m: np.stack([mean_filter(c, m) for c in median(v, n).T], 1)
        apex = fair(r[:, 1:3], 7, 5)
        lean = np.radians(r[:, 3])
        half = fair(r[:, 4:5], 9, 5)[:, 0]
        sides = fair(r[:, 5:], 9, 5).reshape(len(r), 2, -1, 2)
        ahead = np.stack((np.sin(lean), -np.cos(lean)), 1)
        rise = np.cumsum((np.diff(apex, axis=0, prepend=apex[:1]) * ahead).sum(1))
        # the bell opens slowly to its widest and shuts at once: a stroke starts
        # where it has lost a fiftieth of the width it had
        tops = [i for i in range(3, len(half) - 3) if half[i] == half[max(0, i - 20) : i + 21].max()]
        starts = []
        for i in tops:
            j = i
            while j < len(half) - 1 and half[j] > 0.98 * half[i]:
                j += 1
            if j < len(half) - 1 and (not starts or j - starts[-1] > 15):
                starts.append(j)
        for a, b in zip(starts, starts[1:]):
            if not 30 <= b - a <= 80:
                continue
            size = half[a : b + 1].max()
            for side, sign in enumerate((-1, 1)):
                v = np.concatenate((sign * sides[:, side, :, 0] / size, sides[:, side, :, 1] / size, rise[:, None] / size), 1)
                c = closed(v, (a, b))
                k = sides.shape[2]
                bend = np.abs(np.diff(sides[a : b + 1, side], 2, axis=1)).max((1, 2)) / size
                if np.quantile(bend, 0.9) > 0.33:
                    print("blubber: film", film, "frame", int(r[a, 0]), "side", side, "left out, the outline is torn")
                    continue
                seconds = (b - a) * 2 / 500  # every second frame of 500 a second
                c = np.concatenate((c, np.full((STEPS, 1), (rise[b] - rise[a]) / size), np.full((STEPS, 1), seconds)), 1)
                c[:, 2 * k] -= c[0, 2 * k]
                x.append(c)
                cue.append([seconds])
                who.append("film " + film)
    x = smooth(np.array(x), 2 * k + 1, 6)
    channels = [f"out {i}" for i in range(k)] + [f"down {i}" for i in range(k)]
    channels += ["rise beyond steady", "rise per cycle", "seconds"]
    x, rest = about_rest(x, 2 * k)
    return x, cue, who, channels, {"all": rest.mean(0)}


# --- box jellies on their way -------------------------------------------------

BOUT = 3.2  # seconds of a window


def bout(work):
    """Windows of the tracks (boxswim.py): how fast against its own usual, how it
    turns, and that usual pace in bell widths a second. Asked for by the width of
    the animal. Points come 6 to 12 a second and a bell beats two or three times
    a second, so all are first brought to what the coarsest shows: this tells of
    spurts, rests and turns, not of the single stroke."""
    raw = np.load(work / "boxswim_raw.npz")
    x, cue, who = [], [], []
    for name in raw.files:
        t, _, px, py = raw[name].astype(np.float64).T
        mm = float(name.split()[1])
        gap = np.median(np.diff(t))
        cuts = np.flatnonzero(np.diff(t) > 1.5 * gap) + 1
        tracks = []
        for part in np.split(np.arange(len(t)), cuts):
            if t[part[-1]] - t[part[0]] < BOUT + 0.2:
                continue
            fine = np.arange(t[part[0]], t[part[-1]], 0.02)
            p = np.stack([np.interp(fine, t[part], q[part]) for q in (px, py)], 1)
            n = np.arange(-20, 21) * 0.02
            k = np.exp(-0.5 * (n / 0.11) ** 2)
            p = np.stack([np.convolve(np.pad(q, 20, mode="edge"), k / k.sum(), "valid") for q in p.T], 1)
            v = np.gradient(p, 0.02, axis=0)
            pace = np.hypot(*v.T)
            tracks.append((p, v, pace))
        if not tracks:
            continue
        usual = np.median(np.concatenate([pace for *_, pace in tracks]))
        # no animal more than a hundred windows, however long it was followed
        hop = max(15, int(sum(max(0, len(p) - BOUT / 0.02) for p, *_ in tracks) / 100))
        for p, v, pace in tracks:
            way = np.unwrap(np.arctan2(v[:, 1], v[:, 0]))
            # an animal that hardly moves has no direction
            turn = np.gradient(way, 0.02) * np.clip(pace / (0.4 * usual) - 0.5, 0, 1)
            turn = np.clip(turn, -4, 4)
            step = int(BOUT / 0.02)
            for a in range(0, len(p) - step, hop):
                at = a + np.arange(STEPS) * step / STEPS
                c = np.stack([np.interp(at, np.arange(len(p)), q) for q in (np.minimum(pace / usual, 3), turn)], 1)
                way_ = np.full((STEPS, 1), np.log(usual * 10 / mm))
                x.append(np.concatenate((c, way_), 1))
                # and as seen in a mirror, for left is no different from right
                x.append(np.concatenate((c * [1, -1], way_), 1))
                cue += [[np.log10(mm)]] * 2
                who += [name] * 2
    # left out four or so at a time, small and large in each lot
    order = {n: i for i, n in enumerate(sorted(set(who), key=lambda n: float(n.split()[1])))}
    print("bout:", len(order), "animals have a track long enough")
    who = [f"lot {order[n] % 6}" for n in who]
    return x, cue, who, ["pace against its own usual", "turning, rad a second", "log usual pace, widths a second"], {}


# --- manta ray ----------------------------------------------------------------


def ray(work):
    """One beat of one wing of a manta: how high its tip stands about where it
    is on average, as a share of its reach, from marks by eye. The middle of
    the near wing was marked too, and is only used to measure how far ahead of
    the tip it runs (printed)."""
    from raymarks import MARKS

    n = max(MARKS) + 1
    head, shoulder = (np.array([MARKS[i][k] for i in range(n)], float) for k in (0, 1))
    back = shoulder - head
    long = np.linalg.norm(back, axis=1)
    up = np.stack((back[:, 1], -back[:, 0]), 1) / long[:, None]

    def angle(k, span):
        """The point's height off the line of the body, as an angle for a wing
        `span` body lengths (head to shoulder) long, without the slow change that
        the camera's own turning brings (a beat is ten frames)."""
        t = [i for i in range(n) if MARKS[i][k]]
        e = [float((np.array(MARKS[i][k]) - shoulder[i]) @ up[i] / long[i]) for i in t]
        a = np.arcsin(np.clip(np.interp(np.arange(n), t, e) / span, -1, 1))
        return a - mean_filter(a, 11)

    near_tip, near_mid, far_tip = angle(2, 2.8), angle(3, 1.5), angle(4, 2.8)
    # how many frames the middle of the near wing runs ahead of its tip
    lags = np.arange(-4, 5)
    match = [np.corrcoef(near_mid[4 - k : n - 4 - k], near_tip[4 : n - 4])[0, 1] for k in lags]
    print("ray: the middle leads the tip by", int(lags[np.argmax(match)]), "frames, correlation", round(max(match), 2))
    x, cue, who = [], [], []
    for name, tip in (("near wing", near_tip), ("far wing", far_tip)):
        smooth_tip = mean_filter(tip, 3)
        # beats from top to top, and from bottom to bottom read from their top
        for sign in (1, -1):
            q = sign * smooth_tip
            ends = []
            for i in range(1, n - 1):
                if q[i] == q[max(0, i - 4) : i + 5].max() and q[i] > 0.1:
                    step = q[i - 1] - 2 * q[i] + q[i + 1]
                    ends.append(i + (0.5 * (q[i - 1] - q[i + 1]) / step if step else 0.0))
            for a, b in zip(ends, ends[1:]):
                if not 7 <= b - a <= 14:
                    continue
                c = closed(tip[:, None], (a, b))
                if sign < 0:
                    c = np.roll(c, -int(np.argmax(c[:, 0])), 0)
                c = c - c.mean(0)
                # how big a wing looks is the camera's doing: keep the shape
                c /= max(np.ptp(c) / 2, 1e-6)
                seconds = (b - a) * 0.4
                x.append(np.concatenate((c, np.full((STEPS, 1), seconds)), 1))
                cue.append([seconds])
                who.append(name)
    # about ten marks a beat: what turns faster than thrice a beat is the marking
    x = smooth(np.array(x), 1, 3)
    return x, cue, who, ["wing tip above rest, share of its reach", "seconds"], {}


ANIMALS = {"jelly": jelly, "crab": crab, "turtle": turtle, "cuttle": cuttle, "ray": ray, "blubber": blubber, "bout": bout}


def main():
    work = Path(sys.argv[1])
    for name in sys.argv[2:] or ANIMALS:
        x, cue, who, channels, rest = ANIMALS[name](work)
        x = np.array(x, np.float32)[:, :, None, :]
        cue = np.array(cue, np.float64)
        who = np.array(who)
        np.savez_compressed(
            work / f"{name}_cycles.npz",
            x=x,
            cue=cue,
            who=who,
            channels=np.array(channels),
            **{f"rest {k}": v for k, v in rest.items()},
        )
        print(name, x.shape, "cue", cue.mean(0).round(3), cue.std(0).round(3))
        for w in np.unique(who):
            print("  ", w, int((who == w).sum()), "cue", cue[who == w].mean(0).round(2))


if __name__ == "__main__":
    main()
