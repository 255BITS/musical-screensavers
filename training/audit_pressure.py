"""Listen for musical pressure across a line, before and after a strike.

No fitting. Keep each learned style on the same line through a whole
performance. Compare rows in aggregate because the GAN never observes a
particular pairing of its learned styles with the reference styles.
"""

import argparse
import base64
import gzip
import json
from pathlib import Path

import numpy as np
import torch
from audition import load
from crossings import PARTICLES
from overtones import resonator


def conditions(clip):
    packets = np.frombuffer(base64.b64decode(clip["packets"]), dtype=np.uint8)
    raw = packets.reshape(len(clip["steps"]), 3, 9, 4)
    j = np.arange(9)
    wave = np.stack(
        [raw[:, 0], raw[:, 1, 8 - j], raw[:, 2, 2 * abs(j - 4)]], axis=2
    ).astype(np.float32)
    wave[:, :, :, 0] /= 255
    wave[:, :, :, 1:] = (wave[:, :, :, 1:] - 128) / 127
    u = torch.arange(-4, 5, dtype=torch.float32) / 4
    angle = u * torch.pi
    layout = torch.stack(
        (u, angle.sin(), angle.cos(), torch.full_like(u, clip["material"])), -1
    )
    taps = torch.from_numpy(wave).flatten(2)
    silence = torch.zeros_like(taps[:1])
    signal = torch.cat((silence, taps))
    return torch.cat((signal, layout.expand(len(signal), -1, -1)), -1)


def hear(x, codes, play):
    # Prepend a silent hearing so every point has its own rest position.
    # Order is display frame, pickup, learned row, channel.
    n = len(codes)
    z = codes.repeat(len(x) * 9, 1)
    signal = x.flatten(0, 1).repeat_interleave(n, 0)
    result = play(signal, z).clamp(-1, 1).reshape(len(x), 9, n, 8)
    return (result[1:] - result[:1]).clamp(-1, 1).cpu().numpy()


def play_notes(targets, clip):
    # Apply the same asymmetric filter as ringType. The player can drop
    # all state on a missing packet once it is smaller than 1e-4.
    state = np.zeros_like(targets[0])
    gains = -np.expm1(-np.asarray(clip["steps"])[:, None] * np.array([25, 16]))
    for sample, (reach, relax), active in zip(
        targets, gains, clip["active"], strict=True
    ):
        rate = np.where(abs(sample) > abs(state), np.float32(reach), np.float32(relax))
        state = np.where(
            state * sample < 0,
            state * np.float32(1 - relax) + sample * np.float32(reach),
            state + rate * (sample - state),
        )
        if not active:
            state[:, abs(state).max(axis=(0, 2)) < 1e-4, :] = 0
        sample[:] = state
    return targets


def measure(actual, target):
    # Separate energy from direction. Inflating the gain might improve
    # the apparent liveliness without ever following the right notes.
    scores = {}
    for name, axis in (("pressure", None), ("motion", 0), ("slope", 1)):
        a, b = (x if axis is None else np.diff(x, axis=axis) for x in (actual, target))
        diff = abs(a.mean(2) - b.mean(2))
        strength = abs(b).mean()
        scores[name] = float(diff.mean() / strength)
        scores[name + "_ratio"] = float(abs(a).mean() / strength)
        if axis == 0:
            scores["p99"] = float(np.quantile(abs(a), 0.99) / np.quantile(abs(b), 0.99))
    return scores


def paired(baseline, candidate):
    """Resample the two whole performances that share each group of 16 styles."""
    if len(baseline) != 48 or len(candidate) != 48:
        raise ValueError("Expected two complete rotations for both generators")
    # Which 16 rows play a clip is fixed, even though which style they
    # learn is not. Clips i and i+24 use the same rows. Resample their
    # combined error as one unit in both trials. Do not resample frames.
    indices = np.random.default_rng(3612).integers(24, size=(10000, 24))
    results = {}
    for key in ("pressure", "motion", "slope"):
        a, b = np.array([[r[key] for r in t] for t in (baseline, candidate)])
        if not np.isfinite([a, b]).all() or (a <= 0).any() or (b < 0).any():
            raise ValueError("Invalid relative error")
        prior, new = (x.reshape(2, 24).mean(0)[indices].mean(1) for x in (a, b))
        lower, upper = np.quantile(1 - new / prior, (0.025, 0.975))
        results[key] = {
            "lower_error_in": int((b < a).sum()),
            "reduction": float(1 - b.mean() / a.mean()),
            "interval": [float(lower), float(upper)],
        }
    return results


@torch.no_grad()
def listen(archive, folders, device="cpu"):
    controls = {}
    for path in folders:
        net, prior, info = load(path, "tremolo", PARTICLES)
        controls[str(path)] = (net.to(device), prior.to(device), info)
    if archive["control"] not in {info["sha256"] for _, _, info in controls.values()}:
        raise ValueError("Include the player's recorded Tremolo generator")
    rng = torch.Generator().manual_seed(2113 if archive["split"] == "valid" else 6905)
    rows = {name: [] for name in controls}
    worst = 0
    for i, clip in enumerate(archive["clips"]):
        steps = clip["steps"]
        offset = clip["offset"]
        if offset != 16 * i % PARTICLES or len(steps) < 2:
            raise ValueError("Invalid performance")
        x = conditions(clip).to(device)
        style = 2 * torch.rand(8, 6, generator=rng) - 1
        style = torch.cat((style, -style)).to(device)
        target = play_notes(hear(x, style, resonator), clip)
        for name, (net, prior, info) in controls.items():
            scale = info["condition_scale"]
            delta = hear(
                x * scale,
                prior[offset : offset + 16],
                lambda a, z, net=net: net(torch.cat((z, a), -1)),
            )
            actual = play_notes(delta, clip)
            if info["sha256"] == archive["control"]:
                raw = np.frombuffer(base64.b64decode(clip["pressure"]), dtype="<f4")
                error = abs(actual[:, :, 0] - raw.reshape(len(steps), 9, 8))
                worst = max(worst, float(error.max()))
                if not worst < 3e-6 or not np.isfinite(error).all():
                    raise ValueError(
                        f"Replay differs from the player by {error.max()} at clip {i}"
                    )
            rows[name].append(measure(actual, target))
    if len(archive["clips"]) != 48:
        raise ValueError("Need two passes over all 384 styles")
    return {
        "split": archive["split"],
        "player_error": worst,
        "performances": rows,
        "sources": archive["sources"],
        "sha256": {name: row[2]["sha256"] for name, row in controls.items()},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("models", type=Path, nargs="+")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--device", default="cpu")
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    with gzip.open(args.archive) as f:
        archive = json.load(f)
    study = listen(archive, args.models, args.device)
    print(study["split"], "maximum player discrepancy", study["player_error"])
    for name, records in study["performances"].items():
        print(
            name,
            {k: round(float(np.mean([r[k] for r in records])), 5) for k in records[0]},
        )
    if len(args.models) > 1:
        baseline = str(args.models[0])
        rows = study["performances"]
        study["baseline"] = baseline
        study["paired"] = {
            k: paired(rows[baseline], v) for k, v in rows.items() if k != baseline
        }
        for name, report in study["paired"].items():
            print("Paired reductions", name, report)
    if args.out:
        args.out.write_text(json.dumps(study, allow_nan=False, indent=2) + "\n")
