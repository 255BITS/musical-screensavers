"""Record both bars of '=' throughout a fresh ParticleGAN run.

A diagnostic snapshot includes all learned rows and the original generator.
No snapshot is a player export, even if it looks convincing. Keep the ink
measurements on the observer side of the adversarial game.
"""

import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

import numpy as np
import torch
from letterpress import Mark
from train import (
    COUNT,
    HIDDEN,
    build_game,
    minibatch,
    release_for,
    score_fn,
    snapshot,
)


def bars(mask, points):
    """Count the two disjoint strips using the actual pixel boundaries."""
    h, _w = mask.shape
    rows = mask.any(1)
    limits = np.flatnonzero(np.diff(np.r_[False, rows, False].astype(int)))
    if len(limits) != 4:
        raise ValueError("Need two separated bars")
    edges = 1.7 * limits / h - 0.85
    x, y = points.T
    upper = (y >= edges[0]) & (y < edges[1]) & (abs(x) <= 0.85)
    lower = (y >= edges[2]) & (y < edges[3]) & (abs(x) <= 0.85)
    return {
        "edges": edges.tolist(),
        "top": int(upper.sum()),
        "bottom": int(lower.sum()),
        "outside": int((~(upper | lower)).sum()),
        "distinct": len(np.unique(points, axis=0)),
    }


def record(root, masks, base, mode, device):
    name = "roman61"
    recipe = "unified_v21"
    release = release_for(recipe)
    subject = Mark(masks[name], base["layout"], base["stroke_bias"], base["rim"], mode)
    budget = 2 * base["steps"]
    out = root / mode
    out.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(0)
    balanced = subject.sampler(name, stratified=True)
    ordinary = subject.sampler(name)
    stream = torch.Generator().manual_seed(base["stream_seed"])
    valid = score_fn(ordinary, 2331, torch.arange(48) * math.pi / 48, 8)
    trainer, generator, observe = build_game(
        subject, recipe, budget, base["recipe_options"], base["prior_sigma"], device
    )
    frames = []
    for step in range(1, budget + 1):
        real = minibatch(
            ordinary, balanced, stream, step, base["warmup"], base["strata"]
        ).to(device)
        trainer.step(observe(real) if observe else real)
        if step % 100:
            continue
        with torch.no_grad():
            raw = generator(trainer.prior.z).cpu()
            if not torch.isfinite(raw).all():
                raise ValueError(f"Nonfinite generator at {step}")
            weights = snapshot(generator, trainer.prior.z)
            data = struct.pack("<4sHH", b"PGN1", HIDDEN, COUNT)
            data += b"".join(v.cpu().numpy().astype("<f4").tobytes() for v in weights)
            path = out / f"{step}.pgn"
            path.write_bytes(data)
            frame = bars(subject.bitmap, raw.numpy()) | {
                "step": step,
                "score": round(valid(raw), 7),
                "extent": float(raw.abs().max()),
                "sha256": hashlib.sha256(data).hexdigest(),
            }
            frames.append(frame)
            if step % 400 == 0 or step == budget:
                print(
                    mode,
                    step,
                    frame["top"],
                    frame["bottom"],
                    frame["distinct"],
                    frame["score"],
                    flush=True,
                )
    study = {
        "device": str(device),
        "torch": str(torch.__version__),
        "recipe": recipe,
        "particlegan": release,
        "name": name,
        "mode": mode,
        "mask": subject.digest,
        "stream_seed": base["stream_seed"],
        "steps": budget,
        "frames": frames,
    }
    (out / "trace.json").write_text(json.dumps(study, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--masks", type=Path, default=Path("build/lightwriting/type.npz"))
    p.add_argument("--baseline", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--device", default="cpu")
    p.add_argument("--stream-seed", type=int, help="Override the real examples only")
    p.add_argument(
        "--views",
        nargs="+",
        choices=(
            "relief",
            "plain-relief",
            "transverse",
            "screen",
            "section",
            "balance",
            "local-balance",
        ),
        default=["relief", "transverse"],
    )
    args = p.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    device = torch.device(args.device)
    if device.type == "cuda":
        torch.cuda.set_device(device)
        torch.cuda.set_per_process_memory_fraction(0.025, device=device)
    baseline = json.loads(
        (args.baseline / "models/letterpress/marks.json").read_bytes()
    )
    if args.stream_seed is not None:
        baseline["roman61"]["stream_seed"] = args.stream_seed
    with np.load(args.masks) as masks:
        for view in args.views:
            record(args.out, masks, baseline["roman61"], view, device)
    if device.type == "cuda":
        print("Peak allocated", torch.cuda.max_memory_allocated(device))
