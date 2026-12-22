"""Learn the strokes of a scene from its own pictures.

A song title used to borrow two colours from the picture behind it. A graft
learns the material instead. We follow bright ridges through frames of one
scene (a tentacle, a band of a ring, a groove, the rim of a petal), straighten
them into strands, and let ParticleGAN learn to paint new ones.

The generator paints a whole strand at once: its outputs are the weights of 64
patterns measured on that scene. The critic judges complete strands, four at a
time from one picture, so it sees a missing pattern or a repeated one. Moving
between two learned rows morphs one strand into another while it is on screen.

    node tools/build.mjs --qa && node tools/graft/capture.mjs
    python -B training/graft.py --names koi medusa --jobs 6
"""

import argparse
import copy
import hashlib
import json
import math
import os
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
# Arrangements (palette and layout) for learning, and two that stay sealed.
SEEDS = {"train": (709, 2411, 131, 877, 1453, 3301, 4099, 6011), "holdout": (5077, 7307)}
# More to learn from, for a scene whose seeds choose between several subjects.
MORE = json.loads((ROOT / "tools/graft/more.json").read_bytes())
# The last moment of every training arrangement chooses the checkpoint.
VALID_TIME = "26.3"
ALONG, ACROSS = 48, 16
CUES, PARTICLES, LATENT = 8, 384, 12
PATTERNS, WIDTH = 64, 96
SCALES = (2.4, 4.6, 8.6)
LUM = np.array([0.25, 0.59, 0.16], dtype=np.float32)


def context(small):
    """Two colours of a 32 x 18 light meter: the bright ink and its bed.

    src/transport/cast/graft.js repeats this on the reading the player gets.
    """
    rgb = small.reshape(-1, 3).astype(np.float32) / 255
    lum = rgb @ LUM
    ink = lum**3 + 1e-6
    bed = (1 - lum) ** 3 + 1e-6
    return np.concatenate(((rgb * ink[:, None]).sum(0) / ink.sum(), (rgb * bed[:, None]).sum(0) / bed.sum()))


def meter(image):
    """Match src/transport/light.js: energy mean of 4 x 4 samples per cell."""
    from PIL import Image

    data = np.asarray(image.resize((128, 72), Image.BOX), dtype=np.float32)
    return np.sqrt((data**2).reshape(18, 4, 32, 4, 3).mean((1, 3)))


def strands(path, rng, count=900):
    """Follow ridges of the picture. Returns straightened RGB strips."""
    from PIL import Image
    from scipy.ndimage import gaussian_filter, map_coordinates

    image = Image.open(path).convert("RGB")
    rgb = np.asarray(image, dtype=np.float32) / 255
    lum = rgb @ LUM
    chroma = rgb.max(2) - rgb.min(2)
    height, width = lum.shape
    best = np.zeros_like(lum)
    size = np.zeros_like(lum)
    angle = np.zeros_like(lum)
    for sigma in SCALES:
        xx = gaussian_filter(lum, sigma, order=(0, 2))
        yy = gaussian_filter(lum, sigma, order=(2, 0))
        xy = gaussian_filter(lum, sigma, order=(1, 1))
        mean, diff = 0.5 * (xx + yy), 0.5 * (xx - yy)
        root = np.hypot(diff, xy)
        # A bright ridge has one strongly negative curvature.
        power = sigma**1.72 * np.maximum(0, root - mean)
        across = 0.5 * np.arctan2(2 * xy, xx - yy) + 0.5 * np.pi
        pick = power > best
        best = np.where(pick, power, best)
        size = np.where(pick, sigma, size)
        # Eigenvector of the larger eigenvalue runs along a bright ridge.
        angle = np.where(pick, across - 0.5 * np.pi, angle)
    glow = gaussian_filter(lum, 4.0)
    weight = best * (0.16 + glow) * (0.35 + chroma)
    edge = 26
    weight[:edge] = weight[-edge:] = 0
    weight[:, :edge] = weight[:, -edge:] = 0
    p = weight.ravel() / max(weight.sum(), 1e-9)
    spots = rng.choice(p.size, count, p=p)
    y0, x0 = np.divmod(spots, width)
    radius = 1.55 * size[y0, x0]
    cos2, sin2 = np.cos(2 * angle), np.sin(2 * angle)
    track = np.zeros((count, ALONG, 4), np.float32)
    half = ALONG // 2
    for sign in (-1, 1):
        x, y = x0.astype(np.float32), y0.astype(np.float32)
        a = angle[y0, x0]
        dx, dy = sign * np.cos(a), sign * np.sin(a)
        for j in range(half + (sign < 0)):
            track[:, half + sign * j] = np.stack((x, y, sign * dx, sign * dy), 1)
            step = 0.36 * radius
            x, y = x + step * dx, y + step * dy
            at = (np.clip(y, 0, height - 1), np.clip(x, 0, width - 1))
            c = map_coordinates(cos2, at, order=1)
            s = map_coordinates(sin2, at, order=1)
            a = 0.5 * np.arctan2(s, c)
            ex, ey = np.cos(a), np.sin(a)
            flip = np.where(ex * dx + ey * dy < 0, -1, 1)
            dx, dy = 0.6 * dx + 0.4 * flip * ex, 0.6 * dy + 0.4 * flip * ey
            norm = np.maximum(np.hypot(dx, dy), 1e-4)
            dx, dy = dx / norm, dy / norm
    n = np.linspace(-1, 1, ACROSS, dtype=np.float32)
    px = track[:, :, None, 0] - track[:, :, None, 3] * n * radius[:, None, None]
    py = track[:, :, None, 1] + track[:, :, None, 2] * n * radius[:, None, None]
    grid = [np.clip(py, 0, height - 1).ravel(), np.clip(px, 0, width - 1).ravel()]
    strips = np.stack(
        [map_coordinates(rgb[..., k], grid, order=1).reshape(px.shape) for k in range(3)], -1
    )
    vivid = (strips @ LUM).mean((1, 2)) + 0.4 * (strips.max(-1) - strips.min(-1)).mean((1, 2))
    return strips.astype(np.float32), size[y0, x0], vivid, context(meter(image))


def library(name, split, frames):
    """Group the strands of a picture by width and brightness."""
    groups = []
    seeds = SEEDS["holdout"] if split == "holdout" else (*SEEDS["train"], *MORE.get(name, ()))
    for path in sorted(frames.glob(f"{name}-*.jpg")):
        _, seed, at = path.stem.rsplit("-", 2)
        if int(seed) not in seeds or (split != "holdout" and (at == VALID_TIME) != (split == "valid")):
            continue
        digest = hashlib.sha256(path.name.encode()).digest()
        rng = np.random.default_rng(int.from_bytes(digest[:4], "little"))
        strips, sizes, vivid, colours = strands(path, rng, 620 if split == "train" else 420)
        for sigma in SCALES:
            index = np.flatnonzero(sizes == sigma)
            if len(index) < 36:
                continue
            # A name has to be read, so the dimmest quarter is left out.
            index = index[np.argsort(vivid[index])][len(index) // 4 :]
            for part in range(3):
                pick = index[part * len(index) // 3 : (part + 1) * len(index) // 3]
                cue = [*(2 * colours - 1), 2 * SCALES.index(sigma) / 2 - 1, part - 1]
                groups.append((strips[pick], np.array(cue, np.float32)))
    if not groups:
        raise SystemExit(f"No {split} strands for {name}")
    return groups


def planes(rgb):
    """Light at full size and two colour differences at half: 1152 numbers."""
    y = rgb @ LUM
    half = rgb.reshape(*rgb.shape[:-3], ALONG // 2, 2, ACROSS // 2, 2, 3).mean((-4, -2))
    warm = half[..., 0] - half @ LUM
    cool = half[..., 2] - half @ LUM
    flat = lambda v: v.reshape(*rgb.shape[:-3], -1)
    return np.concatenate((flat(y), flat(warm), flat(cool)), -1)


def paint(v):
    """The inverse, for the comparison sheet. The player does this on the GPU."""
    n = ALONG * ACROSS
    up = lambda p: p.reshape(-1, ALONG // 2, ACROSS // 2).repeat(2, 1).repeat(2, 2)
    y = v[:, :n].reshape(-1, ALONG, ACROSS)
    warm, cool = up(v[:, n : n + n // 4]), up(v[:, n + n // 4 :])
    r, b = y + warm, y + cool
    return np.stack((r, (y - LUM[0] * r - LUM[2] * b) / LUM[1], b), -1)


def turned(strips):
    """A strand has no head or tail, and no left or right."""
    return np.concatenate((strips, strips[:, ::-1], strips[:, :, ::-1], strips[:, ::-1, ::-1]))


class Patterns:
    """The scene's own vocabulary: 64 principal patterns of its strands."""

    def __init__(self, groups):
        data = np.concatenate([planes(turned(s)) for s, _ in groups]).astype(np.float64)
        self.mean = data.mean(0)
        data -= self.mean
        # The colour planes are smaller. Weigh every plane by its area.
        self.weight = np.r_[np.ones(ALONG * ACROSS), np.full(ALONG * ACROSS // 2, 3.0)] ** 0.5
        cov = (data * self.weight).T @ (data * self.weight) / len(data)
        value, vector = np.linalg.eigh(cov)
        order = np.argsort(-value)[:PATTERNS]
        self.kept = float(value[order].sum() / value.sum())
        self.basis = vector[:, order].T
        # Halfway between raw and whitened. Broad strokes still lead, and
        # the critic can also see the fine ones.
        self.scale = value[order].clip(1e-9) ** 0.25 * value[order[0]] ** 0.25 * 1.8

    def read(self, strips):
        return ((planes(strips) - self.mean) * self.weight @ self.basis.T / self.scale).astype(np.float32)

    def table(self):
        """What the player multiplies: mean, then one signed image per pattern."""
        return np.concatenate((self.mean[None], self.basis * self.scale[:, None] / self.weight)).astype(np.float32)


class Strands:
    def __init__(self, groups, patterns):
        import torch

        codes = [patterns.read(turned(s)) for s, _ in groups]
        self.sizes = torch.tensor([len(c) for c in codes])
        self.starts = torch.cat((torch.zeros(1, dtype=torch.long), self.sizes.cumsum(0)[:-1]))
        self.data = torch.tensor(np.concatenate(codes))
        self.cues = torch.tensor(np.stack([c for _, c in groups]))

    def batch(self, rng, count, pack):
        """The same cue for `pack` different strands of one picture."""
        import torch

        g = torch.randint(len(self.sizes), (count,), generator=rng)
        rows = [
            (torch.rand(count, generator=rng) * self.sizes[g]).long() + self.starts[g] for _ in range(pack)
        ]
        # A little play in the light stops ten pictures becoming ten switches.
        cue = self.cues[g] + 0.06 * torch.randn(count, CUES, generator=rng)
        return cue, self.data[torch.cat(rows)]


class Probe:
    """Distance between whole clouds of strands, never between matched pairs."""

    def __init__(self, strands, seed, scale):
        import torch
        from torch.nn.functional import normalize

        rng = torch.Generator().manual_seed(seed)
        x, y = strands.batch(rng, PARTICLES * 4, 2)
        self.x = x * scale
        a, b = y.chunk(2)
        self.variation = (a - b).abs().mean(0)
        self.basis = torch.cat(
            (torch.eye(PATTERNS), normalize(torch.randn(PATTERNS, 160, generator=rng), dim=0)), 1
        )
        self.cues = normalize(torch.randn(CUES, self.basis.shape[1], generator=rng), dim=0)
        self.real = self.project(a)
        self.floor = (self.project(b) - self.real).abs().mean().item()

    def project(self, y):
        return (y @ self.basis + self.x @ self.cues).sort(0).values

    def check(self, net, prior):
        import torch

        with torch.no_grad():
            rows = prior.repeat(4, 1)
            pred = net(torch.cat((rows, self.x), 1))
            other = net(torch.cat((rows.roll(71, 0), self.x), 1))
            w1 = (self.project(pred) - self.real).abs().mean()
            shuffled = (self.project(pred.roll(113, 0)) - self.real).abs().mean()
            ratio = (pred - other).abs().mean(0) / self.variation.clamp_min(0.004)
            result = {
                "w1": w1,
                "shuffled_w1": shuffled,
                "floor_w1": torch.tensor(self.floor),
                "spread_error": (ratio.clamp_max(3) - 1).abs().mean(),
                "variation": (pred - other).abs().mean() / self.variation.mean().clamp_min(1e-4),
                "peak": pred.abs().max(),
            }
        return {k: round(v.item(), 6) for k, v in result.items()}


def rank(m):
    return round(m["w1"] + 0.03 * m["spread_error"], 7)


def packed(weights, patterns):
    """PGN5: header, prior and MLP as floats, then the patterns as bytes."""
    table = patterns.table()
    head = struct.pack("<4s7H", b"PGN5", WIDTH, PARTICLES, LATENT, CUES, PATTERNS, ALONG, ACROSS)
    net = b"".join(v.detach().numpy().astype("<f4").tobytes() for v in weights)
    size = np.abs(table).max(1).clip(1e-6)
    tiles = np.rint(table / size[:, None] * 127).astype(np.int8)
    body = head + b"\0\0" + size.astype("<f4").tobytes() + net + tiles.tobytes()
    return body + b"\0" * (-len(body) % 4)


def train(name, frames, out, steps, seed=0, scale=0.7, pack=4):
    import torch
    from dynamics import network
    from particlegan import get_recipe, init, serial_autograd
    from response import game
    from train import BATCH, release_for

    torch.set_num_threads(1)
    release = release_for("unified_v21")
    groups = {split: library(name, split, frames) for split in ("train", "valid", "holdout")}
    patterns = Patterns(groups["train"])
    source, check, final = (Strands(groups[k], patterns) for k in ("train", "valid", "holdout"))
    valid = Probe(check, 691, scale)
    torch.manual_seed(seed)
    rng = torch.Generator().manual_seed(601)
    recipe = get_recipe(
        "unified_v21", z_dim=LATENT, num_particles=PARTICLES, total_steps=steps, batch_size=BATCH
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed)
    z0 = prior.z.detach().clone()
    net = network(LATENT + CUES, PATTERNS, seed, WIDTH)
    start = copy.deepcopy(net)
    update = game(recipe, net, prior, pack, False, channels=PATTERNS, condition_scale=scale, features=CUES)
    best, weights, selected, history = math.inf, None, 0, []
    for step in range(1, steps + 1):
        x, y = source.batch(rng, BATCH, pack)
        with serial_autograd():
            update(step - 1, x * scale, y)
        if step % 100 and step != steps:
            continue
        m = valid.check(net, prior.z)
        score = rank(m)
        if not math.isfinite(score):
            raise ValueError("Non-finite validation score")
        history.append([step, score])
        if score < best:
            best, selected = score, step
            weights = [p.detach().clone() for p in (prior.z, *net.parameters())]
    test = Probe(final, 1391, scale)
    initial = test.check(start, z0)
    with torch.no_grad():
        for p, q in zip(net.parameters(), weights[1:], strict=True):
            p.copy_(q)
        fitted = test.check(net, weights[0])
        row = test.x[70]
        points = net(torch.cat((weights[0], row.expand(PARTICLES, -1)), 1))
    data = packed(weights, patterns)
    meta = {
        "name": name,
        "recipe": "unified_v21",
        "particlegan": release,
        "sampling": "scene-strands",
        "count": PARTICLES,
        "seed": seed,
        "z_dim": LATENT,
        "hidden": WIDTH,
        "condition_dim": CUES,
        "condition_scale": scale,
        "out_dim": PATTERNS,
        "strand": [ALONG, ACROSS],
        "patterns_kept": round(patterns.kept, 5),
        "pack": pack,
        "steps": steps,
        "batch": BATCH,
        "selected": selected,
        "torch": torch.__version__,
        "numpy": np.__version__,
        "gan_prior_shift": (weights[0] - z0).abs().mean().item(),
        "holdout_w1": [initial["w1"], fitted["w1"]],
        "holdout": fitted,
        "validation": history,
        "condition": row.tolist(),
        "reference": {i: points[i].tolist() for i in (0, 17, 184, PARTICLES - 1)},
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / (name + ".pgn")).write_bytes(data)
    (out / (name + ".json")).write_text(json.dumps(meta, indent=2) + "\n")
    print(name, "step", selected, "score", best, "kept", meta["patterns_kept"], fitted, len(data), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--names", nargs="+")
    parser.add_argument("--frames", type=Path, default=ROOT / "build/graft/frames")
    parser.add_argument("--out", type=Path, default=ROOT / "models/grafts")
    parser.add_argument("--steps", type=int, default=6000)
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--scale", type=float, default=0.7)
    parser.add_argument("--jobs", type=int, default=1)
    args = parser.parse_args()
    names = args.names or sorted({p.stem.rsplit("-", 2)[0] for p in args.frames.glob("*.jpg")})
    if args.jobs == 1:
        for name in names:
            train(name, args.frames, args.out, args.steps, args.seed, args.scale)
        sys.exit()
    # One process and one thread per scene.
    env = {**os.environ, "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1"}
    queue, running, failed = list(names), {}, []
    while queue or running:
        while queue and len(running) < args.jobs:
            name = queue.pop(0)
            running[name] = subprocess.Popen(
                [sys.executable, "-B", __file__, "--names", name, "--frames", str(args.frames), "--out",
                 str(args.out), "--steps", str(args.steps), "--seed", str(args.seed), "--scale", str(args.scale)],
                env=env,
            )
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
