"""Recover exact training commands for the shipped top-level generators."""

import argparse
import hashlib
import json
import os
import shlex
import subprocess
import sys
from pathlib import Path

if __package__:
    from .pins import PIN as GRAVITY_PIN
else:
    from pins import PIN as GRAVITY_PIN

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"


def recipe(tag, m):
    """Read the generator type from the weights and the settings from its sidecar."""
    name = m["name"]
    common = ["--steps", m["steps"]]
    if m.get("recipe") == "unified_v21":
        common += ["--recipe", m["recipe"]]
    if tag == b"PGN1":
        common += [
            "--warmup",
            m["warmup"],
            "--strata",
            m["strata"],
            "--sigma",
            m["prior_sigma"],
            "--stream-seed",
            m["stream_seed"],
        ]
        tau = m["recipe_options"].get("rhbi_thermal_tau")
        if tau is not None:
            common += ["--tau", tau]
        return "points", ["train.py", "--names", name, *common]
    common += ["--latent", m["z_dim"]]
    if tag == b"PGN3":
        common += ["--pack", m["pack"]]
        if m.get("board_critic"):
            common += ["--board-critic", m["board_critic"]]
        if m.get("style_critic"):
            common += ["--style-critic", m["style_critic"]]
        if "condition_scale" in m:
            common += ["--scale", m["condition_scale"]]
        if m["sampling"] == "measured-audio":
            if m["distance"]:
                common.append("--distance")
            return "response", ["response.py", "--name", name, *common]
        return "crossings", [
            "crossings.py",
            "--names",
            name,
            *(["--phase-critic"] if m.get("phase_critic") else []),
            *(["--critic-view", m["critic_view"]] if m.get("critic_view") else []),
            *(["--coupling"] if m.get("coupling") else []),
            *(["--route-blend"] if m.get("route_blend") else []),
            *(["--path-pairs"] if m.get("path_pairs") else []),
            *(["--interface", m["interface"]] if m.get("interface") else []),
            *(["--balance-rate"] if m.get("balance_rate") else []),
            "--temporal",
            m["temporal"],
            "--seed",
            m["seed"],
            *common,
        ]
    if tag not in (b"PGN2", b"PGN4"):
        raise ValueError(f"Unknown network format for {name}")
    if m.get("sampling") == "latin-hypercube":
        common.append("--stratified")
    if tag == b"PGN4":
        common += ["--bounded", "--features", m["critic"]]
    return "motion", [
        "dynamics.py",
        "--names",
        name,
        "--seed",
        m.get("seed", 0),
        *common,
    ]


def plan(weights, out):
    data = weights.read_bytes()
    meta = json.loads(weights.with_suffix(".json").read_text())
    if (
        weights.stem != meta["name"]
        or hashlib.sha256(data).hexdigest() != meta["sha256"]
    ):
        raise ValueError(f"Check the training record for {weights}")
    group, args = recipe(data[:4], meta)
    return group, invocation(args, out)


def invocation(args, out):
    command = [sys.executable, "-B", "training/" + args[0], *args[1:], "--out", out]
    return list(map(str, command))


def trials(out, names=None):
    """Recover both widths of every challenger in the two motion ledgers."""
    root = Path(__file__).parent
    new = {
        line.split()[0]
        for line in (root / "afterimages-widths.txt").read_text().splitlines()[1:]
    }
    for group in ("gallery", "calendar"):
        source = root / f"{group}-trials.txt"
        for row in source.read_text().splitlines()[1:]:
            name, method, _, z, steps = row.split()[:5]
            if names and name not in names:
                continue
            baseline = method == "previous"
            if baseline and name not in new:
                continue  # These are bit-for-bit exports from v1.9.0.
            if method not in (
                "previous",
                "neighbors",
                "cross",
                "forte",
                "moments",
                "octet",
                "curves",
                "accord",
                "arcs",
                "chords",
                "slender",
                "filament",
            ):
                raise ValueError(f"Unknown discriminator {method}")
            for width in ("6", "8") if baseline else (z,):
                directory = out / (method + width)
                meta = {
                    "name": name,
                    "sampling": "latin-hypercube",
                    "critic": method,
                    "steps": int(steps),
                    "z_dim": int(width),
                    # The ordinary eight-input Tesla baseline used seed 91.
                    "seed": 91 if baseline and name == "tesla" and width == "8" else 0,
                }
                _, args = recipe(b"PGN2" if baseline else b"PGN4", meta)
                yield invocation(args, directory)


def crossing_trials(out):
    """Replay all conditional trials, including the two temporal weights of Undertow."""
    rows = Path(__file__).with_name("crossing-trials.txt").read_text().splitlines()
    for row in rows[1:]:
        name, trial, pack, temporal, width, seed, steps = row.split()[:7]
        label = trial.removesuffix("*")
        if label not in {"match" + width, "decay" + width} or width not in {"6", "8"}:
            raise ValueError(f"Unexpected trial {trial}")
        meta = {
            "name": name,
            "sampling": "conditional",
            "steps": int(steps),
            "z_dim": int(width),
            "temporal": float(temporal),
            "pack": int(pack),
            "seed": int(seed),
        }
        _, args = recipe(b"PGN3", meta)
        yield invocation(args, out / label)


def gravity_trials(out, names=None):
    """Recover the exact condition range and discriminator for every trial."""
    sheet = Path(__file__).with_name("gravity-trials.txt").read_text().splitlines()
    for line in sheet[1:]:
        row = dict(zip(sheet[0].split(), line.split(), strict=True))
        name = row["name"]
        if names and name not in names:
            continue
        label = row["trial"].removesuffix("*")
        if label not in ("first", "range", "phase", "rate") or not name.isidentifier():
            raise ValueError("Unexpected trial for " + name)
        meta = {
            "name": name,
            "sampling": row["sampling"],
            "condition_scale": float(row["scale"]),
            "phase_critic": int(row["phase_critic"]),
            "balance_rate": int(row["balance_rate"]),
            "steps": int(row["steps"]),
            "seed": int(row["seed"]),
            "z_dim": int(row["z_dim"]),
            "pack": int(row["pack"]),
            "temporal": float(row["temporal"]),
        }
        _, args = recipe(b"PGN3", meta)
        yield invocation(args, out / label)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument(
        "--names", nargs="+", choices=sorted(p.stem for p in MODELS.glob("*.pgn"))
    )
    selection.add_argument(
        "--group", choices=["points", "response", "crossings", "motion"]
    )
    ledgers = parser.add_mutually_exclusive_group()
    ledgers.add_argument(
        "--gravity-trials",
        action="store_true",
        help="Rebuild the Gravity candidates, optionally filtered by --names",
    )
    ledgers.add_argument(
        "--trials",
        action="store_true",
        help="Rebuild all Afterimages motion candidates, or use --group crossings for conditional trials",
    )
    for v in ("v20", "v21"):
        parser.add_argument(
            f"--{v}-source",
            type=Path,
            help=f"ParticleGAN checkout root for {v} commands",
        )
    parser.add_argument("--out", type=Path, default=Path("build/retrained"))
    parser.add_argument(
        "--run", action="store_true", help="Execute each command as well as printing it"
    )
    args = parser.parse_args()
    out = args.out.resolve()
    if out.is_relative_to(MODELS.resolve()):
        parser.error("Use an output folder outside the shipped models")
    files = sorted(MODELS.glob("*.pgn"))
    if args.names:
        files = [MODELS / (name + ".pgn") for name in dict.fromkeys(args.names)]
    if args.gravity_trials:
        if args.group:
            parser.error("--gravity-trials accepts --names only")
        jobs = [
            (None, "crossings", command) for command in gravity_trials(out, args.names)
        ]
        unknown = set(args.names or []) - {cmd[4] for _, _, cmd in jobs}
        if unknown:
            parser.error("No Gravity comparison for " + ", ".join(sorted(unknown)))
    elif args.trials:
        if args.group == "crossings":
            jobs = [(None, "crossings", command) for command in crossing_trials(out)]
        else:
            if args.group and args.group != "motion":
                parser.error("--trials requires the motion or crossings group")
            jobs = [(None, "motion", command) for command in trials(out, args.names)]
            if args.names:
                unknown = set(args.names) - {cmd[4] for _, _, cmd in jobs}
                if unknown:
                    parser.error(
                        "No motion comparison for " + ", ".join(sorted(unknown))
                    )
    else:
        jobs = [(p, *plan(p, out)) for p in files]
    env = dict(
        os.environ, OMP_NUM_THREADS="1", MKL_NUM_THREADS="1", OPENBLAS_NUM_THREADS="1"
    )
    for path, group, command in jobs:
        if args.group and args.group != group:
            continue
        source = args.v21_source if "unified_v21" in command else args.v20_source
        trial = env.copy()
        prefix = ""
        if source:
            source = source.resolve()
            if not (source / "particlegan" / "__init__.py").is_file():
                parser.error(f"No ParticleGAN package at {source}")
            trial["PYTHONPATH"] = os.pathsep.join(
                filter(None, (str(source), env.get("PYTHONPATH")))
            )
            prefix = "PYTHONPATH=" + shlex.quote(trial["PYTHONPATH"]) + " "
        print(prefix + shlex.join(command), flush=True)
        if args.run:
            if path is None:
                trial["MIDWINTER_PARTICLEGAN"] = GRAVITY_PIN
            else:
                trial["MIDWINTER_PARTICLEGAN"] = json.loads(
                    path.with_suffix(".json").read_text()
                )["particlegan"]
            subprocess.run(command, env=trial, cwd=ROOT, check=True)
            if path is None:
                continue
            same = (out / path.name).read_bytes() == path.read_bytes()
            print(
                path.stem,
                "identical" if same else "different bytes, check measures",
                flush=True,
            )


if __name__ == "__main__":
    main()
