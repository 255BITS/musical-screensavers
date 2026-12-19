"""Freeze one illustrative departure for the offline training comparison.

The animation plots the first two of Samara's eight outputs at one location
in a title. It never scores or selects a model. Use curves.py for metrics.
"""

import argparse
import base64
import json
from pathlib import Path

import numpy as np
import torch
from inertia import pair, target

STYLES = 384
PHASES = 81


def example():
    # One held word and one continuous stretch of the held-out score.
    # The network sees an exit phase that runs from one down to zero.
    signals = np.fromfile("build/memory-holdout.bin", dtype="<f4").reshape(-1, 32)
    now, then = torch.from_numpy(signals[90 : 90 + PHASES]).chunk(2, dim=1)
    phase = torch.linspace(1, 0, PHASES)[:, None]
    fixed = iter([0.57, 0.68, 0.39, phase, 0.5])

    def values():
        v = next(fixed)
        return torch.full_like(phase, v) if isinstance(v, float) else v

    x, _ = pair("samara", now, then, values)
    styles = 2 * torch.rand(STYLES, 6, generator=torch.Generator().manual_seed(471)) - 1
    points = target("samara", x.repeat_interleave(STYLES, 0), styles.repeat(PHASES, 1))
    assert points.shape == (PHASES * STYLES, 8)
    assert torch.isfinite(points).all() and x.abs().max() <= 1.00001
    # Quantization is only for displaying the example distribution. The
    # model weights, held-out scores and inference use their original bytes.
    dots = np.rint(points[:, :2].numpy() * 32767).astype("<i2")
    return {
        "cues": x.tolist(),
        "reference": base64.b64encode(dots.tobytes()).decode(),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("build/samara.json"))
    args = parser.parse_args()
    torch.set_num_threads(1)
    args.out.write_text(json.dumps(example(), allow_nan=False) + "\n")
