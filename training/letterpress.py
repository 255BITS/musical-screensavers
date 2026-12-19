"""One ParticleGAN per printable mark. The viewer carries weights, not font bitmaps.

Run --prepare with Pillow and Noto installed. Only the training side reads
the raster. Train the same two-dimensional GAN as the Christmas drawings,
with stratified samples from the interior of each mark. The coverage report
measures a frozen snapshot. It cannot move or reject individual particles.
"""

import argparse
import base64
import hashlib
import json
import math
import re
import struct
from pathlib import Path

import numpy as np
from inkcheck import prefixes
from pins import RECIPES, RELEASES

FONTS = {
    "roman": (
        "NotoSerifDisplay-SemiBold.ttf",
        "74c84080364d7a2a313abb524b8601ba14fe719d6c5cb400599861c38578fa40",
    ),
    "grotesk": (
        "NotoSansDisplay-SemiBold.ttf",
        "9fa1f6b9fc7d95e0aa49ec75a90ce858e0a4c55b839811eb64abb7798afc94fd",
    ),
}
# The original 188 records keep their old keys and order. A second
# namespace avoids aliasing an accented Roman letter with a sans mark.
EXTENDED = [
    *[i for i in range(161, 256) if i != 173],
    *map(ord, "‘’“”–—…‚„‹›•™№ŒœŠšŽžŸŁłČčĞğİıŞşŘřẞ"),
]
EXTENSION = ["roman" + str(i) for i in EXTENDED]
TAG = 0x10000
GLYPHS = [family + str(i) for family in FONTS for i in range(33, 127)] + EXTENSION
SYMBOLS = ("play", "pause", "affection", "saved", "bin", "brush")
SIZE = 192
QUADRATIC = ("relief", "plain-relief", "blank-relief", "balance", "local-balance")
CUBIC = ("cubic", "plain-cubic")
MOMENTS = QUADRATIC + CUBIC
RANKS = ("crosswise", "lengthwise", "global-ranks")
CRITICS = (
    *MOMENTS,
    *RANKS,
    "point",
    "polar",
    "radial",
    "matched",
    "belt",
    "ripple",
    "blank",
    "flat",
    "xy",
    "null4",
    "hatch",
    "screen",
    "transverse",
    "null8",
    "section",
    "blank-section",
)


def controls():
    from PIL import Image, ImageDraw

    symbols = {}
    for name in SYMBOLS:
        bitmap = Image.new("L", (240, 240))
        d = ImageDraw.Draw(bitmap)
        if name == "play":
            vertices = [(44, 28), (218, 120), (44, 212)]
            d.polygon(vertices, fill=255)
            d.line(vertices + [vertices[0]], fill=255, width=31, joint="curve")
            for x, y in vertices:
                d.ellipse((x - 15, y - 15, x + 15, y + 15), fill=255)
        elif name == "pause":
            for x in (31, 144):
                d.rounded_rectangle((x, 17, x + 65, 223), radius=15, fill=255)
        elif name in ("affection", "saved"):
            pts = []
            for i in range(513):
                a = i * math.tau / 512
                h = (
                    13 * math.cos(a)
                    - 5 * math.cos(2 * a)
                    - 2 * math.cos(3 * a)
                    - math.cos(4 * a)
                )
                pts.append(
                    (round(120 + 6.55 * 16 * math.sin(a) ** 3), round(105 - 6.42 * h))
                )
            if name == "saved":
                d.polygon(pts, fill=255)
            d.line(pts, fill=255, width=24, joint="curve")
        elif name == "bin":
            d.rounded_rectangle((79, 6, 161, 35), radius=13, fill=255)
            d.rounded_rectangle((19, 33, 221, 57), radius=9, fill=255)
            d.polygon(
                [(40, 71), (200, 71), (188, 217), (179, 229), (61, 229), (52, 217)],
                fill=255,
            )
            for x in (83, 135):
                d.rounded_rectangle((x, 92, x + 22, 203), radius=10, fill=0)
        else:
            d.rectangle((0, 0, 239, 239), fill=255)
        symbols[name] = np.asarray(bitmap)
    return symbols


def prepare(path, fonts):
    from PIL import ImageFont

    targets, metrics = {}, {}
    for family, (filename, fingerprint) in FONTS.items():
        file = fonts / filename
        if hashlib.sha256(file.read_bytes()).hexdigest() != fingerprint:
            raise ValueError(f"Unexpected font build {file}")
        font = ImageFont.truetype(str(file), SIZE, layout_engine=ImageFont.Layout.BASIC)
        for i in [*range(33, 127), *(EXTENDED if family == "roman" else ())]:
            c = chr(i)
            mask, (left, top) = font.getmask2(c, mode="L", anchor="ls")
            image = np.asarray(mask, dtype=np.uint8).reshape(mask.size[::-1])
            y, x = np.nonzero(image)
            name = family + str(i)
            targets[name] = image[y.min() : y.max() + 1, x.min() : x.max() + 1].copy()
            h, w = targets[name].shape
            metrics[name] = [
                round(float(n) / SIZE, 7)
                for n in (font.getlength(c), left + x.min(), top + y.min(), w, h)
            ]
    for name, bitmap in controls().items():
        y, x = np.nonzero(bitmap)
        targets[name] = bitmap[y.min() : y.max() + 1, x.min() : x.max() + 1]
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, **targets, metrics=json.dumps(metrics, sort_keys=True))
    print(len(targets), "training masks", path)


def screen_angles(ink):
    """Four lines of a halftone screen tuned to the training ink.

    Keep only the wave vector at a peak of each frequency band, never
    the coefficient. A translation shifts phase and leaves this plan
    unchanged. The critic must still learn *where* each stroke belongs.
    """
    if ink.ndim != 2 or not ink.any():
        raise ValueError("Expected nonempty training ink")
    # A dash can be just four pixels tall. Split pixels into identical
    # subpixels for the analysis only, keeping the sampled area intact.
    for axis, width in enumerate(ink.shape):
        if width < 12:
            ink = ink.repeat(math.ceil(12 / width), axis=axis)
    strength = np.abs(np.fft.rfft2(ink)) / np.sum(ink, dtype=np.float64)
    waves = []
    for low, high in ((1, 2), (3, 6), (7, 13), (14, 32)):
        # Resolve spectral ties deterministically even across FFT libraries.
        _, x, y = max(
            (round(float(strength[y, x]), 10), x, y)
            for x in range(6)
            for y in range(-5 if x else 1, 6)
            if low <= x * x + y * y <= high
        )
        waves.append((x, y))
    return np.array(waves, dtype=np.float32) * (2 * math.pi / 1.7)


def moment_terms(x, y, cubic):
    terms = [x, y, x * x, math.sqrt(2) * x * y, y * y]
    if cubic:
        # The factors count equal entries of the symmetric tensor.
        # With them, exchanging or rotating axes preserves total power.
        terms.extend([x**3, math.sqrt(3) * x * x * y, math.sqrt(3) * x * y * y, y**3])
    return terms


def relief(ink, *, uniform=False, cubic=False):
    """Give a narrow direction as much voice as a long one in D.

    A slash is thin across a linear direction. Both strokes of an X
    are close to a single *quadratic* constraint. The three levels of
    a division sign need a third power. Condition the extra channels
    with the opacity-weighted ink moments. A symmetric
    inverse square root keeps the result independent of eigenvector signs
    and of the choice of basis for repeated eigenvalues.
    """
    if ink.ndim != 2 or not ink.any():
        raise ValueError("Need nonempty ink for the moment view")
    iy, ix = np.nonzero(ink)
    opacity = ink[iy, ix].astype(np.float64)
    opacity /= opacity.sum()
    x = (ix + 0.5) * (1.7 / ink.shape[1]) - 0.85
    y = (iy + 0.5) * (1.7 / ink.shape[0]) - 0.85
    terms = moment_terms(x, y, cubic)
    features = np.stack(terms, axis=1)
    center = opacity @ features
    residual = features - center
    scatter = residual.T @ (residual * opacity[:, None])
    power, axes = np.linalg.eigh(scatter)
    # Cap the gain of an almost flat coordinate. For the isotropic
    # control, match the total expected squared output on the ink.
    power = power.clip(min=0)
    gain = 0.16 / np.sqrt(power + 0.03**2)
    if uniform:
        common = (
            math.sqrt((gain**2 @ power) / power.sum()) if power.any() else 0.16 / 0.03
        )
        matrix = np.eye(len(terms)) * common
    else:
        matrix = (axes * gain) @ axes.T
    return center.astype(np.float32), matrix.astype(np.float32)


def stroke_axes(ink):
    """Normal and tangent of an ink cloud, in units of its own width.

    Include the within-pixel variance of the sampler so even a single
    row of pixels has a finite width. An eigenvector and its negative
    are the same line. Choose the sign of the largest component.
    """
    if ink.ndim != 2 or not ink.any():
        raise ValueError("Expected nonempty training ink")
    y, x = np.nonzero(ink)
    mass = ink[y, x].astype(np.float64)
    mass /= mass.sum()
    pitch = 1.7 / np.array(ink.shape[::-1], dtype=np.float64)
    xy = np.stack([x, y], axis=1) * pitch
    xy -= mass @ xy
    cov = xy.T @ (xy * mass[:, None]) + np.diag(pitch**2 / 12)
    var, axes = np.linalg.eigh(cov)
    signs = np.sign(axes[np.abs(axes).argmax(axis=0), np.arange(2)])
    return (axes * (signs / np.sqrt(var))).astype(np.float32)


def stroke_ranks(points, axes, *, local=True):
    """Measure rank and crowding across a narrow slice of a stroke.

    Compare each particle only to the other particles in its own
    minibatch. A symmetric kernel chooses neighbours along the stroke.
    Across it, soft comparisons reveal how much ink lies on either side
    of a particle and how often it ties with its neighbours.
    """
    import torch

    count = len(points)
    size = min(count, 64)
    if size < 2 or count % size:
        raise ValueError("Expected groups of 64 grains")
    view = (points @ axes).reshape(-1, size, 2)
    across, along = (view[:, :, None] - view[:, None]).unbind(-1)
    # Two window lengths crossed with two tolerances for a tie.
    radii = points.new_tensor([0.14, 0.14, 0.56, 0.56])
    widths = points.new_tensor([0.20, 0.72, 0.20, 0.72])
    weight = (
        torch.exp(-0.5 * (along[..., None] / radii).square())
        if local
        else points.new_ones((*along.shape, 4))
    )
    other = 1 - torch.eye(size, device=points.device, dtype=points.dtype)
    weight = weight * other[..., None]
    # A neutral pseudo-observation keeps isolated dots finite.
    weight = weight / (1 + weight.sum(-2, keepdim=True))
    sign = torch.tanh(across[..., None] / widths)
    rank = (weight * sign).sum(-2)
    ties = (weight * (1 - sign.square())).sum(-2)
    return torch.cat((0.34 * rank, 0.48 * ties), -1).reshape(count, 8)


def section(points):
    """Can the discriminator see a stroke turn into a filament?

    At each grain inspect the other 63 grains of the same minibatch.
    Four scales give a count and a transverse width. This runs in D
    on both populations, with no access to the bitmap or the other
    batch. Probes for distinct games must not become neighbours.
    """
    import torch

    count = len(points)
    width = min(64, count)
    if not width or count % width:
        raise ValueError("Expected independent groups of 64 grains")
    cloud = points.reshape(-1, width, 2)
    u, v = (cloud[:, :, None] - cloud[:, None]).unbind(-1)
    xx, xy, yy = u.square(), u * v, v.square()
    radii = points.new_tensor([0.048, 0.096, 0.192, 0.384])
    scale = radii.square()
    kernel = torch.exp(-0.5 * (xx + yy).unsqueeze(-1) / scale)
    other = 1 - torch.eye(width, device=points.device, dtype=points.dtype)
    kernel = kernel * other.unsqueeze(-1)
    count_at = kernel.sum(-2)
    # In units of the aperture, the scatter has a zero eigenvalue
    # along a line. det / trace is a smooth lower estimate of the
    # smaller eigenvalue. Bound both features for a sparse dot.
    moment = kernel / ((0.25 + count_at).unsqueeze(-2) * scale)
    a, b, c = ((moment * m.unsqueeze(-1)).sum(-2) for m in (xx, xy, yy))
    thickness = (a * c - b.square()) / (0.04 + a + c)
    density = 0.12 * count_at.log1p()
    return torch.cat((density, 0.38 * thickness), -1).reshape(count, 8)


class Mark:
    def __init__(self, bitmap, layout, stroke_bias=0.0, rim=0.0, critic="point"):
        import torch

        self.bitmap = bitmap
        self.layout = layout
        if critic not in CRITICS:
            raise ValueError(f"Unknown mark critic {critic}")
        self.critic = critic
        self.stroke_bias = stroke_bias
        self.rim = rim
        self.digest = hashlib.sha256(
            bitmap.tobytes() + str(bitmap.shape).encode()
        ).hexdigest()
        self.plan = (3600, 0, 64)
        y, x = np.nonzero(bitmap)

        # Morton order makes each stratum a small connected patch of ink,
        # even for a dotted i, the two bars of Pause or a closed counter.
        def interleave(value):
            return sum(((value >> i) & 1) << (2 * i) for i in range(10))

        order = np.argsort(interleave(x) + 2 * interleave(y))
        weight = bitmap[y, x]
        if stroke_bias:
            # Hairlines occupy very little area in the serif face. Give the
            # discriminator more real examples there without changing the
            # outline, synthesizing points or touching an exported prior.
            ink = torch.tensor(bitmap, dtype=torch.float32)[None, None] / 255
            mass = torch.nn.functional.avg_pool2d(ink, 21, stride=1, padding=10)[
                0, 0
            ].numpy()
            weight = weight * np.maximum(0.10, mass[y, x]) ** (-stroke_bias)
        if rim:
            # Mix real samples along edges with the interior. This also
            # includes the inside of holes, such as the center of an O.
            ink = torch.tensor(bitmap, dtype=torch.float32)[None, None]
            padded = torch.nn.functional.pad(ink, (1, 1, 1, 1))
            core = -torch.nn.functional.max_pool2d(-padded, 3, stride=1)
            border = (ink - core)[0, 0].numpy()[y, x]
            weight = (1 - rim) * weight / weight.sum() + rim * border / border.sum()
        cdf = weight[order].cumsum(dtype=np.float64)
        self.limits = torch.tensor(cdf / cdf[-1], dtype=torch.float32)
        self.pixels = torch.tensor(np.stack([x, y], 1)[order], dtype=torch.float32)
        self.scale = torch.tensor([1.7 / bitmap.shape[1], 1.7 / bitmap.shape[0]])

    def observation(self):
        """Apply the same spatial channels on both sides of ParticleGAN.

        This also exposes them to the recipe's input-space statistics.
        The first two coordinates stay untouched. No parameters or
        label-dependent features are added to the generator.
        """
        import torch
        from torch import nn

        mode = self.critic
        bitmap = self.bitmap

        class View(nn.Module):
            def __init__(self):
                super().__init__()
                if mode in MOMENTS:
                    center, matrix = relief(
                        bitmap,
                        uniform=mode in ("plain-relief", "plain-cubic"),
                        cubic=mode in CUBIC,
                    )
                    self.register_buffer("center", torch.from_numpy(center))
                    self.register_buffer("matrix", torch.from_numpy(matrix))
                if mode in ("screen", "transverse"):
                    waves = torch.from_numpy(screen_angles(bitmap))
                    if mode == "transverse":
                        # Same bandwidths and slopes, quarter-turn control.
                        waves = torch.stack((-waves[:, 1], waves[:, 0]), dim=1)
                    self.register_buffer("waves", waves.t().contiguous())
                    self.register_buffer("gain", 1.20 / waves.norm(dim=1))

            def forward(self, points):
                r2 = points.square().sum(dim=1, keepdim=True)
                if mode == "belt":
                    extra = 1.75 * (r2 - 0.5)
                elif mode == "ripple":
                    extra = 0.24 * torch.cat([(7 * r2).cos(), (7 * r2).sin()], 1)
                elif mode == "xy":
                    w = 8.25 * points
                    extra = 0.24 * torch.cat([w.sin(), w.cos()], 1)
                elif mode == "hatch":
                    # Two scales. The broad horizontal and vertical views
                    # separate disconnected strokes. Shorter diagonal waves
                    # distinguish the sides of an oblique hairline. The same
                    # map runs on both classes, with no access to the mask.
                    x, y = points.unbind(1)
                    wide = 5.5 * points
                    fine = 9.5 * torch.stack((x + y, x - y), 1)
                    extra = torch.cat(
                        (
                            0.22 * wide.sin(),
                            0.22 * wide.cos(),
                            0.10 * fine.sin(),
                            0.10 * fine.cos(),
                        ),
                        1,
                    )
                elif mode in ("screen", "transverse"):
                    # A narrow stroke can have a strong high harmonic.
                    # Normalise its slope so it cannot drown out broad ink.
                    phase = points @ self.waves
                    extra = torch.cat(
                        (phase.sin() * self.gain, phase.cos() * self.gain), dim=1
                    )
                elif mode in MOMENTS:
                    x, y = points.unbind(1)
                    terms = moment_terms(x, y, mode in CUBIC)
                    extra = (torch.stack(terms, 1) - self.center) @ self.matrix
                    if mode == "blank-relief":
                        extra = torch.zeros_like(extra)
                    if mode in ("balance", "local-balance"):
                        # The square of y cannot tell the two bars of '='
                        # apart. Let D hear which side of the centre this
                        # *batch* occupies. Both populations vote on their
                        # own, with no desired answer fed to either one.
                        # Local control uses just that particle's vote.
                        vote = (1.8 * (points - self.center[:2])).tanh()
                        if mode == "balance":
                            vote = vote.mean(0, keepdim=True)
                        extra = torch.cat((extra[:, :2] + 0.48 * vote, extra[:, 2:]), 1)
                elif mode == "null8":
                    extra = points.new_zeros((len(points), 8))
                elif mode == "null4":
                    extra = points.new_zeros((len(points), 4))
                elif mode == "flat":
                    extra = torch.zeros_like(points)
                else:
                    extra = torch.zeros_like(r2)
                return torch.cat((points, extra), 1)

        return View()

    def make_critic(self, network):
        """Give D a direct view of the thickness of round punctuation.

        Apply the same spatial features to both classes. The critic does
        not know whether a mark is a disk, a loop or several components.
        No distances to a target or generated/real pairs enter the game.
        """
        import torch
        from torch import nn

        mode = self.critic
        if mode in MOMENTS:
            return network(1, 1, inputs=11 if mode in CUBIC else 7)
        if mode in ("section", "blank-section", *RANKS):
            bitmap = self.bitmap

            class Strip(nn.Module):
                def __init__(self):
                    super().__init__()
                    if mode in RANKS:
                        axes = torch.from_numpy(stroke_axes(bitmap))
                        if mode == "lengthwise":
                            axes = axes.flip(1)
                        self.register_buffer("axes", axes)

                def forward(self, points):
                    if mode in RANKS:
                        extra = stroke_ranks(
                            points, self.axes, local=mode != "global-ranks"
                        )
                    elif mode == "section":
                        extra = section(points)
                    else:
                        extra = points.new_zeros((len(points), 8))
                    return torch.cat((points, extra), 1)

            return nn.Sequential(Strip(), network(1, 1, inputs=10))
        if mode in ("hatch", "null8", "screen", "transverse"):
            return network(1, 1, inputs=10)
        if mode in ("xy", "null4"):
            return network(1, 1, inputs=6)
        if mode in ("belt", "blank", "ripple", "flat"):
            return network(1, 1, inputs=4 if mode in ("ripple", "flat") else 3)

        class Polar(nn.Module):
            def forward(self, points):
                x, y = points.unbind(1)
                radius = x.square() + y.square()
                more = torch.stack(
                    (
                        radius - 0.5,
                        (radius - 0.625).abs(),
                        x.square() - y.square(),
                        2 * x * y,
                    ),
                    1,
                )
                if mode == "radial":
                    # Two frequencies separate the inner and outer ink of
                    # a small ring even when its angular coverage is good.
                    phases = torch.stack((5 * radius, 11 * radius), 1)
                    more = 0.46 * torch.cat((phases.cos(), phases.sin()), 1)
                if mode == "matched":
                    more = torch.zeros_like(more)
                return torch.cat((points, more), 1)

        return nn.Sequential(Polar(), network(1, 1, inputs=6))

    @property
    def observe(self):
        return self.critic in (
            *MOMENTS,
            "belt",
            "blank",
            "ripple",
            "flat",
            "xy",
            "null4",
            "hatch",
            "screen",
            "transverse",
            "null8",
        )

    def sampler(self, name, stratified=False):
        import torch

        def sample(n, generator):
            p = torch.rand(n, generator=generator)
            if stratified:
                p = (p + torch.randperm(n, generator=generator)) / n
            xy = self.pixels[torch.searchsorted(self.limits, p)]
            return (xy + torch.rand((n, 2), generator=generator)) * self.scale - 0.85

        return sample

    def report(self, points):
        return dict(
            layout=self.layout,
            stroke_bias=self.stroke_bias,
            rim=self.rim,
            **({"critic": self.critic} if self.critic != "point" else {}),
            target_sha256=self.digest,
            **footprint(self.bitmap, points.detach().numpy()),
        )


def stroke_grid(bitmap):
    """Occupied cells of the 48 by 48 reporting grid."""
    # Do not threshold a downsampled letter at half opacity. Serif hairlines
    # can occupy a small fraction of a bin even when they are fully opaque.
    # 4x supersampling includes narrow glyphs that are smaller than the grid.
    samples = np.arange(192) + 0.5
    y, x = [(samples * n / 192).astype(np.int32) for n in bitmap.shape]
    shape = bitmap[y[:, None], x].reshape(48, 4, 48, 4).mean((1, 3))
    return shape >= 12


def footprint(bitmap, points):
    stroke = np.zeros((80, 80), dtype=bool)
    stroke[16:64, 16:64] = stroke_grid(bitmap)
    hits = np.zeros_like(stroke)
    x, y = (np.floor(points * 48 / 1.7 + 40).astype(int).clip(0, 79)).T
    hits[y, x] = True

    def within_one(grid):
        return np.lib.stride_tricks.sliding_window_view(np.pad(grid, 1), (3, 3)).any(
            axis=(2, 3)
        )

    return {
        "coverage": round(float(within_one(hits)[stroke].mean()), 6),
        "precision": round(float(within_one(stroke)[y, x].mean()), 6),
        "distinct": len(np.unique(points, axis=0)),
    }


def printed(name, bitmap, points):
    """Compare the 1.8 print exposure with the original ink at 1x.

    Retain the 55px reference print for comparison across versions. We
    also test the 32px and 48px music title budgets in inkcheck.py.
    Use the same pixel grid for
    both images. Neither one is ever fed to the optimizer or the viewer.
    """
    if name in SYMBOLS:
        width, height = {
            "play": (37, 43),
            "pause": (36, 40),
            "bin": (34, 39),
            "brush": (40, 40),
        }.get(name, (41, 36))
        ink = 0.79
    else:
        roman = name.startswith("roman")
        height, width = np.asarray(bitmap.shape) * 55 / SIZE
        ink = 55 * (0.0153 if roman else 0.0126)
        budget = math.ceil(
            315 + 55 * math.sqrt(width * height) * (1.35 if roman else 1.02)
        )
        points = points[(np.arange(min(budget, len(points))) * 1301) % len(points)]
    w, h = math.ceil(width), math.ceil(height)

    def samples(n, extent, source):
        return (
            np.floor((np.arange(4 * n) + 0.5) * source / (4 * extent))
            .astype(int)
            .clip(0, source)
        )

    y, x = samples(h, height, len(bitmap)), samples(w, width, bitmap.shape[1])
    target = (
        np.pad(bitmap, ((0, 1), (0, 1)))[y[:, None], x].reshape(h, 4, w, 4).mean((1, 3))
    )
    # Four subpixels in each display pixel. Coalesce repeated deposits.
    density = np.zeros((2 * h, 2 * w))
    x, y = ((points / 1.7 + 0.5) * [2 * width, 2 * height] - 0.5).T
    radius = 2 * ink * 2.45
    offsets = np.arange(-math.ceil(radius), math.ceil(radius) + 1)
    ix = x.round().astype(int)[:, None] + offsets
    iy = y.round().astype(int)[:, None] + offsets
    weight = np.maximum(
        0,
        1
        - (((ix - x[:, None]) ** 2)[:, None, :] + ((iy - y[:, None]) ** 2)[:, :, None])
        / radius**2,
    )
    rows, cols = np.broadcast_arrays(iy[:, :, None], ix[:, None, :])
    valid = (rows >= 0) & (rows < 2 * h) & (cols >= 0) & (cols < 2 * w) & (weight > 0)
    np.add.at(density, (rows[valid], cols[valid]), 214 * weight[valid] ** 3)
    opacity = np.minimum(255, density).reshape(h, 2, w, 2).mean((1, 3))
    return round(float((opacity[target >= 25.5] >= 25.5).mean()), 6)


def replay(raw):
    # Read the exact PGN1 payload. The packer can audit every frozen
    # candidate using NumPy without the optimizer or a ParticleGAN install.
    numbers = np.frombuffer(raw, offset=8, dtype="<f4").astype(np.float64)
    values = numbers[:4096].reshape(2048, 2)
    offset = 4096
    for size in (32, 32, 2):
        end = offset + values.shape[1] * size
        kernel = numbers[offset:end].reshape(size, -1)
        offset = end + size
        values = values @ kernel.T + numbers[end:offset]
        if size == 32:
            values = np.maximum(values, values * 0.2)
    assert offset == len(numbers)
    return values


def validate(manifest, bitmap):
    meta = json.loads(manifest.read_text())
    raw = manifest.with_suffix(".pgn").read_bytes()
    return measure(meta, raw, bitmap)


def measure(meta, raw, bitmap):
    name = meta["name"]
    if len(raw) != 21264 or raw[:8] != struct.pack("<4sHH", b"PGN1", 32, 2048):
        raise ValueError(f"Invalid PGN1 header for {name}")
    digest = hashlib.sha256(bitmap.tobytes() + str(bitmap.shape).encode()).hexdigest()
    if (
        meta["target_sha256"] != digest
        or meta["sha256"] != hashlib.sha256(raw).hexdigest()
    ):
        raise ValueError(f"Generator digest or mask mismatch for {name}")
    points = replay(raw)
    for key, ref in meta["reference"].items():
        if not np.allclose(points[int(key)], ref, atol=2e-5):
            raise ValueError(f"Reference mismatch for {name}")
    meta.setdefault("stroke_bias", 0)
    meta.setdefault("rim", 0)
    meta.update(footprint(bitmap, points))
    meta["print_coverage"] = printed(meta["name"], bitmap, points)
    if name.startswith("roman"):
        count, detail = prefixes(bitmap, points, meta["layout"], SIZE)
        meta["ink"] = {
            "components": count,
            **{
                str(em): {"min_grains": n, "weakest": weakest, "total": total}
                for em, (n, weakest, total) in detail.items()
            },
        }
    return meta


def quality(meta):
    # Rank whole validated generators. Prefer filled strokes and clean
    # counters. Independent holdout W1 is an export gate, never a tiebreak.
    val = dict(meta["validation"])[meta["selected"]]
    stroke = meta.get("ink", {}).get("32", {}).get("weakest", 1.0)
    return (
        1
        - meta["precision"]
        + 0.7 * (1 - meta["coverage"])
        + 1
        - meta["print_coverage"]
        + 0.5 * val
        + max(0, 0.94 - stroke),
        meta["steps"],
    )


def check_export(name, meta, layout):
    # The projected score alone misses rings that have lost their width.
    # Reject whole exports before replacing the player's book. Do not
    # consult the holdout when comparing two candidate checkpoints.
    initial, test = meta["holdout_w1"]
    if name.startswith("roman"):
        for em in ("32", "48"):
            report = meta["ink"][em]
            if report["min_grains"] < 5 or report["weakest"] < 0.88:
                raise ValueError(f"Check the smallest stroke in {name} at {em}px")
    if not (
        meta["name"] == name
        and meta["recipe"] in RELEASES
        and meta["particlegan"] == RELEASES[meta["recipe"]]
        and meta["layout"] == layout
        and meta["selected"] in dict(meta["validation"])
        and meta["steps"] == meta["validation"][-1][0]
        and meta["distinct"] == 2048
        and meta["precision"] > 0.97
        and meta["coverage"] > 0.94
        and meta["print_coverage"] > 0.96
        and math.isfinite(initial)
        and 0 <= test <= 0.022
        and test < 0.14 * initial
    ):
        raise ValueError(f"Check the validated export for {name}")


def assemble(folders, masks):
    # Store each intact PGN1 next to its advance and bounding box. Controls
    # must work offline even in a bare Steam build with no player attached.
    dest = Path("models/letterpress")
    dest.mkdir(parents=True, exist_ok=True)
    records, indices, controls, reports = [], set(), [], {}
    metrics = json.loads(str(masks["metrics"]))
    for name in [*SYMBOLS, *GLYPHS]:
        bitmap = masks[name]
        options = [
            (file, validate(file, bitmap))
            for folder in folders
            if (file := folder / (name + ".json")).is_file()
        ]
        if not options:
            raise ValueError(f"No validated generator for {name}")
        manifest, meta = min(options, key=lambda pair: quality(pair[1]))
        raw = manifest.with_suffix(".pgn").read_bytes()
        check_export(name, meta, metrics.get(name))
        if meta["sha256"] != hashlib.sha256(raw).hexdigest():
            raise ValueError(f"Checkpoint changed while packing {name}")
        reports[name] = meta
        if name in SYMBOLS:
            controls.append(f"  {name}: '{base64.b64encode(raw).decode()}',")
            continue
        family = next(key for key in FONTS if name.startswith(key))
        code = int(name[len(family) :]) + (128 if family == "grotesk" else 0)
        if name in EXTENSION:
            code += TAG
        assert code not in indices
        indices.add(code)
        records.append(struct.pack("<I5f", code, *meta["layout"]) + raw)
    source = [
        "// Generated with training/letterpress.py --pack. Direct PGN1 weights.",
        "export const stamps = {",
        *controls,
        "};",
        "",
    ]
    Path("src/transport/stamps.js").write_text("\n".join(source))
    binary = struct.pack("<4sI", b"PGF2", len(records)) + b"".join(records)
    (dest / "alphabets.bin").write_bytes(binary)
    rows = [
        f'  "{name}": ' + json.dumps(data, sort_keys=True, separators=(",", ":"))
        for name, data in reports.items()
    ]
    (dest / "marks.json").write_text("{\n" + ",\n".join(rows) + "\n}\n")
    print(
        len(controls),
        "symbols and",
        len(records),
        "glyphs",
        hashlib.sha256(binary).hexdigest(),
    )


def open_book(masks, checkout=Path(".")):
    """Read exact PGN1 exports, also from a previous release for comparison."""
    root = checkout / "models/letterpress"
    book = (root / "alphabets.bin").read_bytes()
    reports = json.loads((root / "marks.json").read_text())
    if set(reports) != {*SYMBOLS, *GLYPHS}:
        raise ValueError("Missing or unexpected reports")
    if len(book) != 8 + 21288 * len(GLYPHS) or struct.unpack_from("<4sI", book) != (
        b"PGF2",
        len(GLYPHS),
    ):
        raise ValueError("Invalid alphabet header")
    module = (checkout / "src/transport/stamps.js").read_text()
    entries = {
        k: base64.b64decode(v, validate=True)
        for k, v in re.findall(r"^  (\w+): '([^']+)',", module, re.MULTILINE)
    }
    if set(entries) != set(SYMBOLS):
        raise ValueError("Missing or unexpected symbols")
    metrics = json.loads(str(masks["metrics"]))
    for n in range(len(GLYPHS)):
        pos = 8 + 21288 * n
        code, *layout = struct.unpack_from("<I5f", book, pos)
        if code >= TAG:
            name = "roman" + str(code - TAG)
        else:
            name = ("grotesk" if code >= 128 else "roman") + str(code % 128)
        if (
            name != GLYPHS[n]
            or (code > 254 and code < TAG)
            or name in entries
            or name not in metrics
            or not np.array_equal(layout, np.float32(metrics[name]))
        ):
            raise ValueError(f"Invalid character record {code}")
        entries[name] = book[pos + 24 : pos + 21288]
    return entries, reports


def audit(masks):
    """Recompute the reports from the exact bytes in the browser packages."""
    entries, reports = open_book(masks)
    metrics = json.loads(str(masks["metrics"]))
    for name, raw in entries.items():
        expected = reports[name]
        actual = measure(dict(expected), raw, masks[name])
        check_export(name, actual, metrics.get(name))
        if actual.get("ink") != expected.get("ink"):
            raise ValueError(f"Stroke coverage mismatch for {name}")
        for key in ["precision", "coverage", "print_coverage", "distinct"]:
            if actual[key] != expected[key]:
                raise ValueError(f"{key} mismatch for {name}")
    roman = [v["ink"] for v in reports.values() if "ink" in v]
    print(
        len(roman),
        "music title generators,",
        sum(r["components"] for r in roman),
        "components",
    )
    for em in ("32", "48"):
        print(
            em,
            "px",
            "fewest grains",
            min(r[em]["min_grains"] for r in roman),
            "weakest component",
            min(r[em]["weakest"] for r in roman),
            "mean coverage",
            round(float(np.mean([r[em]["total"] for r in roman])), 6),
        )
    for style in [*FONTS, "symbols"]:
        marks = [
            r
            for name, r in reports.items()
            if name.startswith(style) or (style == "symbols" and name in SYMBOLS)
        ]
        print(style, len(marks), "generators")
        for key in ("coverage", "precision", "print_coverage"):
            lowest = min(marks, key=lambda r: r[key])
            print(
                key,
                "mean",
                round(float(np.mean([r[key] for r in marks])), 6),
                "lowest",
                lowest[key],
                lowest["name"],
            )


def main():
    p = argparse.ArgumentParser()
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--prepare", action="store_true")
    mode.add_argument("--pack", action="store_true")
    mode.add_argument(
        "--audit",
        action="store_true",
        help="Check the shipped alphabets against the training masks",
    )
    p.add_argument(
        "--alternatives",
        nargs="+",
        type=Path,
        default=[],
        help="Folders of complete alternate GAN fits to compare while packing",
    )
    p.add_argument(
        "--font-dir", type=Path, default=Path("/usr/share/fonts/truetype/noto")
    )
    p.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    p.add_argument("--out", type=Path, default=Path("build/letterpress"))
    subset = p.add_mutually_exclusive_group()
    subset.add_argument("--names", nargs="+", choices=[*SYMBOLS, *GLYPHS])
    subset.add_argument(
        "--extended",
        action="store_true",
        help="Train the additional Roman characters only",
    )
    p.add_argument(
        "--recipe",
        choices=RECIPES,
        help="With --release, select only marks from this recipe",
    )
    p.add_argument("--steps", type=int)
    p.add_argument("--stream-seed", type=int, default=1729)
    p.add_argument("--tau", type=float, default=0.0105)
    p.add_argument("--strata", type=int, default=64)
    p.add_argument("--stroke-bias", type=float, default=0.0)
    p.add_argument("--rim", type=float, default=0.0)
    p.add_argument(
        "--critic",
        choices=CRITICS,
        default="point",
    )
    mode.add_argument(
        "--release",
        action="store_true",
        help="Retrain the exact recipe for each released mark",
    )
    p.add_argument("--shard", type=int, default=0)
    p.add_argument("--of", type=int, default=1)
    args = p.parse_args()
    if (
        not 0 <= args.shard < args.of
        or not 0 <= args.rim < 1
        or not 0 <= args.stroke_bias <= 2
    ):
        p.error("Check requested shard, edge mixture and stroke weights")
    if args.audit:
        with np.load(args.masks) as masks:
            return audit(masks)
    if args.pack:
        with np.load(args.masks) as masks:
            return assemble([args.out, *args.alternatives], masks)
    if args.prepare:
        return prepare(args.masks, args.font_dir)
    import torch
    from train import release_for, train

    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    names = EXTENSION if args.extended else args.names or [*SYMBOLS, *GLYPHS]
    published = (
        json.loads(Path("models/letterpress/marks.json").read_text())
        if args.release
        else {}
    )
    if args.release and args.recipe:
        names = [name for name in names if published[name]["recipe"] == args.recipe]
    if args.release and names:
        required = {published[name]["particlegan"] for name in names}
        if len(required) != 1:
            p.error(
                "Rebuild each release with --recipe and its pinned ParticleGAN version"
            )
        if release_for(published[names[0]]["recipe"]) not in required:
            p.error("Use the matching ParticleGAN revision for this --release run")
    with np.load(args.masks) as masks:
        metrics = json.loads(str(masks["metrics"]))
        failures = []
        for name in names[args.shard :: args.of]:
            row = published.get(name, {})
            prior = args.out / (name + ".json")
            if prior.exists():
                record = validate(prior, masks[name])
                if record["name"] != name or (
                    row and record["sha256"] != row["sha256"]
                ):
                    raise ValueError(
                        f"Stale generator for {name} in {args.out}. Use a fresh output directory."
                    )
                continue
            mark = Mark(
                masks[name],
                metrics.get(name),
                row.get("stroke_bias", args.stroke_bias),
                row.get("rim", args.rim),
                row.get("critic", args.critic),
            )
            try:
                train(
                    name,
                    args.out,
                    steps=row.get("steps", args.steps),
                    subject=mark,
                    formulation=row.get("recipe", args.recipe or "unified_v20"),
                    tau=row.get("recipe_options", {}).get("rhbi_thermal_tau", args.tau),
                    strata=row.get("strata", args.strata),
                    stream_seed=row.get("stream_seed", args.stream_seed),
                )
                if row:
                    actual = hashlib.sha256(
                        (args.out / (name + ".pgn")).read_bytes()
                    ).hexdigest()
                    if actual != row["sha256"]:
                        raise ValueError(f"Unexpected release digest for {name}")
            except ValueError as e:
                failures.append((name, str(e)))
                print("Failed", name, e, flush=True)
        if failures:
            raise RuntimeError(failures)


if __name__ == "__main__":
    main()
