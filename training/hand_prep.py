"""Turn the cut letters (hand_cut.py) into the vectors the pen network learns.

    python -I training/hand_prep.py CUT.pkl DATA.npz

One letter is 165 numbers, in x heights: the pen path as 32 points (where,
whether a stroke starts there, what share of the time led to it), its dot or
cross, how the join into it bows off a straight line, the space before it, how
long it took and how far the writer leans.
"""

import pickle
import sys

import numpy as np

CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,'!?()-:;\"%"
SPACE = len(CHARS)


def beside(c, other):
    """What the pen is told stands next to c: only small letters beside small
    letters were ever recorded together."""
    return other if other and c in CHARS[:26] and other in CHARS[:26] else None
# Whole writers kept out of training.
HELD = ("annemiek", "floris", "ineke", "katrien", "mark", "paulus", "rintje", "tineke")
# Pairs of letters no training word ever shows side by side.
UNSEEN = ("ix", "dr", "ar", "li", "ev", "ek", "op", "ie", "ye", "ai", "nt", "ou", "be", "ge", "so",
          "qu", "mp", "ck", "ow", "if", "ud", "ly", "ob", "um", "ks")
BODY, MARK, JOIN = 32, 8, 8
# A letter is made with one to four strokes of the pen.
STROKES = 4
SIZE = 4 * BODY + 2 * MARK + 1 + 2 * JOIN + 1 + 3


def along(p, n):
    """n points of the polyline p (x, y, time), evenly along the ink."""
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T) + 1e-5)]
    where = np.linspace(0, run[-1], n)
    return np.stack([np.interp(where, run, p[:, k]) for k in range(p.shape[1])], 1)


def kept(body):
    """The longest strokes, in the order they were made."""
    if len(body) > STROKES:
        body = sorted(sorted(body, key=len)[-STROKES:], key=lambda s: s[0, 2])
    return body


def shares(strokes, total):
    """The same number of points for each stroke, so that the pen lifts at the
    same places in every letter of so many strokes. Shares by length moved the
    lifts about, and E, H, T and X came out as scrawl."""
    n = np.full(len(strokes), total // len(strokes))
    n[: total - n.sum()] += 1
    return n


def vector(body, mark, lead, prev, gap, shear):
    """body, mark: strokes of (x, y, time) with x from the letter's left edge.
    prev: the last point of the letter before, from that letter's right edge."""
    v = np.zeros(SIZE, np.float32)
    body = kept(body)
    made = [along(s, n) for s, n in zip(body, shares(body, BODY))]
    q = np.concatenate(made)
    starts = np.concatenate([np.r_[1.0, -np.ones(len(s) - 1)] for s in made])
    v[0:BODY], v[BODY:2 * BODY], v[2 * BODY:3 * BODY] = q[:, 0], q[:, 1], starts
    dt = np.r_[0, np.maximum(np.diff(q[:, 2]), 0)]
    long = max(float(dt.sum()), 0.05)
    v[3 * BODY:4 * BODY] = dt / long * (BODY - 1)
    at = 4 * BODY
    if mark:
        r = along(np.concatenate(mark), MARK)
        v[at:at + MARK], v[at + MARK:at + 2 * MARK] = r[:, 0], r[:, 1]
    v[at + 2 * MARK] = 1 if mark else -1
    at += 2 * MARK + 1
    if lead is not None and len(lead) > 1:
        r = along(lead, JOIN)
        bow = r[:, :2] - (r[0, :2] + np.linspace(0, 1, JOIN)[:, None] * (r[-1, :2] - r[0, :2]))
        v[at:at + JOIN], v[at + JOIN:at + 2 * JOIN] = bow[:, 0], bow[:, 1]
        v[at + 2 * JOIN] = 1
    else:
        v[at + 2 * JOIN] = -1
    v[-3], v[-2], v[-1] = gap, np.log(long), shear
    return v


def main(cut, out):
    data = pickle.loads(open(cut, "rb").read())
    x, cur, prev, nxt, exit_, writer, word, uji, follows, count = [], [], [], [], [], [], [], [], [], []
    names, words = [], 0
    for name, hand in sorted(data["hands"].items()):
        names.append(name)
        for units in hand["words"]:
            right, last, fresh = 0.0, None, True
            for i, u in enumerate(units):
                ink = np.concatenate(u["body"])
                left, far = float(ink[:, 0].min()), float(ink[:, 0].max())
                move = np.array([left, 0, 0], np.float32)
                body = [s - move for s in u["body"]]
                mark = [s - move for s in u["mark"]]
                # The two strokes of an x are one letter, whenever they were made.
                if u["c"] == "x":
                    body, mark = body + mark, []
                # The bar of a t or f is crossed going back, after the word.
                if u["c"] in "tf" and not mark and len(body) > 1:
                    bars = [s for s in body if np.ptp(s[:, 0]) > np.ptp(s[:, 1])]
                    if len(bars) == 1:
                        mark, body = bars, [s for s in body if s is not bars[0]]
                lead = None if u["lead"] is None or last is None else u["lead"] - move
                gap = 0.0 if fresh else left - right
                ex = np.zeros(2) if fresh else np.array([last[0] - right, last[1]])
                if far - left > 3.5 or abs(gap) > 1.5 or ink[:, 1].max() > 3.6 or ink[:, 1].min() < -2.6:
                    right, last, fresh = 0.0, None, True
                    continue
                x.append(vector(body, mark, lead, ex, gap, hand["shear"]))
                count.append(len(kept(body)))
                cur.append(CHARS.index(u["c"]))
                prev.append(SPACE if i == 0 else CHARS.index(units[i - 1]["c"]))
                nxt.append(SPACE if i + 1 == len(units) else CHARS.index(units[i + 1]["c"]))
                exit_.append(ex)
                follows.append(not fresh)
                writer.append(len(names) - 1)
                word.append(words)
                uji.append(False)
                right, last, fresh = far, u["body"][-1][-1], False
            words += 1
    # Capitals, digits and signs, and the small letters which show the same hand.
    for name, signs in sorted(data["signs"].items()):
        names.append(name)
        for c, samples in signs.items():
            # In these a dot is part of the drawing; the other data keeps it apart.
            if c not in CHARS or c in "ij":
                continue
            for strokes in samples:
                ink = np.concatenate(strokes)
                left = float(ink[:, 0].min())
                body = [s - np.array([left, 0, 0], np.float32) for s in strokes if len(s) > 0]
                # The bar of a t is kept apart, as in the other data.
                mark = []
                if c == "t" and len(body) == 2:
                    bars = [s for s in body if np.ptp(s[:, 0]) > np.ptp(s[:, 1])]
                    if len(bars) == 1:
                        mark, body = bars, [s for s in body if s is not bars[0]]
                if np.ptp(ink[:, 0]) > 3.5 or ink[:, 1].max() > 3.6 or ink[:, 1].min() < -2.6:
                    continue
                x.append(vector(body, mark, None, np.zeros(2), 0.0, 0.0))
                count.append(len(kept(body)))
                cur.append(CHARS.index(c))
                # What stood beside it is not recorded.
                prev.append(SPACE)
                nxt.append(SPACE)
                exit_.append(np.zeros(2))
                follows.append(False)
                writer.append(len(names) - 1)
                word.append(words)
                words += 1
                uji.append(True)
    np.savez(out, x=np.stack(x), cur=np.array(cur), prev=np.array(prev), nxt=np.array(nxt),
             exit=np.array(exit_, np.float32), writer=np.array(writer), word=np.array(word), uji=np.array(uji),
             follows=np.array(follows), count=np.array(count), names=np.array(names))
    print(len(x), "letters,", int(np.sum(uji)), "of them signs,", len(names), "writers")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
