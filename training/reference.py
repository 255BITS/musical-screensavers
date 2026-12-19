"""Rebuild interacting training examples with the frozen Gravity performers.

Run from the repository root after generating the score and memory batches.
This keeps the opponent recordings used to train Overtones reproducible even
as the alphabet, the actors within a word and the transition paths change.
"""

import argparse
import hashlib
import json
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

GRAVITY = "dfa9f06cd99bcf68f16d7dbcf54f1e6794e23db7"
DATA = ("models", "src/transport/stamps.js", "src/transport/quills.js")
MANIFEST = Path(__file__).with_name("reference.json")
HEARING = MANIFEST.with_name("hearing.json")
# Just the augmented training tape changes. Validation and test must agree
# with the regular-clock experiment down to the last byte.
DELAYED = "b01a0d828b31a65030fea590c8f3d0583173c2515695bac1abaae5f10f7553bc"


def archive(baseline):
    """A separate local export of the public 1.12 models. Never check out over working files."""
    if baseline.exists():
        for relative in DATA:
            if not (baseline / relative).exists():
                raise ValueError(f"Incomplete Gravity library at {baseline}")
        return
    baseline.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=baseline.parent) as directory:
        root = Path(directory)
        path = root / "library.tar"
        subtree = root / "gravity"
        subprocess.run(
            ["git", "archive", "--format=tar", f"--output={path}", GRAVITY, *DATA],
            check=True,
        )
        with tarfile.open(path) as library:
            library.extractall(subtree, filter="data")
        subtree.rename(baseline)


def verify(build, source=MANIFEST, *, delivery=False):
    expected = json.loads(source.read_text())
    if delivery:
        if source != HEARING:
            raise ValueError("Delivery timing only applies to hearing")
        expected["felt-train.bin"] = DELAYED
    wrong = [
        name
        for name, digest in expected.items()
        if not (build / name).is_file()
        or hashlib.sha256((build / name).read_bytes()).hexdigest() != digest
    ]
    if wrong:
        hint = ""
        if source == HEARING:
            hint = ". Use the matching Hammer, delivery setting and Node 24.11.1"
        raise ValueError(f"Check {source.stem} inputs for " + ", ".join(wrong) + hint)
    print(len(expected), source.stem, "input matrices verified")


def hearing(out, hammer, recorded, *, delivery=False):
    # The three strings and Felt saw the very same trained Hammer.
    # Stage first so a stale meter file cannot clobber known good inputs.
    with tempfile.TemporaryDirectory(dir="build") as tmp:
        stage = Path(tmp)
        build = stage / "build"
        build.mkdir()
        for name in (
            "waltz",
            "night-drive",
            "crossings",
            "gravity",
            "lightwriting",
            "electric-reef",
            "afterimages",
        ):
            folder = (
                Path("build/recorded")
                if recorded and name != "waltz"
                else Path("build")
            )
            shutil.copyfile(folder / (name + ".json"), build / (name + ".json"))
        for script in ("attacks", "strikes", "felt"):
            flags = [str(hammer.resolve())] if script != "attacks" else []
            if delivery and script == "felt":
                flags.append("--delivery")
            subprocess.run(
                ["node", str(Path("training", script + ".mjs").resolve()), *flags],
                cwd=stage,
                check=True,
            )
        verify(build, HEARING, delivery=delivery)
        out.mkdir(parents=True, exist_ok=True)
        for filename in json.loads(HEARING.read_text()):
            shutil.copyfile(build / filename, out / filename)


def record(baseline, out):
    archive(baseline)
    with tempfile.TemporaryDirectory(dir="build") as tmp:
        stage = Path(tmp)
        for item in ("src", "training", "tools", "tests", "examples"):
            shutil.copytree(
                item, stage / item, ignore=shutil.ignore_patterns("__pycache__")
            )
        # The latest JS readers run against the intact previous alphabet,
        # paths, and PGN3s. Only the exit recorder uses the new proposal.
        shutil.copyfile("package.json", stage / "package.json")
        shutil.copytree(baseline / "models", stage / "models")
        for path in DATA[1:]:
            shutil.copyfile(baseline / path, stage / path)
        build = stage / "build"
        build.mkdir()
        for source in Path("build").glob("memory-*.bin"):
            shutil.copyfile(source, build / source.name)
        for command in (
            "reveals --restore",
            "contacts --pairs",
            "contacts",
            "contacts --loads",
            "grooves",
            "leaving",
        ):
            script, *flags = command.split()
            subprocess.run(
                ["node", f"training/{script}.mjs", *flags], cwd=stage, check=True
            )
        verify(build)
        out.mkdir(parents=True, exist_ok=True)
        for filename in json.loads(MANIFEST.read_text()):
            shutil.copyfile(build / filename, out / filename)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--baseline",
        type=Path,
        default=Path("build/gravity-library"),
        help="Existing 1.12 checkout or a new folder for its model archive",
    )
    p.add_argument("--out", type=Path, default=Path("build"))
    action = p.add_mutually_exclusive_group()
    action.add_argument(
        "--verify", action="store_true", help="Inspect the generated batches only"
    )
    action.add_argument(
        "--extract", action="store_true", help="Export only the frozen models"
    )
    p.add_argument(
        "--hearing",
        action="store_true",
        help="Regenerate attack, string and damping inputs",
    )
    p.add_argument(
        "--recorded",
        action="store_true",
        help="Use meter captures extracted with check-scores",
    )
    p.add_argument(
        "--delivery",
        action="store_true",
        help="Include additional training examples with packet and frame delays",
    )
    p.add_argument("--hammer", type=Path, default=Path("models"))
    args = p.parse_args()
    if args.hearing and args.extract or args.recorded and not args.hearing:
        p.error("Use --hearing with --recorded or --verify, separate from --extract")
    if args.delivery and not args.hearing:
        p.error("--delivery requires --hearing")
    if args.verify:
        verify(args.out, HEARING if args.hearing else MANIFEST, delivery=args.delivery)
    elif args.hearing:
        hearing(args.out, args.hammer, args.recorded, delivery=args.delivery)
    elif args.extract:
        archive(args.baseline)
    else:
        record(args.baseline, args.out)
