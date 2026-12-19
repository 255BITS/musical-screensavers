"""Train the tiny ParticleGANs that choreograph Midwinter Express.

Run from the project root. No photos, game files, or user data are inputs.
Each stratified minibatch covers the entire wire or both streams of a plume.
Validation and test points remain independent draws. Only the upstream
GANTrainer updates G, D and the particle prior.
"""

import functools
import hashlib
import itertools
import json
import math
import os
import struct
from argparse import ArgumentParser
from pathlib import Path

import numpy as np
import particlegan
import torch
from particlegan import GANTrainer, get_recipe, init
from pins import PIN, RECIPES, RELEASE_019
from torch import nn


@functools.lru_cache
def release_for(formulation):
    """Identify the imported code even with multiple checkouts on PYTHONPATH."""
    root = Path(particlegan.__file__).parent
    digest = hashlib.sha256()
    for path in sorted(root.rglob("*.py")):
        digest.update(path.read_bytes().replace(b"\r\n", b"\n"))
    versions = {
        "7e22ba78c82fad79732f84f53cc83370184d8b9491f7a275f093b8c7a5e0bd97": PIN,
        "38d2e8023659e9bacab27b27c7821b2e8fa32ff14bd0f5238f2f878ebd09ecc1": RELEASE_019,
    }
    release = versions.get(digest.hexdigest())
    if not release:
        raise RuntimeError(f"Use a pinned ParticleGAN distribution (checked {root})")
    expected = os.environ.get("MIDWINTER_PARTICLEGAN")
    if expected and release != expected:
        raise RuntimeError(
            f"Expected ParticleGAN {expected}, found {release} at {root}. Check --v20-source and --v21-source."
        )
    if formulation not in RECIPES or (formulation == "unified_v21" and release == PIN):
        raise RuntimeError("Install ParticleGAN 0.19.0 for unified_v21")
    return release


COUNT, HIDDEN, BATCH = 2048, 32, 64
DECAY = {"lr_anneal_start": 0.32, "lr_floor": 0.055, "network_lr_floor": 0.055}
# Budget, number of initial independent batches, number of stratified
# draws per later batch. The remaining 64 - strata draws are independent.
PLANS = {
    "crystal": (3800, 0, 60),
    "fir": (3800, 0, 64),
    "star": (3200, 128, 64),
    "stag": (3800, 0, 64),
    "bauble": (3800, 128, 64),
    "plume": (3200, 0, 64),
    "ribbon": (3800, 0, 60),
    "sparks": (3800, 0, 60),
    "bell": (3800, 128, 64),
    "cane": (3800, 128, 64),
    "gift": (3800, 0, 60),
    "snowman": (3800, 128, 64),
    "gingerbread": (3800, 128, 64),
    "sleigh": (3800, 128, 64),
    "dove": (5200, 128, 64),
    "stocking": (3800, 0, 64),
    "carol": (4400, 128, 64),
    "dial": (4600, 128, 64),
    "sunrise": (4600, 128, 64),
    "heart": (3800, 0, 64),
    "butterfly": (8400, 256, 64),
    "summit": (4600, 128, 64),
    "sunburst": (4600, 128, 64),
    "carp": (5400, 128, 64),
    "whorl": (4600, 128, 64),
    "bolt": (4400, 0, 64),
    "nodal": (4600, 128, 64),
    "bubbles": (4800, 0, 64),
    "arch": (4800, 128, 64),
}
NAMES = tuple(PLANS)


def minibatch(ordinary, balanced, stream, step, warmup, strata):
    if step <= warmup or not strata:
        return ordinary(BATCH, stream)
    points = balanced(strata, stream)
    if strata == BATCH:
        return points
    return torch.cat([points, ordinary(BATCH - strata, stream)])


def polar(angle, radius):
    return math.sin(angle) * radius, math.cos(angle) * radius


def wire(name):
    paths = []

    def line(*points):
        paths.extend(itertools.pairwise(points))

    def arc(cx, cy, rx, ry, start=0.0, end=math.tau):
        line(
            *[
                (cx + rx * math.cos(t), cy + ry * math.sin(t))
                for t in np.linspace(start, end, 48)
            ]
        )

    def star(x, y, r, ratio=0.44):
        line(
            *[
                (x + dx, y + dy)
                for dx, dy in (
                    polar(k * math.pi / 5, r if k % 2 == 0 else r * ratio)
                    for k in range(11)
                )
            ]
        )

    if name == "summit":
        line((-1, -0.54), (-0.35, 0.41), (0.26, -0.54))
        line((-0.01, -0.13), (0.44, 0.7), (1, -0.54), (-1, -0.54))
        line((-0.57, 0.09), (-0.33, -0.04), (-0.13, 0.08))
        line((0.24, 0.33), (0.45, 0.17), (0.61, 0.34))
        star(-0.51, 0.74, 0.22)
        line((-0.62, -0.77), (0.62, -0.77))
    elif name == "sunburst":
        arc(0, 0, 0.53, 0.53)
        for i in range(8):
            a = math.pi * i / 4
            line(polar(a - 0.1, 0.69), polar(a, 1.04), polar(a + 0.1, 0.69))
        arc(-0.025, 0.0, 0.32, 0.32, 1.9, 3.5)
    elif name == "carp":
        # Plump fish in profile, with a swallowtail and a separate eye.
        arc(0.13, 0, 0.84, 0.491, -2.73, 2.73)
        line((-0.64, 0.196), (-1, 0.514), (-0.923, 0), (-1, -0.514), (-0.64, -0.196))
        arc(0.655, 0, 0.314, 0.443, 1.86, 4.42)
        arc(0.64, 0.102, 0.086, 0.086)
        line((0.27, 0.484), (-0.36, 0.77), (-0.25, 0.435))
        line((0.27, -0.484), (-0.18, -0.677), (-0.14, -0.452))
        line((0.14, 0.122), (-0.233, -0.154), (0.121, -0.072))
    elif name == "whorl":

        def spiral(a):
            r = 1.03 * math.exp(0.174 * a)
            return r * math.cos(a), r * math.sin(a)

        line(*[spiral(a) for a in np.linspace(-4.7 * math.pi, 0.0, 228)])
        for a in np.linspace(-1.76 * math.pi, 0.0, 9):
            line(spiral(a), spiral(a - math.tau))
    elif name == "bolt":
        line(
            (0.12, 1.04),
            (-0.68, -0.157),
            (-0.143, -0.157),
            (-0.48, -1.04),
            (0.784, 0.203),
            (0.173, 0.203),
            (0.6, 1.04),
            (0.12, 1.04),
        )
        line((-0.84, 0.327), (-0.49, 0.863))
        line((0.37, -0.527), (0.819, -0.1))
    elif name == "nodal":
        line(
            *[
                polar(a, 0.618 + 0.357 * math.cos(6 * a))
                for a in np.linspace(0, math.tau, 241)
            ]
        )
        arc(0, 0, 0.138, 0.138)
    elif name == "bubbles":
        for x, y, r in [
            (-0.256, -0.192, 0.708),
            (0.542, 0.645, 0.321),
            (0.679, -0.478, 0.193),
            (-0.488, 0.786, 0.162),
        ]:
            arc(x, y, r, r)
            arc(x, y, r * 0.67, r * 0.67, 1.74, 2.93)
    elif name == "arch":
        for r in (0.395, 0.807):
            line((-r, -0.88), (-r, 0.204))
            arc(0, 0.204, r, r, 0, math.pi)
            line((r, 0.204), (r, -0.88))
        line((-1, -0.88), (1, -0.88))
        for i in range(7):
            a = math.pi * i / 6
            line(*[(r * math.cos(a), 0.204 + r * math.sin(a)) for r in (0.395, 0.807)])
        line((-0.8, -0.327), (-0.4, -0.327))
        line((0.4, -0.327), (0.8, -0.327))
    elif name == "carol":
        # Two beamed notes with an open, curved staff.
        for x, y in [(-0.57, -0.52), (0.42, -0.28)]:
            arc(x, y, 0.274, 0.186)
            line((x + 0.27, y), (x + 0.27, y + 1.16))
        line((-0.3, 0.64), (0.69, 0.88), (0.69, 0.66), (-0.3, 0.42), (-0.3, 0.64))
        line((-1, -0.74), (-0.64, -0.88), (-0.19, -0.92), (0.39, -0.8), (0.89, -0.56))
    elif name == "dial":
        arc(0, 0, 0.96, 0.96)
        for k in range(12):
            a = math.tau * k / 12
            line(polar(a, 0.67 if k % 3 == 0 else 0.76), polar(a, 0.89))
        line((-0.34, 0.36), (0, 0), (0, 0.69))
        arc(0, 0, 0.11, 0.11)
    elif name == "sunrise":
        arc(0, -0.22, 0.54, 0.54, 0, math.pi)
        for k in range(9):
            a = math.pi * (k - 4) / 10
            line(
                *[
                    (x, y - 0.22)
                    for x, y in [polar(a, 0.67), polar(a, 1.06 if k % 2 == 0 else 0.89)]
                ]
            )
        line((-1, -0.22), (1, -0.22))
        line((-0.65, -0.46), (0.65, -0.46))
        line((-0.32, -0.67), (0.32, -0.67))
    elif name == "heart":
        line(
            *[
                (
                    0.061 * math.sin(a) ** 3 * 16,
                    0.058
                    * (
                        13 * math.cos(a)
                        - 5 * math.cos(2 * a)
                        - 2 * math.cos(3 * a)
                        - math.cos(4 * a)
                    )
                    + 0.12,
                )
                for a in np.linspace(0, math.tau, 109)
            ]
        )
    elif name == "butterfly":
        for side in (-1, 1):

            def wing(*xy, side=side):
                line(*[(x * side, y) for x, y in xy])

            wing(
                (0.04, 0.14),
                (0.29, 0.54),
                (0.59, 0.77),
                (0.88, 0.84),
                (0.97, 0.74),
                (0.92, 0.41),
                (0.79, 0.14),
                (0.52, -0.035),
                (0.68, -0.16),
                (0.75, -0.43),
                (0.64, -0.69),
                (0.48, -0.78),
                (0.32, -0.71),
                (0.09, -0.35),
                (0.04, 0.14),
            )
            wing((0.06, 0.03), (0.52, -0.035))
            wing((0.02, 0.18), (0.1, 0.48), (0.21, 0.6))
            arc(0.59 * side, 0.39, 0.134, 0.127)
        line((0, 0.26), (0, -0.56))
    elif name == "crystal":
        for k in range(6):
            a = k * math.pi / 3
            line((0, 0), polar(a, 1))
            for sign in (-1, 1):
                for h, width in ((0.33, 0.17), (0.56, 0.265), (0.74, 0.155)):
                    x, y = polar(a, h)
                    u, v = polar(a + sign * 1.0, width)
                    line((x, y), (x + u, y + v))
                line(polar(a, 0.26), polar(a + sign * math.pi / 6, 0.35))
    elif name == "star":
        star(0, 0, 1)
        star(0, 0, 0.77)
        for k in range(5):
            a = k * math.tau / 5
            line(polar(a, 0.76), polar(a, 1))
        star(0, 0, 0.28)
    elif name == "fir":
        star(0, 0.85, 0.142)
        for d in (-1, 1):
            line(
                (0, 0.745),
                (0.31 * d, 0.3),
                (0.16 * d, 0.33),
                (0.49 * d, -0.05),
                (0.295 * d, -0.02),
                (0.66 * d, -0.42),
                (0.45 * d, -0.385),
                (0.82 * d, -0.82),
                (0.085 * d, -0.78),
                (0.085 * d, -0.98),
                (0, -0.98),
            )
        for y, r in ((0.415, 0.21), (0.071, 0.34), (-0.28, 0.5), (-0.62, 0.68)):
            line(*[(u * r, y - 0.085 * (1 - u * u) + u * 0.052) for u in np.linspace(-1, 1, 24)])
    elif name == "bauble":
        arc(0, -0.135, 0.77, 0.77)
        arc(0, 0.85, 0.112, 0.115)
        line((-0.155, 0.62), (-0.155, 0.765), (0.155, 0.765), (0.155, 0.62))
        for y in (-0.37, 0.10):
            line(*[(u * 0.73, y - 0.045 * (1 - u * u)) for u in np.linspace(-1, 1, 21)])
        line(*[(k * 0.153, -0.16 + (0.119 if k % 2 else -0.119)) for k in range(-5, 6)])
        arc(0, -0.135, 0.66, 0.66, 1.97, 2.56)
    elif name == "bell":
        arc(0, 0.789, 0.135, 0.158)
        arc(0, -0.62, 0.75, 0.108)
        arc(0, -0.725, 0.164, 0.17, math.pi, math.tau)
        for d in (-1, 1):
            line(
                (0, 0.654),
                (0.248 * d, 0.608),
                (0.385 * d, 0.482),
                (0.493 * d, 0.253),
                (0.54 * d, -0.211),
                (0.626 * d, -0.42),
                (0.75 * d, -0.62),
            )
            line((0, -0.33), (0.557 * d, -0.36))
            line(
                (0, 0.641),
                (0.379 * d, 0.94),
                (0.565 * d, 0.899),
                (0.642 * d, 0.675),
                (0.524 * d, 0.568),
                (0, 0.641),
            )
            line((0, 0.636), (0.269 * d, 0.45), (0.284 * d, 0.268))
        star(0, -0.055, 0.185)
    elif name == "gift":
        line((-0.769, 0.29), (-0.769, -0.824), (0.769, -0.824), (0.769, 0.29))
        line((-0.842, 0.264), (-0.842, 0.493), (0.842, 0.493), (0.842, 0.264), (-0.842, 0.264))
        for d in (-1, 1):
            line((0.113 * d, 0.492), (0.113 * d, -0.824))
            line(
                (0, 0.48),
                (0.256 * d, 0.878),
                (0.414 * d, 0.971),
                (0.593 * d, 0.86),
                (0.63 * d, 0.702),
                (0.48 * d, 0.586),
                (0, 0.48),
            )
            line((0, 0.477), (0.22 * d, 0.408), (0.481 * d, 0.05))
            star(0.442 * d, -0.333, 0.144)
    elif name == "cane":
        for r in (0.276, 0.545):
            arc(0.163, 0.383, r, r, -0.36, math.pi)
        line((-0.113, 0.383), (-0.113, -0.947), (-0.382, -0.947), (-0.382, 0.383))
        for k in range(6):
            y = 0.374 - k * 0.218
            line((-0.382, y), (-0.113, y - 0.139))
        for k in range(7):
            a = math.pi - k * 0.49
            line(
                (0.163 + 0.276 * math.cos(a), 0.383 + 0.276 * math.sin(a)),
                (0.163 + 0.545 * math.cos(a - 0.38), 0.383 + 0.545 * math.sin(a - 0.38)),
            )
        line((0.421, 0.288), (0.672, 0.185))
        paths = [[(x * 0.97 + y * 0.32 - 0.035, y * 0.9 - x * 0.32) for x, y in seg] for seg in paths]
    elif name == "snowman":
        arc(0, -0.418, 0.554, 0.546, 1.974, 7.464)
        arc(0, 0.329, 0.343, 0.336, 2.46, 6.99)
        line((-0.482, 0.55), (0.482, 0.55), (0.482, 0.625), (-0.482, 0.625), (-0.482, 0.55))
        line((-0.259, 0.61), (-0.265, 0.971), (0.265, 0.971), (0.259, 0.61))
        line((-0.26, 0.731), (0.26, 0.731))
        line((-0.292, 0.115), (0.309, 0.115), (0.309, 0.012), (-0.292, 0.012), (-0.292, 0.115))
        for d in (-1, 1):
            arc(0.116 * d, 0.369, 0.024, 0.024)
            line((0.508 * d, -0.233), (0.904 * d, 0.122))
            line((0.816 * d, 0.041), (0.829 * d, 0.21))
            line((0.762 * d, -0.005), (0.994 * d, 0.045))
        line((-0.014, 0.312), (0.166, 0.244), (-0.014, 0.215), (-0.014, 0.312))
        for k in range(3):
            arc(0, -0.192 - k * 0.216, 0.035, 0.035)
    elif name == "gingerbread":
        arc(0, 0.551, 0.41, 0.404, -1.091, 4.23)
        arc(0, 0.531, 0.219, 0.181, 3.82, 5.61)
        for d in (-1, 1):
            arc(0.137 * d, 0.622, 0.035, 0.035)
            line(
                (0.208 * d, 0.203),
                (0.712 * d, 0.336),
                (0.875 * d, 0.255),
                (0.922 * d, 0.085),
                (0.82 * d, -0.049),
                (0.44 * d, -0.187),
                (0.667 * d, -0.659),
                (0.617 * d, -0.861),
                (0.397 * d, -0.963),
                (0.226 * d, -0.889),
                (0, -0.58),
            )
            line(
                (0.576 * d, 0.293),
                (0.605 * d, 0.171),
                (0.544 * d, 0.103),
                (0.651 * d, 0.04),
                (0.627 * d, -0.118),
            )
            line(
                (0.56 * d, -0.468),
                (0.442 * d, -0.495),
                (0.382 * d, -0.628),
                (0.258 * d, -0.584),
                (0.134 * d, -0.744),
            )
        for k in range(2):
            arc(0, 0.035 - k * 0.251, 0.056, 0.056)
    elif name == "sleigh":
        # Upturned runners, a scrolled back and two ribboned parcels.
        line(
            (-0.92, 0.48), (-0.76, 0.51), (-0.53, 0.33), (-0.44, 0.02),
            (-0.27, -0.136), (0.06, -0.156), (0.34, -0.081), (0.66, 0.18),
            (0.83, 0.187), (0.93, 0.061), (0.92, -0.056), (0.81, -0.106),
            (0.74, -0.05), (0.77, 0.011),
        )
        line(
            (-0.92, 0.48), (-1.01, 0.35), (-0.92, 0.23), (-0.83, 0.26),
            (-0.81, 0.35), (-0.87, 0.356),
        )
        line(
            (-0.91, 0.23), (-0.818, -0.15), (-0.67, -0.353), (-0.46, -0.419),
            (0.346, -0.421), (0.539, -0.31), (0.725, -0.027),
        )
        for x in (-0.5, 0.33):
            line((x, -0.418), (x - 0.09, -0.633))
        line(
            (-0.92, -0.636), (0.64, -0.636), (0.84, -0.561), (0.956, -0.439),
            (0.94, -0.321), (0.831, -0.328), (0.82, -0.436),
        )
        for x, y, r in [(-0.213, 0.411, 0.192), (0.19, 0.273, 0.161)]:
            line((x-r, -0.012), (x-r, y), (x+r, y), (x+r, -0.042))
            line((x, -0.102), (x, y))
            for side in (-1, 1):
                arc(x + side * 0.082, y + 0.061, 0.083, 0.069)
    elif name == "dove":
        # A dove turning upward. The leading wing is hinged at the shoulder.
        line(
            (-0.56, -0.097), (-0.7, 0.136), (-0.978, 0.313), (-0.811, 0.37),
            (-0.578, 0.339), (-0.268, 0.159), (0.047, 0.146), (0.25, 0.268),
            (0.416, 0.489), (0.54, 0.541), (0.66, 0.509), (0.728, 0.441),
            (0.936, 0.426), (0.754, 0.33), (0.68, 0.198), (0.56, -0.093),
            (0.39, -0.248), (0.125, -0.338), (-0.112, -0.321),
            (-0.452, -0.575), (-0.868, -0.727), (-0.725, -0.53),
            (-1.006, -0.543), (-0.77, -0.38), (-0.99, -0.327), (-0.56, -0.097),
        )
        line(
            (-0.407, -0.041), (-0.707, 0.536), (-0.818, 0.886),
            (-0.573, 0.679), (-0.481, 0.517), (-0.526, 0.876),
            (-0.32, 0.635), (-0.231, 0.447), (-0.258, 0.781),
            (-0.044, 0.538), (0.025, 0.37), (0.146, 0.066), (0.27, -0.003),
        )
        arc(0.581, 0.417, 0.019, 0.019)
        line((0.875, 0.423), (0.959, 0.19), (0.93, -0.02))
        line((0.95, 0.15), (0.84, 0.237), (0.84, 0.153), (0.931, 0.097))
        line((0.954, 0.119), (1.05, 0.231), (1.038, 0.13), (0.95, 0.05))
    elif name == "stocking":
        line(
            (-0.648, 0.821), (0.202, 0.821), (0.211, 0.556),
            (-0.631, 0.556), (-0.648, 0.821),
        )
        arc(-0.506, 0.861, 0.081, 0.124)
        line(
            (-0.556, 0.556), (-0.526, -0.594), (-0.417, -0.791),
            (-0.26, -0.894), (-0.031, -0.909), (0.781, -0.633),
            (0.903, -0.474), (0.913, -0.279), (0.821, -0.139),
            (0.652, -0.079), (0.552, -0.086), (0.107, -0.221), (0.119, 0.556),
        )
        line((-0.524, -0.388), (-0.336, -0.401), (-0.174, -0.525), (-0.093, -0.681), (-0.092, -0.885))
        line((0.518, -0.092), (0.488, -0.308), (0.554, -0.546), (0.701, -0.651))
        star(-0.208, 0.202, 0.23)
    elif name == "stag":
        # A leaping stag with branching antlers, flying scarf and split hooves.
        line(
            (-0.54, 0.14),
            (-0.68, 0.31),
            (-0.735, 0.32),
            (-0.71, 0.13),
            (-0.81, 0.045),
            (-0.79, -0.17),
            (-0.9, -0.31),
            (-0.99, -0.59),
            (-0.925, -0.59),
            (-0.79, -0.395),
            (-0.55, -0.27),
            (-0.44, -0.14),
            (-0.185, -0.21),
            (0.075, -0.18),
            (0.305, -0.045),
            (0.52, 0.155),
            (0.605, 0.06),
            (0.78, -0.11),
            (0.83, -0.065),
            (0.66, 0.115),
            (0.565, 0.30),
            (0.35, 0.23),
            (0.485, 0.47),
            (0.785, 0.455),
            (0.855, 0.555),
            (0.676, 0.60),
            (0.52, 0.735),
            (0.35, 0.716),
            (0.19, 0.765),
            (0.29, 0.617),
            (0.02, 0.326),
            (-0.20, 0.19),
            (-0.54, 0.14),
        )
        line(
            (-0.64, -0.215),
            (-0.68, -0.458),
            (-0.87, -0.794),
            (-0.8, -0.8),
            (-0.545, -0.51),
            (-0.44, -0.14),
        )
        line(
            (0.13, -0.14),
            (0.38, 0.035),
            (0.46, -0.157),
            (0.60, -0.325),
            (0.665, -0.294),
            (0.54, -0.105),
            (0.515, 0.139),
        )
        line((0.422, 0.708), (0.264, 0.934), (-0.1, 0.917), (-0.275, 1.047))
        line((0.26, 0.926), (0.193, 1.096))
        line((0.064, 0.923), (-0.015, 1.08))
        line((0.429, 0.697), (0.392, 0.975), (0.44, 1.1))
        line((0.218, 0.51), (0.431, 0.38))
        line((0.195, 0.502), (-0.077, 0.493), (-0.305, 0.567), (-0.46, 0.542))
        paths = [[(x * 0.97, (y - 0.115) * 0.97) for x, y in seg] for seg in paths]
    if not paths:
        return None
    segments = torch.tensor(paths, dtype=torch.float)
    lengths = (segments[:, 0] - segments[:, 1]).norm(dim=1)
    return segments, lengths.cumsum(0) / lengths.sum()


def sampler(name, *, stratified=False):
    path = wire(name)

    def batch(n, generator):
        def u():
            return torch.rand(n, generator=generator)

        if stratified:
            # One independent, jittered draw per equal-probability interval.
            # Shuffle to avoid matching a fixed batch position to a region.
            offsets = u()
            v = (torch.randperm(n, generator=generator) + offsets) / n
            if path is not None:
                segments, cdf = path
                index = torch.searchsorted(cdf, v).clamp_max(len(cdf) - 1)
                low = torch.cat((torch.zeros(1), cdf))[index]
                alpha = (v - low) / (cdf[index] - low)
                xy = torch.lerp(segments[index, 0], segments[index, 1], alpha[:, None])
                return xy + torch.randn(n, 2, generator=generator) * 0.012
            t = (v * 2).frac()
        else:
            t = u()
        jitter = torch.randn(n, 2, generator=generator)
        if path is not None:
            segments, cdf = path
            ab = segments[torch.searchsorted(cdf, u()).clamp_max(len(cdf) - 1)]
            return torch.lerp(ab[:, 0], ab[:, 1], t[:, None]) + jitter * 0.012
        side = ((v if stratified else u()) > 0.5).float() * 2 - 1
        if name == "plume":
            # A tight jet near the chimney breaking into two curling eddies.
            a = t * 6.6
            x = 0.54 * t + (0.045 + 0.225 * t) * torch.sin(a + 0.8 * side)
            y = t * 1.70 - 0.87 + 0.058 * side * torch.sin(a * 2.0)
            noise = 0.033 + 0.115 * t
        elif name == "ribbon":
            x = t * 2 - 1
            y = 0.50 * torch.sin(x * 4.4 + side * 0.37) + 0.21 * side + 0.16 * torch.sin(x * 8.0)
            noise = 0.032
        elif name == "sparks":
            x = 0.18 * torch.sin(9.1 * t + side) + (0.09 + 0.38 * t) * side
            y = t * 1.87 - 0.93
            noise = 0.065 + 0.074 * t
        else:
            raise ValueError(name)
        return torch.stack([x, y], dim=1) + jitter * torch.as_tensor(noise).reshape(-1, 1)

    return batch


def network(out, seed, inputs=2):
    model = nn.Sequential(
        nn.Linear(inputs, HIDDEN),
        nn.LeakyReLU(0.2),
        nn.Linear(HIDDEN, HIDDEN),
        nn.LeakyReLU(0.2),
        nn.Linear(HIDDEN, out),
    )
    return init.deterministic_orthogonal_(model, seed=seed)


def axes(angle):
    return torch.stack((angle.cos(), angle.sin()))


def score_fn(batch, seed, angles, repeats):
    basis = axes(angles)
    target = batch(COUNT * repeats, torch.Generator().manual_seed(seed))
    real = (target @ basis).sort(0).values.reshape(COUNT, repeats, -1)

    def distance(pts):
        pred = (pts @ basis).sort(0).values
        return (pred[:, None, :] - real).abs().mean().item()

    return distance


def snapshot(g, z):
    return [v.detach().clone() for v in (z, *g.parameters())]


def unpack(weights):
    z, *params = weights
    g = network(2, 0)
    with torch.no_grad():
        for p, v in zip(g.parameters(), params, strict=True):
            p.copy_(v)
    return g, nn.Parameter(z.clone())


def build_game(subject, formulation, steps, options, sigma, device=None):
    """One construction for the exported fit and the read-only ink recorder."""
    recipe = get_recipe(
        formulation, total_steps=steps, z_dim=2, num_particles=COUNT, batch_size=BATCH, **options
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(sigma=sigma), seed=0)
    generator = network(2, 0)
    critic = subject.make_critic(network) if getattr(subject, "critic", "point") != "point" else network(1, 1)
    observe = subject.observation() if getattr(subject, "observe", False) else None
    actor = nn.Sequential(generator, observe) if observe is not None else generator
    if device is not None:
        actor.to(device)
        critic.to(device)
        prior.to(device)
    return GANTrainer(recipe, actor, critic, prior=prior, seed=0), generator, observe


def train(
    name,
    out,
    *,
    steps=None,
    checkpoints=None,
    warmup=None,
    strata=None,
    sigma=0.0,
    tau=None,
    stream_seed=1729,
    trace=False,
    until=None,
    subject=None,
    formulation="unified_v20",
):
    release = release_for(formulation)
    limit, early, width = PLANS[name] if subject is None else subject.plan
    steps = limit if steps is None else steps
    warmup = early if warmup is None else warmup
    strata = width if strata is None else strata
    if steps < 1 or warmup < 0 or not 0 <= strata <= BATCH or not math.isfinite(sigma) or sigma < 0:
        raise ValueError("Invalid training plan")
    if until is not None and (until <= 0 or until >= steps or until % 100 or checkpoints is None):
        raise ValueError("--until requires --checkpoints and a multiple of 100 below the GAN budget")
    torch.manual_seed(0)
    source = sampler if subject is None else subject.sampler
    train_batch = source(name, stratified=True)
    batch = source(name)
    stream = torch.Generator().manual_seed(stream_seed)
    valid = score_fn(batch, 2331, torch.arange(48) * math.pi / 48, 8)
    options = {**DECAY}
    if tau is None and name in {"dial", "butterfly"}:
        tau = 0.00525
    if tau is None and name in {
        "ribbon",
        "crystal",
        "sparks",
        "dove",
        "sleigh",
        "stocking",
        "carol",
        "sunrise",
        "heart",
    }:
        tau = 0.021
    if tau is not None:
        options["rhbi_thermal_tau"] = tau
    plan = {
        "name": name,
        "steps": steps,
        "particlegan": release,
        "batch": BATCH,
        "recipe_options": options,
        "warmup": warmup,
        "strata": strata,
        "prior_sigma": float(sigma),
        "stream_seed": stream_seed,
        **({"recipe": formulation} if release != PIN else {}),
        "sampler": "arc-v2" if subject is None else subject.digest,
        **({"critic": subject.critic} if getattr(subject, "critic", "point") != "point" else {}),
    }
    trainer, generator, observe = build_game(subject, formulation, steps, options, sigma)
    z0 = trainer.prior.z.detach().clone()
    initial_pts = generator(z0).detach()
    best = math.inf
    curve = []
    selected = weights = None
    checkpoint = None
    if checkpoints is not None:
        checkpoints.mkdir(parents=True, exist_ok=True)
        key = hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()[:16]
        checkpoint = checkpoints / f"{name}-{key}.pt"
        if checkpoint.exists():
            saved = torch.load(checkpoint, map_location="cpu", weights_only=True)
            if saved["plan"] != plan:
                raise ValueError("Mismatched training stream")
            trainer.load_state_dict(saved["trainer"])
            stream.set_state(saved["stream"])
            best, curve, selected, weights = (saved[k] for k in ("best", "curve", "selected", "weights"))
            print(name, "resuming after", trainer.completed_steps, flush=True)
    if until and trainer.completed_steps >= until:
        raise ValueError("The saved run already reached this step")
    previous = trainer.prior.z.detach().clone()
    for n in range(trainer.completed_steps + 1, (until or steps) + 1):
        real = minibatch(batch, train_batch, stream, n, warmup, strata)
        trainer.step(real if observe is None else observe(real))
        if n % 100 and n != steps:
            continue
        with torch.no_grad():
            prediction = generator(trainer.prior.z)
            if not torch.isfinite(prediction).all():
                raise ValueError(f"non-finite GAN at step {n}")
            score = valid(prediction)
            curve.append([n, round(score, 7)])
            extent = prediction.abs().max().item()
            if score < best and extent < 1.35:
                best, selected, weights = score, n, snapshot(generator, trainer.prior.z)
            if checkpoint is not None and (n % 400 == 0 or n in (until, steps)):
                tmp = checkpoint.with_suffix(".tmp")
                torch.save(
                    {
                        "plan": plan,
                        "trainer": trainer.state_dict(),
                        "stream": stream.get_state(),
                        "best": best,
                        "curve": curve,
                        "selected": selected,
                        "weights": weights,
                    },
                    tmp,
                )
                tmp.replace(checkpoint)
            if trace:
                z = trainer.prior.z
                delta = (z - previous).abs().amax(1)
                rows = int((delta > 1e-6).sum())
                state = trainer.opt_g.state.get(z, {})
                recent = state.get("fast_rms")
                detail = f", prior gradient RMS {float(recent):.3g}" if recent is not None else ""
                record = getattr(trainer.opt_d, "record", None)
                scale = getattr(record, "_thermal_scale", None)
                if scale is not None:
                    detail += f", thermal scale {scale:.4g}"
                print(
                    f"{name} {n} W1 {score:.6f}, max {extent:.3f}, moved {rows}/{COUNT} rows, mean change {delta.mean():.3g}{detail}",
                    flush=True,
                )
                previous.copy_(z)
            elif n % 400 == 0 or n == steps:
                print(name, "gan", n, round(score, 6), "max", round(extent, 4), flush=True)
    if until:
        print(name, "paused at", until, "of", steps, flush=True)
        return
    if not math.isfinite(best):
        raise ValueError(f"{name} did not produce a bounded checkpoint")
    g, z = unpack(weights)
    shift = (z.detach() - z0).abs().mean().item()
    if shift == 0 or best >= valid(initial_pts):
        raise ValueError(f"{name}: no successful adversarial fit")
    with torch.no_grad():
        points = g(z)
        test = score_fn(batch, 9967, (torch.arange(71) + 0.5) * math.pi / 71, 24)
        holdout = [round(test(p), 7) for p in (initial_pts, points)]
        print(name, "independent W1", holdout, flush=True)
        if not torch.isfinite(points).all() or holdout[-1] > 0.022:
            raise ValueError(f"insufficient coverage for {name}")
        data = struct.pack("<4sHH", b"PGN1", HIDDEN, COUNT)
        data += b"".join(t.numpy().astype("<f4").tobytes() for t in weights)
        references = {i: points[i].tolist() for i in [0, 47, 911, COUNT - 1]}
    meta = {
        "name": name,
        "particlegan": release,
        "recipe": formulation,
        "count": COUNT,
        "hidden": HIDDEN,
        "torch": torch.__version__,
        "numpy": np.__version__,
        "steps": steps,
        "batch": BATCH,
        "selected": selected,
        "gan_prior_shift": shift,
        "sampling": "stratified" if strata else "independent",
        "warmup": warmup,
        "strata": strata,
        "stream_seed": stream_seed,
        "prior_sigma": sigma,
        "recipe_options": options,
        "holdout_w1": holdout,
        "reference": references,
        "sha256": hashlib.sha256(data).hexdigest(),
        "validation": curve,
    }
    if subject is not None:
        meta.update(subject.report(points))
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{name}.pgn").write_bytes(data)
    (out / f"{name}.json").write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    p = ArgumentParser()
    p.add_argument("--names", nargs="+", choices=NAMES, default=NAMES)
    p.add_argument("--out", type=Path, default=Path("models"))
    p.add_argument("--recipe", dest="formulation", choices=RECIPES, default="unified_v20")
    p.add_argument("--steps", type=int, help="Override the GAN budget for every selected model")
    p.add_argument("--warmup", type=int, help="Initial GAN steps with independent draws")
    p.add_argument("--strata", type=int, help="Stratified draws per batch after warmup (0 to 64)")
    p.add_argument(
        "--sigma", type=float, default=0.0, help="Optional ParticleGAN latent noise for diagnostics"
    )
    p.add_argument("--tau", type=float, help="Override the native rhbi_thermal_tau cooling threshold")
    p.add_argument("--stream-seed", type=int, default=1729, help="Seed for training examples only")
    p.add_argument("--trace", action="store_true", help="Report prior activity every 100 steps")
    p.add_argument("--until", type=int, help="Pause at a checkpoint without changing the GAN schedule")
    p.add_argument("--checkpoints", type=Path, help="Write and resume local trainer snapshots here")
    args = vars(p.parse_args())
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    for name in args.pop("names"):
        train(name, **args)
