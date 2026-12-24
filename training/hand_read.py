"""How well a reader that had no part in the pen reads its lines.

    python hand_read.py MODEL DATA.npz LINES.json [SHEET.png]

MODEL is microsoft/trocr-base-handwritten (MIT), which reads whole lines of
handwriting; nothing was trained or chosen with it. LINES.json comes from
tools/hand-lines.mjs. For scale the same lower case phrases are read as
composed from the letters of the eight held-out writers. Reported: the share of
characters wrong (edit distance over length).
"""

import json
import sys

import numpy as np
import torch
from PIL import Image, ImageDraw
from transformers import TrOCRProcessor, VisionEncoderDecoderModel

import hand_model as M
from hand_prep import CHARS, HELD

XH = 40


def render(points):
    """The strokes as the scene's broad nib lays them (harmonograph-words.js)."""
    p = np.array(points, float)
    x0, y1 = p[:, 0].min(), p[:, 1].max()
    wide, high = np.ptp(p[:, 0]), np.ptp(p[:, 1])
    k = 3
    img = Image.new("L", (int((wide + 1.2) * XH * k), int((high + 1.2) * XH * k)), 255)
    d = ImageDraw.Draw(img)
    width = 0.09
    for i in range(len(p)):
        starts = i == 0 or p[i, 3] == 1
        j = i if starts else i - 1
        dx, dy = p[i, :2] - p[j, :2]
        turn = abs(np.sin(np.arctan2(dy, dx) - 0.6))
        long, t = np.hypot(dx, dy), max(1, (p[i, 2] - p[j, 2]) * 500)
        goal = 0.085 + 0.075 * turn - 0.016 * np.clip((long / t - 0.012) / 0.03, 0, 1)
        width = 0.13 if starts else width + 0.6 * (goal - width)
        r = width * XH * k
        ends = [((p[q, 0] - x0 + 0.6) * XH * k, (y1 - p[q, 1] + 0.6) * XH * k) for q in (j, i)]
        d.line(ends, fill=0, width=max(1, int(2 * r)))
        for x, y in ends:
            d.ellipse((x - r, y - r, x + r, y + r), fill=0)
    return img.resize((img.width // k, img.height // k), Image.LANCZOS)


def real_lines(data, phrases):
    d = np.load(data)
    names = [str(n) for n in d["names"]]
    x, cur, writer, uji, count = d["x"], d["cur"], d["writer"], d["uji"], d["count"]
    held = [i for i, n in enumerate(names) if n in HELD]
    rng = np.random.default_rng(4)
    out = []
    for k, text in enumerate(phrases):
        if text != text.lower() or not all(c == " " or c in CHARS[:26] for c in text):
            continue
        for who in (held[k % len(held)],):
            pool = [np.flatnonzero((writer == who) & (cur == CHARS.index(c)) & ~uji) for c in text if c != " "]
            if any(len(p) == 0 for p in pool):
                continue
            ids = [rng.choice(p) for p in pool]
            strokes, *_ = M.compose([x[i] for i in ids], text, [int(count[i]) for i in ids])
            points = [[a, b, t, int(j == 0)] for s in strokes for j, (a, b, t) in enumerate(s)]
            out.append({"text": text, "points": points})
    return out


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, p in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, q in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (p != q))
    return row[-1]


def plain(s):
    return " ".join("".join(c for c in s.lower() if c.isalnum() or c == " ").split())


def main(model, data, lines, sheet=None):
    torch.set_num_threads(int(__import__("os").environ.get("THREADS", 2)))
    reader = TrOCRProcessor.from_pretrained(model, local_files_only=True)
    net = VisionEncoderDecoderModel.from_pretrained(model, local_files_only=True, use_safetensors=True).eval()
    pen = json.load(open(lines))
    phrases = [p["text"] for p in pen]
    real = real_lines(data, phrases)
    lower = {r["text"] for r in real}
    pictures = []
    for name, group in (("pen, all lines", pen), ("pen, lines the real hands also write", [p for p in pen if p["text"] in lower]),
                        ("held-out writers", real)):
        if not group:
            continue
        images = [render(p["points"]).convert("RGB") for p in group]
        said = []
        for i in range(0, len(images), 8):
            with torch.no_grad():
                ids = net.generate(reader(images[i:i + 8], return_tensors="pt").pixel_values, max_new_tokens=48)
            said += reader.batch_decode(ids, skip_special_tokens=True)
        wrong = sum(distance(plain(p["text"]), plain(s)) for p, s in zip(group, said))
        size = sum(len(plain(p["text"])) for p in group)
        spaced = sum(distance(plain(p["text"]).replace(" ", ""), plain(s).replace(" ", "")) for p, s in zip(group, said))
        # Words of chance letters cannot be guessed from the language: the last
        # forty phrases.
        odd = set(phrases[-40:])
        chance = [(plain(p["text"]).replace(" ", ""), plain(s).replace(" ", "")) for p, s in zip(group, said) if p["text"] in odd]
        print(f"{name}: chance words, characters wrong "
              f"{sum(distance(a, b) for a, b in chance) / max(1, sum(len(a) for a, _ in chance)):.3f} of {len(chance)} lines")
        print(f"{name}: {len(group)} lines, characters wrong {wrong / size:.3f}, "
              f"without counting spaces {spaced / max(1, sum(len(plain(p['text']).replace(' ', '')) for p in group)):.3f}, "
              f"lines read exactly {sum(plain(p['text']) == plain(s) for p, s in zip(group, said))}")
        for p, s, im in zip(group, said, images):
            print(f"   {p.get('hand', '-')!s:>3} {p['text']!r:42} -> {s!r}")
            if name != "pen, lines the real hands also write":
                pictures.append(im)
    if sheet:
        wide = max(i.width for i in pictures)
        page = Image.new("L", (wide, sum(i.height for i in pictures)), 255)
        y = 0
        for i in pictures:
            page.paste(i, (0, y))
            y += i.height
        page.save(sheet)


if __name__ == "__main__":
    main(*sys.argv[1:5])
