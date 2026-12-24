"""Bones for the ground of mycelium: height maps of published 3D scans.

    python mycelium_bones.py FOLDER OUT.js      # FOLDER/<zenodo record>.glb

The scans are CC BY 4.0, the raven CC0, from the Zenodo copies of Objaverse / Sketchfab models. They
are listed with their makers in training/dark/mycelium.md. All are animals.
Changes: seen from one side, sunk to about their widest line, the overhangs filled with
earth, reduced to 192 x 192 bytes each.
"""

import base64
import json
import struct
import sys
import zlib
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

SIZE = 192
STEEP = 1.7
BANK = 0.62
SOFT = 0.22
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def turn(axis, a):
    c, s = np.cos(a), np.sin(a)
    return np.array({
        "x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]],
    }[axis])


H = np.pi / 2
# Record, how it is turned towards us, which share of its outline lies under the earth.
# They lie as they would on the ground, seen from the front and from above.
VIEWS = [
    ("10309125", turn("x", 0.15) @ turn("y", H), 0.7),  # saber-toothed cat
    ("10330172", turn("x", 0.95) @ turn("y", 3 * H), 0.6),  # drill
    ("10262260", turn("z", -H) @ turn("x", H), 0.12),  # bison
    ("10269252", turn("x", 0.95), 0.45),  # raven
    ("10239664", turn("x", 0.95), 0.5),  # ibex
    ("10302350", turn("x", -0.3) @ turn("z", -H) @ turn("x", H), 0.6),  # horse
    ("10286714", turn("x", H), 0.5),  # jaw of a deer
    ("10322255", np.eye(3), 0.5),  # antler
]


def matrix(node):
    if "matrix" in node:
        return np.array(node["matrix"]).reshape(4, 4).T
    m = np.eye(4)
    if "rotation" in node:
        x, y, z, w = node["rotation"]
        m[:3, :3] = [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    if "scale" in node:
        m[:3, :3] = m[:3, :3] * np.array(node["scale"])
    if "translation" in node:
        m[:3, 3] = node["translation"]
    return m


def load(path):
    data = path.read_bytes()
    n = struct.unpack_from("<I", data, 12)[0]
    j, body = json.loads(data[20 : 20 + n]), data[28 + n :]

    def read(i):
        a = j["accessors"][i]
        view, kind, n = j["bufferViews"][a["bufferView"]], TYPES[a["componentType"]], WIDTHS[a["type"]]
        at, stride = view.get("byteOffset", 0) + a.get("byteOffset", 0), view.get("byteStride", 0)
        width = np.dtype(kind).itemsize * n
        if stride in (0, width):
            return np.frombuffer(body, kind, a["count"] * n, at).reshape(-1, n)
        raw = np.lib.stride_tricks.as_strided(np.frombuffer(body, np.uint8, offset=at), (a["count"], width), (stride, 1))
        return np.ascontiguousarray(raw).view(kind).reshape(-1, n)

    points, faces, count = [], [], 0
    todo = [(i, np.eye(4)) for i in j["scenes"][j.get("scene", 0)]["nodes"]]
    while todo:
        i, m = todo.pop()
        node = j["nodes"][i]
        m = m @ matrix(node)
        todo += [(k, m) for k in node.get("children", [])]
        for part in j["meshes"][node["mesh"]]["primitives"] if "mesh" in node else []:
            v = read(part["attributes"]["POSITION"]) @ m[:3, :3].T + m[:3, 3]
            points.append(v)
            faces.append(read(part["indices"]).reshape(-1, 3).astype(int) + count)
            count += len(v)
    return np.concatenate(points), np.concatenate(faces)


def bank(h, mask, fall):
    """The slopes of `fall` a pixel that rest against h inside the mask."""
    out, reach = h.copy(), int(h.max() / fall) + 1
    a = np.where(mask, h, 0)
    for dy in range(-reach, reach + 1):
        for dx in range(-reach, reach + 1):
            d = np.hypot(dx, dy) * fall
            if 0 < d < 1 and max(abs(dx), abs(dy)) < SIZE:
                part = a[max(0, -dy) : SIZE - max(0, dy), max(0, -dx) : SIZE - max(0, dx)] - d
                to = out[max(0, dy) : SIZE + min(0, dy), max(0, dx) : SIZE + min(0, dx)]
                np.maximum(to, part, out=to)
    return out


def seen(points, faces, view, under):
    """Bytes: 0 is no bone, 254 the nearest to us; the last bit says that it is earth."""
    v = points @ view.T
    low, high = np.quantile(v, 0.0005, 0), np.quantile(v, 0.9995, 0)
    v = v - (low + high) / 2
    half = (high - low)[:2].max() / 2 * 1.26
    a, b, c = (v[faces[:, i]] for i in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    g = np.random.default_rng(0)
    big = 2 * SIZE
    z = np.full(big * big, -9.0)
    for _ in range(5):
        i = g.choice(len(faces), 1200000, p=area / area.sum())
        r = g.random((len(i), 2))
        r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r)
        p = a[i] + (b[i] - a[i]) * r[:, :1] + (c[i] - a[i]) * r[:, 1:]
        x = ((p[:, 0] / half + 1) / 2 * big).astype(int).clip(0, big - 1)
        y = ((p[:, 1] / half + 1) / 2 * big).astype(int).clip(0, big - 1)
        np.maximum.at(z, y * big + x, p[:, 2] / half)
    z = z.reshape(big, big)
    z = nd.grey_closing(z, 3)
    tall = (high - low)[2] / 2 / half
    # The ground comes up to about the widest line of the bone, where nothing overhangs.
    mask = z > -2
    label, n = nd.label(mask)
    mask = label == 1 + np.argmax(np.bincount(label.ravel())[1:])
    rim = mask & ~nd.binary_erosion(mask, iterations=5)
    floor = np.quantile(z[rim], under)
    z = np.where(mask, z, floor)
    # What stands up, such as the tips of horns, is bent down a little.
    z, tall = (floor + SOFT * np.tanh((np.maximum(v, floor) - floor) / SOFT) for v in (z, tall))
    z = nd.gaussian_filter(np.maximum(z, floor), 0.7).reshape(SIZE, 2, SIZE, 2).mean((1, 3))
    label, n = nd.label(z > floor + 0.01)
    keep = label > 0
    for i, count in enumerate(np.bincount(label.ravel())[1:], 1):
        if count < 60:
            keep[label == i] = False
    h = np.where(keep, (z - floor) / (tall - floor), 0).clip(0, 1)
    # A height map cannot overhang: no side is steeper than about sixty degrees. Around the
    # bone and its pockets earth lies against it in a gentle slope, which ends inside the frame.
    pockets = nd.binary_closing(np.pad(keep, SIZE), iterations=SIZE // 8)[SIZE:-SIZE, SIZE:-SIZE]
    y, x = np.abs(np.linspace(-1, 1, SIZE))[:, None], np.abs(np.linspace(-1, 1, SIZE))
    fade = np.clip((0.97 - np.maximum(x, y)) / 0.25, 0, 1)
    deep = tall - floor
    inside = bank(h, keep, STEEP / (SIZE / 2) / deep)
    out = np.where(keep | pockets, inside, np.maximum(bank(h, keep, BANK / (SIZE / 2) / deep) * fade, np.where(fade < 1, 0, inside)))
    earth = out > h + 0.004
    print("depth", round(float(deep), 3), flush=True)
    return (np.rint(127 * out).astype(np.uint8) << 1) | earth, float(deep)


def main(folder, out):
    maps, deep = [], []
    for record, view, under in VIEWS:
        print(record, end=" ")
        h, d = seen(*load(folder / (record + ".glb")), view, under)
        maps.append(h)
        deep.append(round(d, 3))
    raw = np.stack(maps)
    # Differences along a row pack better.
    pack = zlib.compressobj(9, wbits=-15)
    data = pack.compress(np.diff(raw, axis=2, prepend=np.uint8(0)).tobytes()) + pack.flush()
    text = base64.b64encode(data).decode()
    out.write_text(
        "// Written by training/dark/mycelium_bones.py from CC BY 4.0 and CC0 scans. Credits: training/dark/mycelium.md\n"
        f"export const side = {SIZE};\n// Height of each above the ground, as a share of half its frame.\nexport const depths = {json.dumps(deep)};\n"
        f"export const bones =\n  '{text}';\n"
    )
    print(len(text))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
