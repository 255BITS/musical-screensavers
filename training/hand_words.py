"""How far apart people put their words, from filled handwriting forms.

    python -I training/hand_words.py hsf_page.zip words.json [FORMS]

NIST Special Database 19, full pages (a US government work): thousands of
writers copy the preamble of the Constitution, 52 words, into a box. In each
box the lines are found, then the gaps between pieces of ink along each line;
the widest 52 minus the number of lines are the spaces between words. Lengths
are in x heights of that writer, as the pen's letters are.
"""

import io
import json
import sys
import zipfile

import numpy as np
from PIL import Image
from scipy import ndimage

WORDS = 52


def measure(page):
    """(gaps in x heights) of one form, or None if it does not come apart."""
    w, h = page.size
    # The box of the preamble, inside its frame.
    box = page.crop((int(w * 0.09), int(h * 0.688), int(w * 0.88), int(h * 0.93))).convert("L")
    ink = np.asarray(box) < 128
    lab, n = ndimage.label(ink, structure=np.ones((3, 3)))
    if n < 60:
        return None
    boxes = ndimage.find_objects(lab)
    size = np.bincount(lab.ravel(), minlength=n + 1)[1:]
    high = np.array([b[0].stop - b[0].start for b in boxes])
    wide = np.array([b[1].stop - b[1].start for b in boxes])
    # Specks and the frame are not writing.
    keep = (size > 25) & (wide < ink.shape[1] * 0.5) & (high < ink.shape[0] * 0.4)
    if keep.sum() < 60:
        return None
    ids = np.flatnonzero(keep) + 1
    ink = np.isin(lab, ids)
    rows = ndimage.gaussian_filter1d(ink.sum(1).astype(float), 8)
    peak = (rows == ndimage.maximum_filter1d(rows, 61)) & (rows > rows.max() * 0.2)
    peaks = np.flatnonzero(peak)
    if len(peaks) < 3 or len(peaks) > 14:
        return None
    # The x height: the dense band round each line's peak.
    bands = []
    for p in peaks:
        a = b = p
        while a > 0 and rows[a - 1] > rows[p] * 0.4:
            a -= 1
        while b + 1 < len(rows) and rows[b + 1] > rows[p] * 0.4:
            b += 1
        bands.append(b - a)
    xh = float(np.median(bands))
    if not 18 <= xh <= 90:
        return None
    mid = np.array([(boxes[i - 1][0].start + boxes[i - 1][0].stop) / 2 for i in ids])
    line = np.abs(mid[:, None] - peaks[None]).argmin(1)
    gaps = []
    for k in range(len(peaks)):
        spans = sorted((boxes[i - 1][1].start, boxes[i - 1][1].stop) for i in ids[line == k])
        if not spans:
            continue
        right = spans[0][1]
        for a, b in spans[1:]:
            if a > right:
                gaps.append(a - right)
            right = max(right, b)
    want = WORDS - len(peaks)
    if len(gaps) <= want:
        return None
    gaps = np.sort(gaps)[::-1] / xh
    words, rest = gaps[:want], gaps[want:]
    # The two kinds of gap must stand apart.
    if np.median(words) < 2.2 * np.median(rest) or words[-1] < 0.3 or np.median(words) > 4:
        return None
    # The covering letter is framed like a form; its typeset spaces are all
    # alike, as a hand's never are.
    low, high = np.quantile(words, [0.1, 0.85])
    if high < 1.35 * low:
        return None
    return words


def main(source, out, forms=1500):
    q = np.linspace(0.04, 0.96, 24)
    writers = []
    with zipfile.ZipFile(source) as z:
        names = sorted(n for n in z.namelist() if n.endswith(".png"))
        names = [names[i] for i in np.random.default_rng(5).permutation(len(names))[: int(forms)]]
        for name in names:
            gaps = measure(Image.open(io.BytesIO(z.read(name))))
            if gaps is not None:
                writers.append(np.quantile(gaps, q))
    table = np.stack(writers)
    print(len(names), "forms,", len(table), "writers measured")
    print("median space, x heights: p10 p50 p90 across writers",
          np.round(np.quantile(np.median(table, 1), [0.1, 0.5, 0.9]), 2).tolist())
    print("pooled spaces: p5 p25 p50 p75 p95",
          np.round(np.quantile(table, [0.05, 0.25, 0.5, 0.75, 0.95]), 2).tolist())
    with open(out, "w") as f:
        json.dump([[round(float(v), 2) for v in row] for row in table], f)


if __name__ == "__main__":
    main(*sys.argv[1:4])
