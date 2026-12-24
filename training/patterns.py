"""PGN6: networks that weigh patterns measured on real data.

Fit the patterns (principal components) on the training examples only. A
ParticleGAN then learns which mixtures occur together, and under which cue.
src/patterns.js reads the exported file. An example is an array of
steps x width x channels: a path, a body over time, a tile of colour or flow.
"""

import struct

import numpy as np


class Basis:
    """Whitened principal components. `kept` is the share of variance kept."""

    def __init__(self, examples, count):
        x = np.asarray(examples, dtype=np.float64)
        if x.ndim != 4:
            raise ValueError("Expected examples x steps x width x channels")
        self.shape = x.shape[1:]
        flat = x.reshape(len(x), -1)
        if not np.isfinite(flat).all() or not 0 < count <= min(flat.shape):
            raise ValueError("Invalid examples or pattern count")
        self.mean = flat.mean(0)
        _, s, v = np.linalg.svd(flat - self.mean, full_matrices=False)
        # Each pattern carries its own spread, so real weights have unit variance.
        self.spread = np.maximum(s[:count] / np.sqrt(len(flat)), 1e-9)
        self.patterns = v[:count] * self.spread[:, None]
        self.kept = float((s[:count] ** 2).sum() / max((s**2).sum(), 1e-30))

    def project(self, examples):
        flat = np.asarray(examples, dtype=np.float64).reshape(-1, len(self.mean))
        return ((flat - self.mean) @ (self.patterns / self.spread[:, None] ** 2).T).astype(np.float32)

    def decode(self, codes):
        return (self.mean + np.asarray(codes, dtype=np.float64) @ self.patterns).reshape(-1, *self.shape)


def packed(weights, basis, condition_scale=1.0, depth=16):
    """`weights` is the prior followed by weight, bias of three linear layers."""
    arrays = [np.asarray(w, dtype="<f4") for w in weights]
    if len(arrays) != 7 or depth not in (8, 16):
        raise ValueError("Expected a prior, three layers and a depth of 8 or 16")
    prior, first, _, _, _, last, _ = arrays
    (n, z), h, m = prior.shape, first.shape[0], last.shape[0]
    if m != len(basis.patterns) or arrays[3].shape != (h, h) or last.shape[1] != h:
        raise ValueError("The network does not match the patterns")
    peak = 127 if depth == 8 else 32767
    layers = np.concatenate((basis.mean[None], basis.patterns))
    size = np.maximum(np.abs(layers).max(1), 1e-9)
    tiles = np.rint(layers / size[:, None] * peak).astype("<i1" if depth == 8 else "<i2")
    c = first.shape[1] - z
    head = struct.pack("<4s10Hf", b"PGN6", h, n, z, c, m, *basis.shape, depth, 0, condition_scale)
    body = head + size.astype("<f4").tobytes() + b"".join(a.tobytes() for a in arrays) + tiles.tobytes()
    return body + b"\0" * (-len(body) % 4)
