"""Do twelve plausible scores lead to the right variety of transitions?

Replay each reserved scene pair with two real musical cues. Repeat with
the three most popular movements unavailable. Compare distributions of
choices, never individual learned rows against individual real styles.
"""

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
import torch
from audition import load
from crossings import PARTICLES, PATHS, cards, observations, pairs, target


def performances(split, rng):
    a, b = pairs(split).unbind(1)
    scenes = torch.cat((cards()[a, 2:], cards()[b, 2:]), 1)
    song = observations("sound", split)
    indices = torch.randperm(len(song), generator=rng)[: 2 * len(a)]
    music = song[indices].reshape(len(a), 2, 4)
    return torch.cat((scenes[:, None].expand(-1, 2, -1), music), 2)


def reference(cues, styles, recent=None):
    choices = []
    for i, batch in enumerate(cues.split(16)):
        score = target(
            "segue",
            batch.flatten(0, 1).repeat_interleave(len(styles), 0),
            styles.repeat(2 * len(batch), 1),
        ).view(len(batch), 2, len(styles), len(PATHS))
        # The same three paths are absent for BOTH music cues in a pair.
        # Decide once using the reference frequencies, before seeing G.
        a = score.argmax(-1)
        if recent is None:
            votes = shares(a).mean(1)
            banned = torch.argsort(votes, descending=True, stable=True)[:, :3]
        else:
            banned = recent[16 * i : 16 * i + len(batch)]
        score.scatter_(
            -1, banned[:, None, None, :].expand(-1, 2, len(styles), -1), -torch.inf
        )
        choices.append((torch.stack((a, score.argmax(-1)), -1), banned))
    return tuple(torch.cat(rows) for rows in zip(*choices, strict=True))


def shares(picks):
    # Count without materializing a large one-hot table.
    frequencies = torch.zeros(*picks.shape[:-1], len(PATHS))
    counts = frequencies.scatter_add_(
        -1, picks, torch.ones_like(picks, dtype=torch.float32)
    )
    return counts / picks.shape[-1]


def compare(played, expected, recent):
    if (
        played.ndim != 4
        or played.shape[1::2] != (2, 2)
        or played.shape[0] != len(recent)
    ):
        raise ValueError("Expected two cues and two histories per pair")
    if not ((played >= 0) & (played < len(PATHS))).all():
        raise ValueError("Invalid movement")
    if (played[..., 1, None] == recent[:, None, None, :]).any():
        raise ValueError("Played a blocked movement")
    result = {}
    for j, name in enumerate(("first", "alternate")):
        p = shares(played[..., j])
        q = shares(expected[..., j])
        error = (p - q).abs().sum(-1).mean() / 2
        active = (-(p * p.clamp_min(1e-10).log()).sum(-1)).exp().mean()
        changed = (played[:, 0, :, j] != played[:, 1, :, j]).float().mean()
        result[name] = {
            "total_variation": error.item(),
            "effective_choices": active.item(),
            "changed_by_music": changed.item(),
        }
    return result


def playback(folder, cues, recent, partners):
    _, _, meta = load(folder, "segue", PARTICLES)
    if meta.get("condition_scale", 1) != 1:
        raise ValueError("Unexpected Segue condition scale")
    payload = {
        "cues": cues.tolist(),
        "recent": recent.tolist(),
        "partners": partners.tolist(),
        "paths": PATHS,
        "digest": meta["sha256"],
    }
    response = subprocess.check_output(
        ["node", Path(__file__).with_name("choices.mjs"), folder],
        input=json.dumps(payload, allow_nan=False).encode(),
    )
    return torch.from_numpy(np.frombuffer(response, dtype="u1").astype("int64")).view(
        len(cues), 2, PARTICLES, 2
    )


@torch.no_grad()
def study(folders, split):
    rng = torch.Generator().manual_seed(72491 if split == "valid" else 35028)
    cues = performances(split, rng)
    expected, recent = reference(cues, 2 * torch.rand(4096, 6, generator=rng) - 1)
    fresh, _ = reference(cues, 2 * torch.rand(PARTICLES, 6, generator=rng) - 1, recent)
    partners = torch.randperm(PARTICLES, generator=rng)
    trials = {"reference": expected, "sample": fresh}
    for folder in folders:
        trials[str(folder)] = playback(folder, cues, recent, partners)
    return {k: compare(picks, expected, recent) for k, picks in trials.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folders", type=Path, nargs="+")
    parser.add_argument("--split", choices=("valid", "holdout"), default="valid")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    rows = study(args.folders, args.split)
    print(args.split, len(pairs(args.split)), "pairs")
    print(
        "fit [first: total variation, effective options, switch rate], then alternate"
    )
    for label, row in rows.items():
        print(label, *(round(v, 5) for group in row.values() for v in group.values()))
    if args.out:
        args.out.write_text(json.dumps(rows, indent=2, allow_nan=False) + "\n")
