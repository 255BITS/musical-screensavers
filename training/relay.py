"""Measure the local light in a scene for the particle relay.

An input describes a soft patch of low-contrast light, with no information
about which individual feature the particles should meet. The training
example uses the brighter edges in that neighbourhood. Both come from
renders, without a model in the loop. Keep only compact measurements.
"""

import argparse
import base64
import hashlib
import json
from functools import cache
from pathlib import Path

import numpy as np
import torch

ROOT = Path(__file__).resolve().parents[1]
STAGE = ROOT / "src/transitions"
AZIMUTH = STAGE / "relay.json"
LABELS = ROOT / "training/relay-targets.bin"
COLS, ROWS = 8, 5
CELLS = COLS * ROWS


def scene_names():
    return list(json.loads((STAGE / "scenes.json").read_bytes()))


def kernel():
    yy, xx = np.mgrid[:45, :80]
    y, x = np.mgrid[:ROWS, :COLS]
    # Grid distances in cells. WebGL and the map recorder both point Y up.
    dx = ((xx.ravel() + 0.5) * COLS / 80)[None, :] - x.reshape(-1, 1) - 0.5
    dy = ((yy.ravel() + 0.5) * ROWS / 45)[None, :] - y.reshape(-1, 1) - 0.5

    def blur(s):
        weight = np.exp(-0.5 * (dx**2 + dy**2) / s**2)
        return weight / weight.sum(1, keepdims=True)

    broad = blur(0.98)
    local = blur(0.83)
    # Only the low-pass gradient needs to be zero in a flat patch at
    # the edge. The brighter region must stay within the picture.
    wx = broad * (dx - (dx * broad).sum(1, keepdims=True))
    wy = broad * (dy - (dy * broad).sum(1, keepdims=True))
    return broad, wx, wy, local, local * dx, local * dy


def patch(images, filters):
    rgb = images.astype(float) / 255.0
    light = rgb @ [0.25, 0.59, 0.16]
    edges = np.hypot(*np.gradient(light, axis=(1, 2)))
    broad, wx, wy, local, lx, ly = filters
    tone = (rgb[..., 0] - rgb[..., 2]).mean(0).ravel()
    avg = light.mean(0).ravel()
    detail = edges.mean(0).ravel()
    flux = broad @ avg
    grad = 0.095 + flux
    features = [
        3.45 * (wx @ avg) / grad,
        3.45 * (wy @ avg) / grad,
        (flux - 0.26) * 3.71,
        2.71 * (broad @ tone),
        13.0 * (broad @ detail) - 0.66,
    ]
    # The target favours luminous contours, e.g. fins, city lights and
    # star trails. A small ambient term keeps an empty sky well behaved.
    power = (0.021 + (light + 0.56 * edges) ** 2).mean(0).ravel()
    value = local @ power
    target = [
        (lx @ power) / value,
        (ly @ power) / value,
        2.48 * (value**0.5 - 0.37),
        2.32 * (local @ tone),
    ]
    return np.tanh(np.stack(features + [x * 1.06 for x in target], axis=1))


def renders(source, names):
    records = [json.loads(Path(path).read_bytes()) for path in source]
    if not all(list(data) == names or set(data) == set(names) for data in records):
        raise ValueError("All scenes must be present in each recording")
    for name in names:
        frames = [
            base64.b64decode(row) for data in records for row in data[name]["data"]
        ]
        yield np.stack(
            [np.frombuffer(row, dtype=np.uint8).reshape(45, 80, 3) for row in frames]
        )


def measured(directory, seeds):
    filters = kernel()
    views = []
    names = scene_names()
    for engine in ("gl", "canvas"):
        inputs = [directory / f"{engine}-{s}.json" for s in seeds]
        views.append(
            np.stack([patch(rows, filters) for rows in renders(inputs, names)])
        )
    return np.stack(views, axis=1)


def record(directory):
    data = np.rint(127 * measured(directory, (19, 232))).astype(np.int8)
    entries = {
        name: base64.b64encode(row[:, :, :5].tobytes()).decode("ascii")
        for name, row in zip(scene_names(), data, strict=True)
    }
    text = json.dumps(entries, indent=2) + "\n"
    AZIMUTH.write_text(text)
    LABELS.write_bytes(hashlib.sha256(text.encode()).digest() + data[..., 5:].tobytes())
    print(len(data), "scenes", len(text), "bytes before compression")


@cache
def tables():
    body = AZIMUTH.read_bytes()
    archive = LABELS.read_bytes()
    entries = json.loads(body)
    if list(entries) != scene_names() or archive[:32] != hashlib.sha256(body).digest():
        raise ValueError("Different light measurements and training examples")

    def decode(data, n):
        x = np.frombuffer(data, np.int8).reshape(len(entries), 2, CELLS, n).copy()
        return torch.tensor(x, dtype=torch.float32) / 127.0

    return decode(b"".join(base64.b64decode(k) for k in entries.values()), 5), decode(
        archive[32:], 4
    )


def draw(src, dst, sound, rng):
    # Each scene pair uses one rendering mode and sector on both sides.
    features, labels = tables()
    view = torch.randint(2, src.shape, generator=rng)
    lane = torch.randint(CELLS, src.shape, generator=rng)
    x = (lane % COLS + 0.5) * 2 / COLS - 1
    y = (lane // COLS + 0.5) * 2 / ROWS - 1
    return (
        torch.cat(
            [
                features[src, view, lane],
                features[dst, view, lane],
                torch.stack([x, y], 1),
                sound,
            ],
            1,
        ),
        torch.cat([labels[src, view, lane], labels[dst, view, lane]], 1),
    )


def target(cue, style, labels):
    # Transfer from a light in the old shot to a light in the next.
    # The same latent controls both ends, with room to bend between them.
    dx, dy, light, warm, X, Y, shine, heat = labels.unbind(1)
    a, b, c, d, e, f = style.unbind(1)
    energy, pitch, attack, change = cue[:, 12:].unbind(1)
    return torch.stack(
        [
            dx + 0.19 * a + 0.11 * c,
            dy + 0.19 * b + 0.11 * d,
            X + 0.17 * a - 0.15 * c,
            Y + 0.17 * b - 0.15 * d,
            0.29 * energy + 0.39 * attack + 0.31 * (light - shine) + 0.28 * e,
            0.52 * (warm - heat) + 0.39 * change + 0.34 * c - 0.12 * f,
            0.31 * attack + 0.26 * pitch - 0.42 * (light + shine) + 0.29 * f,
            0.54 * (warm + heat) + 0.34 * pitch + 0.24 * b - 0.18 * e,
        ],
        1,
    ).tanh()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    record(parser.parse_args().directory)
