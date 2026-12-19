"""Time small ParticleGAN games on a worker without exporting any weights.

Run in a fresh process per device to keep one process's cache out of the
next one's measurements. Timings include production sampling on the CPU,
the batch transfer and the complete training step. No validation or export.
"""

import argparse
import json
import math
import time
from contextlib import nullcontext

import dynamics
import torch
import train
from pins import RELEASE_019

RECIPE = "unified_v21"
TIMING = {"stag": (32, 128), "medusa": (12, 64)}


def prepare(name, device):
    torch.manual_seed(0)
    if name == "stag":
        rng = torch.Generator().manual_seed(1729)
        budget, early, strata = train.PLANS[name]
        natural = train.sampler(name)
        stratified = train.sampler(name, stratified=True)
        game, _, _ = train.build_game(None, RECIPE, budget, train.DECAY, 0.0, device)

        def draw(i):
            return train.minibatch(natural, stratified, rng, i, early, strata)

    elif name == "medusa":
        rng = torch.Generator().manual_seed(601)
        game = dynamics.build_game(name, 3200, 6, 0, "answer", True, RECIPE, device)

        def draw(i):
            return dynamics.target(name, train.BATCH, rng, stratified=True)
    else:
        raise ValueError("Unknown timing workload")
    return game, draw


def trial(name, device, fraction=0.025):
    if device.type not in ("cpu", "cuda") or not 0 < fraction <= 1:
        raise ValueError("Use CPU or CUDA and a memory fraction in (0, 1]")
    if train.release_for(RECIPE) != RELEASE_019:
        raise RuntimeError("Use the pinned 0.19.0 checkout")
    warm, count = TIMING[name]
    cuda = device.type == "cuda"
    if cuda:
        torch.cuda.set_device(device)
        torch.cuda.set_per_process_memory_fraction(fraction, device=device)
        torch.cuda.reset_peak_memory_stats(device)
    # Initialize and train on the same stream. Wait at both boundaries of
    # the timed interval so queued launches cannot look like completed work.
    stream = (
        torch.cuda.stream(torch.cuda.Stream(device=device)) if cuda else nullcontext()
    )
    with stream, torch.enable_grad():
        game, draw = prepare(name, device)
        for i in range(1, warm + 1):
            game.step(draw(i).to(device))
        if cuda:
            torch.cuda.synchronize(device)
        start = time.perf_counter()
        for i in range(warm + 1, warm + count + 1):
            game.step(draw(i).to(device))
        if cuda:
            torch.cuda.synchronize(device)
        seconds = time.perf_counter() - start
        with torch.no_grad():
            output = game.G(game.prior.z)
            if not torch.isfinite(output).all() or game.completed_steps != warm + count:
                raise ValueError("Incomplete or non-finite timing run")
    if not math.isfinite(seconds) or seconds <= 0:
        raise ValueError("Invalid timing interval")
    return {
        "name": name,
        "device": str(device),
        "hardware": torch.cuda.get_device_name(device) if cuda else "CPU",
        "torch": torch.__version__,
        "particlegan": RELEASE_019,
        "batch": train.BATCH,
        "warmup": warm,
        "steps": count,
        "elapsed": seconds,
        "steps_s": count / seconds,
        "max_allocated": torch.cuda.max_memory_allocated(device) if cuda else None,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("device", type=torch.device, help="cpu or cuda:N")
    cli.add_argument("--game", choices=TIMING, required=True)
    cli.add_argument(
        "--fraction", type=float, default=0.025, help="PyTorch CUDA allocation cap"
    )
    args = cli.parse_args()
    if args.device.type == "cuda" and args.device.index is None:
        cli.error("Select a CUDA device explicitly, e.g. cuda:0")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    print(json.dumps(trial(args.game, args.device, args.fraction), allow_nan=False))
