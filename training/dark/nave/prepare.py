"""From photographs to glass and lead.   python -I prepare.py OUT

Every photograph is brought to a scale at which its pieces of glass are about
equally large. The dark lines are kept as a distance to their edge, so that they
can be drawn sharp at any size, and the colour of the glass is continued below
them. OUT/glass.npz holds the pictures, split into train, valid and test by
object, and where in them the glass is colourful enough to look at.
"""

import json
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = 10**9
FAR = 5.0  # texels at which the distance ends
# The photograph is free, but the window is by an artist of our time, or may be.
MODERN = "Abbeville", "Soufleurs", "San Sebasti", "Pedernec", "Efigenia"
NOT_GLASS = "lamp", "design"


def lead_of(rgb):
    """1 where the picture is lead or as good as black."""
    light = nd.gaussian_filter(rgb.max(-1), 0.7)
    light = light / max(np.percentile(light, 97), 0.2)
    pit = nd.grey_closing(light, (9, 9)) - light
    return (light < 0.17) | ((pit > 0.3) & (light < 0.33))


def one(path):
    im = Image.open(path).convert("RGB")
    size = np.array(im.size)
    im = im.resize(tuple((size * 760 / size.min()).astype(int)), Image.LANCZOS)
    lead = lead_of(np.asarray(im, np.float32) / 255)
    away = nd.distance_transform_edt(~lead)
    reach = np.percentile(away[(away > 0) & (away < 60)], 80)
    # The scale at which four fifths of the glass is within five texels of a line.
    k = np.clip(5.0 / reach, 0.25, 1.0)
    im = im.resize(tuple((np.array(im.size) * k).astype(int)), Image.LANCZOS)
    rgb = np.asarray(im, np.float32) / 255
    lead = lead_of(rgb)
    if min(lead.shape) < 96:
        return None
    inside = nd.distance_transform_edt(lead)
    outside = nd.distance_transform_edt(~lead)
    signed = np.clip((outside - inside) / FAR, -1, 1)
    clean = nd.distance_transform_edt(nd.binary_dilation(lead), return_distances=False, return_indices=True)
    glass = rgb[clean[0], clean[1]]
    glass = glass / max(np.percentile(glass.max(-1), 96), 0.35)
    top, low = glass.max(-1), glass.min(-1)
    colour = (top - low) * (top > 0.12)
    grey = (top - low < 0.07) & (nd.generic_gradient_magnitude(top, nd.sobel) < 0.12)
    # A blank wall or a table behind the glass is a large area without a line.
    flat, _ = nd.label(nd.binary_opening(grey, iterations=2))
    size = np.bincount(flat.ravel())
    size[0] = 0
    blank = (size[flat] > 700) | (outside > 15) | (nd.uniform_filter(lead.astype(np.float32), 25) > 0.9)
    box = lambda v: nd.uniform_filter(v.astype(np.float32), 64)
    good = np.clip((box(colour) - 0.25) / 0.25, 0, 1) * (nd.uniform_filter(blank.astype(np.float32), 100) < 0.02) * (box(lead) < 0.45) * (box(lead) > 0.06)
    good[:34] = good[-34:] = 0
    good[:, :34] = good[:, -34:] = 0
    v = np.dstack((np.clip(glass, 0, 1) ** 0.5, 0.5 + 0.5 * signed))
    return np.uint8(255 * v + 0.5), np.uint8(255 * good)


if __name__ == "__main__":
    out = Path(sys.argv[1])
    rows = [x for x in json.loads((out / "list.json").read_text()) if not any(w in x["title"] for w in MODERN) and not any(w in x["title"].lower() for w in NOT_GLASS)]
    with Pool(12) as pool:
        got = pool.map(one, [out / "raw" / (x["id"] + ".jpg") for x in rows], chunksize=2)
    kept = [(x, *g) for x, g in zip(rows, got) if g and (g[1] > 60).mean() > 0.02]
    order = np.random.default_rng(5).permutation(len(kept))
    data, names = {}, {}
    for k, i in enumerate(order):
        x, v, good = kept[i]
        split = "test" if k % 8 == 0 else "valid" if k % 8 == 4 else "train"
        data[f"{split}_{k}"], data[f"{split}_{k}_good"] = v, good
        names[k] = [split, x["id"]]
    np.savez(out / "glass.npz", **data)
    (out / "split.json").write_text(json.dumps(names))
    print(len(rows), "photographs,", len(kept), "kept", sum(v.nbytes for v in data.values()) >> 20, "MB")
    # A look at crops as the network will see them.
    g, tiles = np.random.default_rng(1), []
    keys = [k for k in data if k.startswith("train") and not k.endswith("good")]
    for _ in range(96):
        k = keys[g.integers(len(keys))]
        good = data[k + "_good"].astype(float).ravel()
        y, x = divmod(g.choice(len(good), p=good / good.sum()), data[k].shape[1])
        y, x = np.clip(y - 64, 0, data[k].shape[0] - 128) if data[k].shape[0] >= 128 else 0, np.clip(x - 32, 0, data[k].shape[1] - 64)
        c = np.zeros((128, 64, 4))
        part = data[k][y : y + 128, x : x + 64] / 255.0
        c[: part.shape[0]] = part
        edge = np.clip((c[..., 3:] - 0.5) * 5 + 0.3, 0, 1)
        tiles.append(np.concatenate((c[..., :3] * edge, (c[..., :3] * edge)[:, ::-1]), 1))
    rows_ = [np.concatenate(tiles[i : i + 12], 1) for i in range(0, 96, 12)]
    Image.fromarray(np.uint8(255 * np.concatenate(rows_))).save(out / "crops.jpg", quality=90)
