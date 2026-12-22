"""Train a point generator (PGN1) on a figure drawn in training/figures/.

The drawing is the only input. Batches are stratified along a Hilbert curve
through the ink, so every batch touches every part of the figure.
"""

import argparse
import hashlib
import importlib.util
import os
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SIZE = 512
STEPS = 13000


class Pen:
    def __init__(self):
        from PIL import Image

        self.ink = Image.new("F", (SIZE * 2, SIZE * 2), 0)

    @staticmethod
    def smooth(points, closed):
        p = np.asarray(points, float)
        n = len(p)
        out = []
        for i in range(n if closed else n - 1):
            q = [p[(i + k) % n] if closed else p[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2)]
            for t in np.linspace(0, 1, 14, endpoint=False):
                out.append(
                    0.5
                    * (
                        2 * q[1]
                        + (q[2] - q[0]) * t
                        + (2 * q[0] - 5 * q[1] + 4 * q[2] - q[3]) * t**2
                        + (3 * q[1] - q[0] - 3 * q[2] + q[3]) * t**3
                    )
                )
        if not closed:
            out.append(p[-1])
        return np.array(out)

    def _lay(self, paint, value, replace=False):
        from PIL import Image, ImageChops, ImageDraw

        mask = Image.new("L", self.ink.size, 0)
        paint(ImageDraw.Draw(mask))
        layer = Image.fromarray(np.asarray(mask, np.float32) / 255 * value)
        old = np.asarray(self.ink)
        new = np.where(np.asarray(mask) > 0, 0, old) if replace else np.maximum(old, np.asarray(layer))
        self.ink = Image.fromarray(new.astype(np.float32))

    @staticmethod
    def _px(points):
        return [((x + 1) * SIZE, (1 - y) * SIZE) for x, y in np.asarray(points, float)]

    def _stroke(self, points, width, value):
        px = self._px(points)
        r = width * SIZE / 2

        def paint(d):
            d.line(px, fill=255, width=max(1, round(2 * r)))
            for x, y in px:
                d.ellipse((x - r, y - r, x + r, y + r), fill=255)

        self._lay(paint, value)

    def curve(self, points, width=0.03, value=1.0):
        self._stroke(self.smooth(points, False), width, value)

    def line(self, points, width=0.03, value=1.0):
        self._stroke(points, width, value)

    def shape(self, points, fill=0.25, line=0.03, value=1.0, smooth=True):
        p = self.smooth(points, True) if smooth else np.asarray(points, float)
        if fill:
            self._lay(lambda d: d.polygon(self._px(p), fill=255), fill)
        if line:
            self._stroke(np.concatenate((p, p[:1])), line, value)

    def dot(self, x, y, r=0.03, value=1.0):
        self._lay(lambda d: d.ellipse([*self._px([(x - r, y + r)])[0], *self._px([(x + r, y - r)])[0]], fill=255), value)

    def erase(self, x, y, r=0.03):
        self._lay(
            lambda d: d.ellipse([*self._px([(x - r, y + r)])[0], *self._px([(x + r, y - r)])[0]], fill=255), 0, True
        )


def load(name):
    path = ROOT / "training/figures" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"figure_{name}", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    pen = Pen()
    module.draw(pen)
    ink = np.asarray(pen.ink).reshape(SIZE, 2, SIZE, 2).mean((1, 3))
    if ink.sum() < 40:
        raise SystemExit(f"{name} is empty")
    return ink, path


def hilbert(x, y, bits=9):
    d = np.zeros(len(x), np.int64)
    x, y = x.copy(), y.copy()
    s = 1 << (bits - 1)
    while s:
        rx, ry = (x & s) > 0, (y & s) > 0
        d += s * s * ((3 * rx) ^ ry)
        swap = ~ry
        flip = swap & rx
        x[flip], y[flip] = (s - 1 - x[flip]) & (2 * s - 1), (s - 1 - y[flip]) & (2 * s - 1)
        x[swap], y[swap] = y[swap], x[swap].copy()
        s >>= 1
    return d


class Drawn:
    plan = (STEPS, 128, 64)

    def __init__(self, name):
        import torch

        ink, path = load(name)
        ys, xs = np.nonzero(ink > 0.01)
        order = np.argsort(hilbert(xs, ys))
        ys, xs = ys[order], xs[order]
        weight = ink[ys, xs].astype(np.float64)
        self.cdf = torch.tensor((weight.cumsum() / weight.sum()).astype(np.float32))
        self.spots = torch.tensor(np.stack((xs, ys), 1).astype(np.float32))
        self.digest = hashlib.sha256(path.read_bytes()).hexdigest()

    def sampler(self, _, *, stratified=False):
        import torch

        def batch(n, generator):
            v = torch.rand(n, generator=generator)
            if stratified:
                v = (torch.randperm(n, generator=generator) + v) / n
            i = torch.searchsorted(self.cdf, v).clamp_max(len(self.cdf) - 1)
            p = (self.spots[i] + torch.rand(n, 2, generator=generator)) / SIZE * 2 - 1
            return torch.stack((p[:, 0], -p[:, 1]), 1) * 0.97

        return batch

    def report(self, _):
        return {"drawing": self.digest}


def look(name, out):
    from PIL import Image

    ink, _ = load(name)
    image = Image.fromarray((255 * np.clip(ink, 0, 1)).astype(np.uint8))
    out.mkdir(parents=True, exist_ok=True)
    pgn = ROOT / "models/figures" / f"{name}.pgn"
    if pgn.exists():
        # Drawing on the left, the generator's 2048 particles on the right.
        import torch
        from train import network

        raw = np.frombuffer(pgn.read_bytes()[8:], "<f4").copy()
        g = network(2, 0)
        at = 4096
        with torch.no_grad():
            for p in g.parameters():
                p.copy_(torch.tensor(raw[at : at + p.numel()]).view_as(p))
                at += p.numel()
            points = g(torch.tensor(raw[:4096]).view(-1, 2)).numpy()
        right = np.zeros((SIZE, SIZE), np.float32)
        px = np.clip(((points * [1, -1] + 1) * SIZE / 2).astype(int), 0, SIZE - 2)
        for dx in (0, 1):
            for dy in (0, 1):
                np.add.at(right, (px[:, 1] + dy, px[:, 0] + dx), 0.7)
        pair = Image.new("L", (SIZE * 2, SIZE))
        pair.paste(image, (0, 0))
        pair.paste(Image.fromarray((255 * np.clip(right, 0, 1)).astype(np.uint8)), (SIZE, 0))
        image = pair
    image.save(out / f"{name}.png")
    print(out / f"{name}.png")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--look", nargs="+")
    p.add_argument("--names", nargs="+")
    p.add_argument("--steps", type=int, default=STEPS)
    p.add_argument("--out", type=Path, default=ROOT / "models/figures")
    p.add_argument("--jobs", type=int, default=1)
    args = p.parse_args()
    for name in args.look or []:
        look(name, ROOT / "build/figures")
    if args.names and len(args.names) > 1:
        env = {**os.environ, "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1"}
        queue, running, failed = list(args.names), {}, []
        while queue or running:
            while queue and len(running) < args.jobs:
                name = queue.pop(0)
                command = [sys.executable, "-B", __file__, "--names", name, "--steps", str(args.steps)]
                running[name] = subprocess.Popen([*command, "--out", str(args.out)], env=env)
            for name, child in list(running.items()):
                try:
                    code = child.wait(timeout=0.3)
                except subprocess.TimeoutExpired:
                    continue
                running.pop(name)
                if code:
                    failed.append(name)
        if failed:
            raise SystemExit("Failed: " + " ".join(failed))
    elif args.names:
        import torch
        from train import train

        torch.set_num_threads(1)
        name = args.names[0]
        train(name, args.out, steps=args.steps, subject=Drawn(name), formulation="unified_v21")
