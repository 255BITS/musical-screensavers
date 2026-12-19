"""Replay Antiphon's validation score and probe the learned response to history."""

import argparse
import json
from pathlib import Path

import torch
from audition import load
from crossings import PARTICLES, Probe, observations, rank


@torch.no_grad()
def audit(folder, split):
    net, prior, info = load(folder, "antiphon", PARTICLES)
    scale = info["condition_scale"]
    probe = Probe("antiphon", split, scale)
    fit = probe.check(net, prior)
    if split == "valid" and rank(fit) != dict(info["validation"])[info["selected"]]:
        raise ValueError("Validation does not match the selected snapshot")
    if split == "holdout" and fit != info["holdout"]:
        raise ValueError("Holdout does not match the published model")

    # Variation for an identical cue. Look for collapse both before and
    # after the same quantization used for a circular component on screen.
    ranks, distinct, quantized = [], [], []
    for x in probe.x[::48]:
        y = net(torch.cat((prior, x.expand(PARTICLES, -1)), 1)).clamp(-1, 1)
        distinct.append(len(torch.unique(y, dim=0)))
        quantized.append(len(torch.unique((127 * y).round(), dim=0)))
        spectrum = torch.linalg.eigvalsh(torch.cov(y.T)).clamp_min(1e-10)
        p = spectrum / spectrum.sum()
        ranks.append((-(p * p.log()).sum()).exp().item())

    # All detections in the tape, once each. Keep the current note, the
    # previous pitch and eight latent styles fixed. Remove *only* the
    # timing history for the comparison. No note labels or future samples.
    heard = observations("antiphon", split)
    rest = heard.clone()
    rest[:, 6:10] = -1
    rest[:, 10] = 0
    voices = prior[::48]

    def play(cues):
        samples = [
            net(torch.cat((z.expand(len(cues), -1), scale * cues), 1)).clamp(-1, 1)
            for z in voices
        ]
        return torch.stack(samples).mean(0)

    change = play(heard) - play(rest)
    run = (heard[:, 6] > -0.2) & (heard[:, 9] > 0.1)
    answer = (heard[:, 6] < -0.4) & (heard[:, 7:9].amax(1) > 0.2)
    if not run.any() or not answer.any():
        raise ValueError("Need runs and answering notes")
    return {
        "split": split,
        "selected": info["selected"],
        "score": rank(fit),
        "spread": fit["variation"],
        "relative_change_error": fit["velocity_error"],
        "mean_rank": sum(ranks) / len(ranks),
        "min_unique": min(distinct),
        "min_rounded_unique": min(quantized),
        "notes": len(heard),
        "runs": int(run.sum()),
        "run_step_delta_rad": 1.16 * change[run, 0].mean().item(),
        "run_shorter": (change[run, 0] < 0).float().mean().item(),
        "answers": int(answer.sum()),
        "answer_turn_delta": 0.38 * change[answer, 5].mean().item(),
        "stronger_answer": (change[answer, 5] > 0).float().mean().item(),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folders", nargs="+", type=Path)
    parser.add_argument("--split", choices=("valid", "holdout"), default="valid")
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    for path in args.folders:
        print(path, json.dumps(audit(path, args.split)))
