"""Cut letters and joins, writer by writer, from the two pen databases.

    python -I training/hand_cut.py DATA OUT.pkl

DATA holds plucoll/unpack and ujipen2/u/ujipenchars2.txt (both CC BY 4.0,
read only as data). Every letter comes out in units of the writer's x height,
upright, on a baseline at zero, y up, with its sample times (100 a second is
assumed for PluColl: the files do not say).
"""

import collections
import pickle
import sys
from pathlib import Path

import numpy as np

SMALL = set("acemnorsuvwxz")
LOW = set("abcdefhiklmnorstuvwxz")
ALPHABET = "abcdefghijklmnopqrstuvwxyz"
RATE = 100.0


def runs(down, lo, hi):
    mask = np.r_[0, down[lo:hi].astype(np.int8), 0]
    edges = np.flatnonzero(np.diff(mask))
    return [(lo + s, lo + e) for s, e in zip(edges[::2], edges[1::2]) if e - s > 1]


def labels(path, n):
    """Letters in order. Several ranges for one letter mean: with or without the
    lead-in (start) and with or without the dot or cross (end)."""
    units = []
    for line in path.read_text(errors="replace").split("\n"):
        q = line.split()
        if len(q) < 3:
            continue
        c, s, length = q[0], int(q[1]), int(q[2])
        e = min(n, s + length)
        if c == "_" or e - s < 2:
            continue
        for u in units:
            if u["c"] == c and s < u["core_e"] and e > u["core_s"]:
                u["s"], u["e"] = min(u["s"], s), max(u["e"], e)
                u["core_s"], u["core_e"] = max(u["core_s"], s), min(u["core_e"], e)
                break
        else:
            units.append({"c": c, "s": s, "e": e, "core_s": s, "core_e": e})
    units.sort(key=lambda u: u["core_s"])
    return units


def word(path):
    want = path.stem.split("-")[-1].lower()
    a = np.loadtxt(path.with_suffix(".hwr"), ndmin=2)
    if len(a) < 20 or a.shape[1] < 3:
        return None
    units = labels(path, len(a))
    if "".join(u["c"] for u in units) != want or any(u["c"] not in ALPHABET for u in units):
        return None
    xy, down = a[:, :2].astype(float), a[:, 2] > 0
    for i, u in enumerate(units):
        u["body"] = runs(down, u["core_s"], u["core_e"])
        u["mark"] = runs(down, u["core_e"], u["e"])
        if i == 0:
            u["body"] = runs(down, u["s"], u["core_e"])
        if not u["body"]:
            return None
    # Dots and crosses written after the word go back to their letter.
    return xy, down, units, runs(down, max(u["e"] for u in units), len(a))


def dots_and_bars(q, down, units):
    """A dot or bar is often written some letters later, inside another letter's
    range or as a single tap. Each is given back to its letter."""
    edges = np.flatnonzero(np.diff(np.r_[0, down.astype(np.int8), 0]))
    every = list(zip(edges[::2].tolist(), edges[1::2].tolist()))
    found, taken = {}, set()
    for k, u in enumerate(units):
        c = u["c"]
        if c not in "ijt":
            continue
        own = [(s, e) for s, e in u["body"] if not (c in "ij" and len(u["body"]) > 1 and np.ptp(q[s:e], axis=0).max() < 0.3)]
        if not own:
            continue
        stem = np.concatenate([q[s:e] for s, e in own])
        best, near = None, 0.7
        for s, e in every:
            if (s, e) in taken or (s, e) in own:
                continue
            p = q[s:e]
            wide, high = np.ptp(p, axis=0)
            x, y = p.mean(0)
            if c in "ij":
                fits = max(wide, high) < 0.45 and y > stem[:, 1].max() + 0.1
                d = abs(x - stem[np.argmax(stem[:, 1]), 0])
            else:
                fits = wide > 0.25 and high < 0.35 * wide + 0.1 and stem[:, 1].min() + 0.4 < y < stem[:, 1].max()
                d = abs(x - stem[:, 0].mean())
                # A t which already has its bar keeps it.
                fits = fits and not u["mark"] and len(u["body"]) == 1
            if fits and d < near:
                best, near = (s, e), d
        if best:
            found[k] = [best]
            taken.add(best)
            # No other letter keeps it as part of itself.
            for j, v in enumerate(units):
                left = [r for r in v["body"] if not (best[0] <= r[0] and r[1] <= best[1])]
                if left:
                    v["body"] = left
    return found


def points(xy, spans):
    return np.concatenate([xy[s:e] for s, e in spans])


def measure(xy, units):
    """x height and baseline from the letters without ascenders or descenders."""
    small = [points(xy, u["body"]) for u in units if u["c"] in SMALL]
    if len(small) < 2:
        return None
    height = float(np.median([np.ptp(p[:, 1]) for p in small]))
    feet = [points(xy, u["body"]) for u in units if u["c"] in LOW]
    x = np.array([p[:, 0].mean() for p in feet])
    y = np.array([p[:, 1].min() for p in feet])
    slope = 0.0
    if len(feet) >= 5 and np.ptp(x) > 2 * height:
        slope = float(np.clip(np.median([(y[j] - y[i]) / (x[j] - x[i]) for i in range(len(x))
                                         for j in range(i + 1, len(x)) if x[j] - x[i] > height]), -0.12, 0.12))
    base = float(np.median(y - slope * x))
    return (height, base, slope) if height > 10 else None


def lean(xy, units):
    dx = dy = 0.0
    for u in units:
        for s, e in u["body"]:
            d = np.diff(xy[s:e], axis=0)
            d = d[np.abs(d[:, 1]) > np.abs(d[:, 0]) * 1.0]
            dx += float(np.sum(d[:, 0] * np.sign(d[:, 1])))
            dy += float(np.sum(np.abs(d[:, 1])))
    return dx / dy if dy else 0.0


def plucoll(root):
    writers = {}
    for folder in sorted(p for p in root.iterdir() if p.is_dir()):
        words = []
        for path in sorted(folder.rglob("*.lbl")):
            try:
                w = word(path)
            except (ValueError, IndexError):
                w = None
            if w is None:
                continue
            m = measure(w[0], w[2])
            if m:
                words.append((w, m))
        shear = float(np.median([lean(w[0], w[2]) for w, _ in words]))
        typical = float(np.median([m[0] for _, m in words]))
        out = []
        for (xy, down, units, late), (height, base, slope) in words:
            if not 0.6 * typical < height < 1.6 * typical:
                continue
            q = xy.copy()
            q[:, 1] -= base + slope * q[:, 0]
            q /= height
            q[:, 0] -= shear * q[:, 1]
            cut, ok, after = [], True, []
            for s, e in late:
                p = q[s:e]
                best, away = None, 0.8
                for i, u in enumerate(units):
                    if u["c"] not in "ijtfx":
                        continue
                    r = np.concatenate([q[i_:j_] for i_, j_ in u["body"]])
                    fits = p[:, 1].mean() > r[:, 1].max() - 0.15 if u["c"] in "ij" else r[:, 1].min() < p[:, 1].mean() < r[:, 1].max()
                    d = max(0, r[:, 0].min() - p[:, 0].mean(), p[:, 0].mean() - r[:, 0].max()) + 0.1 * abs(p[:, 0].mean() - r[:, 0].mean())
                    if fits and d < away and not u["mark"]:
                        best, away = i, d
                if best is not None:
                    units[best]["mark"] = [(s, e)]
            found = dots_and_bars(q, down, units)
            for k, u in enumerate(units):
                def ink(spans):
                    out = []
                    for s, e in spans:
                        p = np.c_[q[s:e], np.arange(s, e) / RATE]
                        # A jump no hand makes: a bad pen lift.
                        if np.any(np.hypot(*np.diff(p[:, :2], axis=0).T) > 0.9):
                            return None
                        out.append(p.astype(np.float32))
                    return out

                body, mark = ink(u["body"]), ink(found.get(k) or u["mark"])
                if body is None or mark is None:
                    ok = False
                    break
                # A tap of the pen is not a stroke.
                body = [p for p in body if np.ptp(p[:, :2], axis=0).max() > 0.12] or body
                every = np.concatenate(body)
                wide, high = np.ptp(every[:, 0]), np.ptp(every[:, 1])
                if wide > 4 or high > 5 or every[:, 1].max() > 4 or every[:, 1].min() < -3:
                    ok = False
                    break
                # Only a dot above an i or j, and a bar across a t or x.
                if u["c"] in "ij":
                    mark = [p for p in mark if p[:, 1].mean() > every[:, 1].max() - 0.15 and np.ptp(p[:, :2], axis=0).max() < 0.6][:1]
                elif u["c"] in "tfx":
                    mark = [p for p in mark if np.ptp(p[:, :2], axis=0).max() > 0.25
                            and every[:, 0].min() - 0.4 < p[:, 0].mean() < every[:, 0].max() + 0.4]
                else:
                    mark = []
                # The join the writer made from the letter before.
                lead = None
                if cut:
                    a0, b0 = units[len(cut) - 1]["core_e"] - 1, u["core_s"] + 1
                    if b0 - a0 > 1 and down[a0:b0].all():
                        p = np.c_[q[a0:b0], np.arange(a0, b0) / RATE].astype(np.float32)
                        if np.hypot(*np.diff(p[:, :2], axis=0).T).max() < 0.9:
                            lead = p
                cut.append({"c": u["c"], "body": body, "mark": mark, "lead": lead,
                            "joined": bool(down[max(0, u["core_s"] - 1)] and down[u["core_s"]])})
            if ok:
                out.append(cut)
        writers[folder.name] = {"words": out, "shear": shear}
        print(folder.name, len(out), "words, lean", round(shear, 2), flush=True)
    return writers


def uji(path):
    """UJI: one box per sign, guides 520 units apart. No word timing; the point
    order at a steady rate stands in for it."""
    samples = collections.defaultdict(list)
    lines = path.read_text(encoding="latin-1").split("\n")
    i = 0
    while i < len(lines):
        q = lines[i].split()
        i += 1
        if not q or q[0] != "WORD":
            continue
        sign, writer = q[1], q[2].split("-")[0]
        count = int(lines[i].split()[1])
        i += 1
        strokes, t = [], 0
        for _ in range(count):
            v = lines[i].split()
            i += 1
            p = np.array(v[3:], float).reshape(-1, 2)
            keep = np.r_[True, np.any(np.diff(p, axis=0) != 0, axis=1)]
            p = p[keep]
            strokes.append(np.c_[p, np.arange(t, t + len(p)) / RATE])
            t += len(p) + 12
        samples[writer, sign].append(strokes)
    writers = collections.defaultdict(dict)
    for (writer, sign), s in samples.items():
        if s:
            writers[writer][sign] = s
    out = {}
    for name, signs in sorted(writers.items()):
        small = [np.concatenate(s)[:, :2] for c, ss in signs.items() if c in SMALL for s in ss]
        if len(small) < 10:
            continue
        height = float(np.median([np.ptp(p[:, 1]) for p in small]))
        base = float(np.median([p[:, 1].max() for p in small]))
        shear = []
        for c, ss in signs.items():
            if c.isalpha():
                for s in ss:
                    for p in s:
                        d = np.diff(p[:, :2] * (1, -1), axis=0)
                        d = d[np.abs(d[:, 1]) > np.abs(d[:, 0])]
                        if len(d):
                            shear.append((np.sum(d[:, 0] * np.sign(d[:, 1])), np.sum(np.abs(d[:, 1]))))
        lean_ = sum(a for a, _ in shear) / sum(b for _, b in shear)
        glyphs = {}
        for c, ss in signs.items():
            glyphs[c] = []
            for s in ss:
                made = []
                for p in s:
                    q = np.c_[p[:, 0] / height, (base - p[:, 1]) / height, p[:, 2]]
                    q[:, 0] -= lean_ * q[:, 1]
                    made.append(q.astype(np.float32))
                left = min(q[:, 0].min() for q in made)
                for q in made:
                    q[:, 0] -= left
                glyphs[c].append(made)
        out[name] = glyphs
    return out


if __name__ == "__main__":
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    hands = plucoll(data / "plucoll/unpack/Plucoll-hwr-lbl")
    signs = uji(data / "ujipen2/u/ujipenchars2.txt")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(pickle.dumps({"hands": hands, "signs": signs}))
    print(len(hands), "hands", sum(len(h["words"]) for h in hands.values()), "words,", len(signs), "sign writers")
