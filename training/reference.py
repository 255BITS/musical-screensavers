"""Rebuild interacting training examples with the frozen Gravity performers.

Run from the repository root with --all --frozen to use the original meters.
This keeps the opponent recordings used to train Overtones reproducible even
as the alphabet, the actors within a word and the transition paths change.
"""

import argparse
import gzip
import hashlib
import json
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

GRAVITY = "dfa9f06cd99bcf68f16d7dbcf54f1e6794e23db7"
DATA = (
    "models",
    "src/transport/stamps.js",
    "src/transport/quills.js",
    # The coverage tape fingerprints this code as well as its weights.
    "src/transitions/direction.js",
)
MANIFEST = Path(__file__).with_name("reference.json")
HEARING = MANIFEST.with_name("hearing.json")
FEATURES = MANIFEST.with_name("features.json")
READINGS = MANIFEST.with_name("meters.json.gz")
SCORES = (
    "waltz",
    "night-drive",
    "crossings",
    "gravity",
    "lightwriting",
    "electric-reef",
    "afterimages",
)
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
        if source in (FEATURES, MANIFEST, HEARING):
            hint += ". Try --all --frozen with the original score readings"
        raise ValueError(f"Check {source.stem} inputs for " + ", ".join(wrong) + hint)
    print(len(expected), source.stem, "input matrices verified")


def scores(build, recorded):
    if recorded == "frozen":
        # The same PCM can differ by one meter unit across FFTW builds.
        # Reuse the original 18-channel readings without changing the
        # soundtrack or any live data in the user's build directory.
        payload = gzip.decompress(READINGS.read_bytes())
        if hashlib.sha256(payload).hexdigest() != (
            "693e53fedf3767f11afe323845fc1a0e0c81ea05571a0409d48247e828bb5d1d"
        ):
            raise ValueError("Unexpected score recordings")
        rows = json.loads(payload)
        for name in SCORES:
            (build / (name + ".json")).write_text(
                json.dumps(rows[name], separators=(",", ":"))
            )
        return
    for name in SCORES:
        folder = (
            Path("build/recorded")
            if recorded == "player" and name != "waltz"
            else Path("build")
        )
        shutil.copyfile(folder / (name + ".json"), build / (name + ".json"))


def features(stage, recorded):
    """Make all three feature families together from the same meter captures."""
    scores(stage / "build", recorded)
    for command in ("phrases --reef", "memory --afterimages --lightwriting"):
        script, *flags = command.split()
        subprocess.run(
            ["node", f"training/{script}.mjs", *flags], cwd=stage, check=True
        )
    if (stage / "training/phrases.json").read_bytes() != Path(
        "training/phrases.json"
    ).read_bytes():
        raise ValueError("Check the fixed musical phrases")
    verify(stage / "build", FEATURES)


def hearing(out, hammer, recorded, *, delivery=False):
    # The three strings and Felt saw the very same trained Hammer.
    # Stage first so a stale meter file cannot clobber known good inputs.
    Path("build").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir="build") as tmp:
        stage = Path(tmp)
        build = stage / "build"
        build.mkdir()
        scores(build, recorded)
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


def record(baseline, out, *, hammer=None, recorded=False, delivery=False):
    archive(baseline)
    Path("build").mkdir(exist_ok=True)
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
        if hammer is None:
            for source in Path("build").glob("memory-*.bin"):
                shutil.copyfile(source, build / source.name)
        else:
            features(stage, recorded)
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
        manifests = [MANIFEST]
        if hammer is not None:
            # Publish nothing until all 111 matrices have passed.
            hearing(build, hammer, recorded, delivery=delivery)
            manifests.extend((FEATURES, HEARING))
        out.mkdir(parents=True, exist_ok=True)
        for source in manifests:
            for filename in json.loads(source.read_text()):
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
    batches = p.add_mutually_exclusive_group()
    batches.add_argument(
        "--all",
        action="store_true",
        help="Rebuild all three sets of training matrices from seven scores",
    )
    batches.add_argument(
        "--hearing",
        action="store_true",
        help="Regenerate attack, string and damping inputs",
    )
    meters = p.add_mutually_exclusive_group()
    meters.add_argument(
        "--frozen",
        dest="recorded",
        action="store_const",
        const="frozen",
        help="Use the original meter readings for all seven pieces",
    )
    meters.add_argument(
        "--recorded",
        action="store_const",
        const="player",
        help="Use meter captures extracted with check-scores",
    )
    p.add_argument(
        "--delivery",
        action="store_true",
        help="Include additional training examples with packet and frame delays",
    )
    p.add_argument("--hammer", type=Path, default=Path("models"))
    args = p.parse_args()
    if args.extract and (args.hearing or args.all):
        p.error("Use --extract by itself")
    if (args.delivery or args.recorded) and not (args.hearing or args.all):
        p.error("Meter and delivery flags require --hearing or --all")
    if args.verify:
        if args.all:
            verify(args.out, FEATURES)
        if not args.hearing:
            verify(args.out)
        if args.hearing or args.all:
            verify(args.out, HEARING, delivery=args.delivery)
    elif args.all:
        record(
            args.baseline,
            args.out,
            hammer=args.hammer,
            recorded=args.recorded,
            delivery=args.delivery,
        )
    elif args.hearing:
        hearing(args.out, args.hammer, args.recorded, delivery=args.delivery)
    elif args.extract:
        archive(args.baseline)
    else:
        record(args.baseline, args.out)
