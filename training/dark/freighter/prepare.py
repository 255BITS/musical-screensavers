"""Clean plates of gas from the pictures: prepare.py <raw folder> <out.npz>

Takes the stars away (a small morphological opening where a point stands out), cuts squares
at several scales, throws out black borders, text and empty sky, and keeps whole pictures
apart: a picture is used for training, or for validation, or for the final test."""
import hashlib, json, math, re, sys
from pathlib import Path

import numpy as np, torch
from PIL import Image
from torch.nn import functional as F

Image.MAX_IMAGE_PIXELS = None
SIDE = 128
NOT = re.compile(r"annotat|compass|scale|label|artist|illustration|montage|collage|panel|compar|ground|wide-field|wide field|wider|digitized|DSS|finder|zoom|context|chart|spectr|map|side.by.side|then and now|evolution|galax|pull-?out|insets?|different|views|light echo", re.I)
ELSE = re.compile(r"digitized|DSS|palomar|fujii|anglo|malin|\bESO\b|NOAO|CTIO|\bKitt\b|amateur|gendler", re.I)  # who else has a say
raw = Path(sys.argv[1]); rows = json.loads((raw / "sources.json").read_text())
d = "cuda"; sets = {k: [] for k in ("train", "valid", "test")}; owner = {k: [] for k in sets}; used = []


def along(x, dy, dx, worst):
    """The least (or the most) light on a short line through every place, in one direction."""
    out = x
    for k in range(1, 7):
        for s in (-k, k):
            out = worst(out, torch.roll(x, (round(s * dy), round(s * dx)), (2, 3)))
    return out


def starless(x):
    """A star is short in every direction. A thread of gas is long in one, and stays."""
    flat = torch.zeros_like(x)
    for i in range(12):
        dy, dx = math.sin(math.pi * i / 12), math.cos(math.pi * i / 12)
        flat = torch.maximum(flat, along(along(x, dy, dx, torch.minimum), dy, dx, torch.maximum))
    flat = F.avg_pool2d(F.pad(flat, (1, 1, 1, 1), mode="reflect"), 3, 1)
    rest = ((x - flat).mean(1, True) / 0.05 - 0.4).clamp(0, 1)
    rest = F.max_pool2d(rest, 5, 1, 2)
    return x * (1 - rest) + flat * rest, rest


for row in rows:
    file = raw / f"{row['name']}.jpg"
    if not file.exists() or row["odd"] or row["type"] != "Observation" or NOT.search(row["title"]) or ELSE.search(row["credit"]):
        continue
    im = Image.open(file).convert("RGB"); k = min(1, 2600 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    if min(im.size) < 300: continue
    x = torch.tensor(np.asarray(im), device=d).permute(2, 0, 1)[None].float() / 255
    h = int(hashlib.sha256(row["name"].encode()).hexdigest(), 16) % 10
    part = "test" if h == 0 else "valid" if h == 1 else "train"
    count = 0; rng = np.random.default_rng(h + 5)
    short = min(x.shape[2:])
    for share, tries in ((1., 5), (.62, 10), (.4, 16), (.27, 18)):
        side = int(short * share)
        if side < SIDE * 1.15: continue
        scale = (SIDE * 1.6) / side
        y = F.interpolate(x, scale_factor=min(1, 2 * scale), mode="area") if scale < .5 else x
        y, stars = starless(y); size = [max(SIDE, round(v * SIDE / side)) for v in x.shape[2:]]; stars = F.interpolate(stars, size=size, mode="area")
        y = F.interpolate(y, size=size, mode="bilinear", antialias=True, align_corners=False)
        for _ in range(tries):
            a = int(rng.integers(y.shape[2] - SIDE + 1)); b = int(rng.integers(y.shape[3] - SIDE + 1)); c = y[:, :, a:a + SIDE, b:b + SIDE]
            l = c.mean(1); black = (c.amax(1) < .012).float()
            if black.mean() > .25 or black.mean((0, 1)).max() > .97 or black.mean((0, 2)).max() > .97: continue
            soft = F.avg_pool2d(c, 8).mean(1)
            if soft.std() < .07 or soft.quantile(.9) < .2 or l.mean() > .6 or stars[:, :, a:a + SIDE, b:b + SIDE].mean() > .3: continue
            if ((c.amax(1) - c.amin(1)).mean() / (l.mean() + .02)) < .3: continue  # taken through one filter
            # Frames, seams and letters are straight and hard.
            if max((l[:, 1:] - l[:, :-1]).abs().mean(2).max(), (l[:, :, 1:] - l[:, :, :-1]).abs().mean(1).max()) > .055: continue
            sets[part].append((c[0] * 255).round().byte().cpu().numpy()); owner[part].append(row["name"]); count += 1
    if count: used.append({k: row[k] for k in ("name", "title", "credit", "page", "licence")} | dict(part=part, plates=count))
    print(row["name"], part, count, flush=True)
np.savez(sys.argv[2], **{k: np.stack(v) for k, v in sets.items()}, **{k + "_of": np.array(v) for k, v in owner.items()})
Path(sys.argv[2]).with_suffix(".json").write_text(json.dumps(used, indent=1, ensure_ascii=False))
print({k: len(v) for k, v in sets.items()}, len(used), "pictures")
for part in ("train", "valid"):
    v = np.stack(sets[part])[np.random.default_rng(1).permutation(len(sets[part]))[:96]]
    v = np.concatenate([np.concatenate(list(r), 2) for r in v.reshape(8, 12, 3, SIDE, SIDE)], 1).transpose(1, 2, 0)
    Image.fromarray(v).save(Path(sys.argv[2]).with_name(part + "-plates.jpg"), quality=90)
