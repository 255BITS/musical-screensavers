"""Bake unmodified PGN1 generators and the 48-cell audit masks for the ink study."""

import argparse
import base64
import hashlib
import json
import re
import shlex
import sys
from pathlib import Path

import numpy as np
import torch
from ink_audit import score_mark
from inktrace import bars
from letterpress import RELEASES, measure, open_book, replay, screen_angles, stroke_grid

MARKS = {
    "roman61": ("=", "Equals"),
    "roman37": ("%", "Percent"),
    "brush": ("", "Brush"),
    "roman176": ("°", "Degree"),
    "roman105": ("i", "Lowercase i"),
    "roman8230": ("…", "Ellipsis"),
    "roman65": ("A", "Capital A"),
    "grotesk107": ("k", "Lowercase k"),
}
MODES = ("screen", "transverse", "null8", "hatch", "renew", "gravity")
FINE = {
    "roman92": ("\\", "Backslash"),
    "roman215": ("×", "Multiply"),
    "roman47": ("/", "Slash"),
    "roman43": ("+", "Plus"),
    "roman94": ("^", "Caret"),
    "roman60": ("<", "Less than"),
    "roman62": (">", "Greater than"),
}
RELIEF = ("relief", "plain-relief", "blank-relief")
STRIPS = ("section", "blank-section")
VOTES = ("balance", "local-balance")
TRACES = ("relief", "balance", "local-balance", "transverse")
CUBES = ("cubic", "plain-cubic")
ALL = MARKS | FINE | {"roman247": ("÷", "Divide")}


def studies(name):
    if name == "roman247":
        return (*CUBES, "renew", "gravity")
    if name in FINE:
        votes = VOTES if name == "roman92" else ()
        third = CUBES if name == "roman94" else ()
        return (*RELIEF, "deep-relief", *votes, *third, "renew", "gravity")
    modes = MODES
    if name in {"roman61", "roman176"}:
        modes += RELIEF
    if name in {"roman61", "roman176", "roman37"}:
        modes += STRIPS + VOTES
    return modes


def plan(root, masks, baseline, names, modes=None):
    """Print one independent game list per critic, keeping rejection evidence."""
    jobs = {}
    for name in names:
        for mode in modes or studies(name):
            if mode != "gravity":
                jobs.setdefault(mode, []).append(name)
    for mode, marks in jobs.items():
        folder = root / mode
        command = [
            sys.executable,
            "-B",
            "training/renew.py",
            "--baseline",
            baseline,
            "--masks",
            masks,
            "--groups",
            "marks",
            "--out",
            folder,
            "--names",
            *marks,
        ]
        if mode == "deep-relief":
            command.extend(("--critic", "relief", "--factor", "4"))
        elif mode != "renew":
            command.extend(("--critic", mode))
        yield (
            shlex.join(["mkdir", "-p", "--", str(folder)])
            + " && "
            + shlex.join(map(str, command))
            + " >"
            + shlex.quote(str(folder / "training.log"))
            + " 2>&1"
        )


def encode(raw):
    return base64.b64encode(raw).decode("ascii")


def rejected(log, name):
    """Report a missing export only when the actual run documented its failure."""
    transcript = log.read_text() if log.exists() else ""
    scores = re.findall(
        rf"^{re.escape(name)} independent W1 (\[[^\n]+\])$", transcript, re.MULTILINE
    )
    if (
        len(scores) == 1
        and f"Rejected {name} insufficient coverage for {name}\n" in transcript
    ):
        test = json.loads(scores[0])[1]
        if test > 0.022:
            return test
    raise FileNotFoundError(
        f"Need weights or one rejection log for {name} in {log.parent}"
    )


def samples(root, masks, baseline, names, modes, cached=None):
    original, reports = open_book(masks, baseline)
    for name in names:
        mark, label = ALL[name]
        ink = masks[name]
        first = reports[name]
        views = {}
        common = None
        weights = {"gravity": original[name]}
        records = {"gravity": first}
        for mode in modes or studies(name):
            if mode == "gravity":
                metadata = first.copy()
                raw = original[name]
            else:
                stem = root / mode / name
                if not stem.with_suffix(".json").exists():
                    views[mode] = {
                        "rejected": rejected(stem.parent / "training.log", name)
                    }
                    continue
                metadata = json.loads(stem.with_suffix(".json").read_text())
                raw = stem.with_suffix(".pgn").read_bytes()
                expected = first.get("critic", "point") if mode == "renew" else mode
                budget = 2 * first["steps"]
                if mode == "deep-relief":
                    expected = "relief"
                    budget *= 2
                    if "relief" in records:
                        # These are fresh fits with two schedule horizons.
                        # The shorter run starts decaying its LR first.
                        short = records["relief"]
                        onset = (
                            short["steps"] * short["recipe_options"]["lr_anneal_start"]
                        )
                        prefix = [row for row in short["validation"] if row[0] <= onset]
                        if (
                            not prefix
                            or metadata["validation"][: len(prefix)] != prefix
                        ):
                            raise ValueError(f"Unexpected history for {name}")
                settings = tuple(
                    metadata[key]
                    for key in (
                        "strata",
                        "stream_seed",
                        "stroke_bias",
                        "rim",
                        "batch",
                        "prior_sigma",
                        "warmup",
                        "recipe_options",
                    )
                )
                if common is None:
                    common = settings
                if (
                    metadata["recipe"] != "unified_v21"
                    or metadata["steps"] != budget
                    or metadata["steps"] != metadata["validation"][-1][0]
                    or metadata.get("critic", "point") != expected
                    or settings != common
                ):
                    raise ValueError(f"Unmatched control {name} {mode}")
            if (
                metadata["name"] != name
                or metadata["particlegan"] != RELEASES[metadata["recipe"]]
                or metadata["layout"] != first["layout"]
                or metadata["count"] != 2048
                or metadata["hidden"] != 32
            ):
                raise ValueError(f"Wrong reference {name} {mode}")
            d = measure(metadata, raw, ink)
            weights[mode] = raw
            records[mode] = metadata
            views[mode] = {
                "weights": encode(raw),
                "critic": d.get("critic", "point"),
                "steps": d["steps"],
                "selected": d["selected"],
                "valid": dict(d["validation"])[d["selected"]],
                "test": d["holdout_w1"][-1],
                "coverage": d["coverage"],
                "precision": d["precision"],
                "printed": d["print_coverage"],
                "distinct": d["distinct"],
                "digest": d["sha256"],
            }
        check = score_mark(name, ink, weights, records, cached=cached)
        for key, view in views.items():
            if key in check:
                view["gap"] = check[key]["gap"]
                view["spacing"] = check[key]["spacing"]
        yield {
            "fine": name in FINE or name == "roman247",
            "id": name,
            "symbol": mark,
            "name": label,
            "mask": encode(np.packbits(stroke_grid(ink)).tobytes()),
            "shape": list(ink.shape),
            "layout": np.float32(first["layout"][-2:]).tolist()
            if first["layout"]
            else None,
            "waves": np.rint(screen_angles(ink) * 1.7 / (2 * np.pi))
            .astype(int)
            .tolist(),
            "views": views,
        }


def best_frame(frames):
    return min(
        (f for f in frames if f["extent"] < 1.35),
        key=lambda f: (f["score"], f["step"]),
    )


def recording(folder, ink, mode, seed):
    """Check the training recorder independently, including any rejected run."""
    record = json.loads((folder / mode / "trace.json").read_text())
    frames = record["frames"]
    digest = hashlib.sha256(ink.tobytes() + str(ink.shape).encode()).hexdigest()
    if (
        record["mode"] != mode
        or record["name"] != "roman61"
        or record["recipe"] != "unified_v21"
        or record["particlegan"] != RELEASES["unified_v21"]
        or record["mask"] != digest
        or record["steps"] != 7600
        or record.get("stream_seed", 1729) != seed
        or [frame["step"] for frame in frames] != list(range(100, 7601, 100))
    ):
        raise ValueError(f"Missing or mismatched training samples in {folder / mode}")
    raw = {}
    for frame in frames:
        data = (folder / mode / f"{frame['step']}.pgn").read_bytes()
        if len(data) != 21264 or hashlib.sha256(data).hexdigest() != frame["sha256"]:
            raise ValueError("Changed trace weights")
        info = bars(ink, replay(data))
        for key in ("top", "bottom", "outside", "distinct"):
            if abs(info[key] - frame[key]) > 1:
                raise ValueError(f"Changed bar count for {mode} at {frame['step']}")
        if info["edges"] != frame["edges"]:
            raise ValueError("Changed bar boundaries")
        if seed == 1729:
            raw[frame["step"]] = encode(data)
    return {
        "frames": frames,
        "selected": best_frame(frames)["step"],
        "weights": raw,
        "torch": record["torch"],
        "device": record["device"],
    }


def trace(folder, ink, mode, reference, log):
    record = recording(folder, ink, mode, 1729)
    frames = record["frames"]
    if record["device"] == "cpu":
        if "weights" in reference:
            if (
                frames[reference["selected"] // 100 - 1]["sha256"]
                != reference["digest"]
            ):
                raise ValueError("Recorded weights differ from the selected CPU fit")
            history = json.loads((log.parent / "roman61.json").read_text())[
                "validation"
            ]
            if history != [[f["step"], f["score"]] for f in frames]:
                raise ValueError("Recorded validation history changed")
        else:
            # No ordinary export exists. Every progress line printed by
            # the rejected fit must agree with this independent replay.
            rows = [
                (int(step), float(value))
                for step, value in re.findall(
                    r"^roman61 gan (\d+) ([0-9.]+) max ", log.read_text(), re.MULTILINE
                )
            ]
            if [step for step, _ in rows] != list(range(400, 7601, 400)) or any(
                abs(frames[step // 100 - 1]["score"] - score) > 5.6e-7
                for step, score in rows
            ):
                raise ValueError("Rejected run did not replay")
    return record


def distribution(control, ink, extra):
    """Hold the initializations fixed. Only the stream of real grains varies."""

    def series(record):
        if record["device"] != "cpu" or record["torch"] != control["relief"]["torch"]:
            raise ValueError("Use a consistent CPU build for the repeated trials")
        frames = record["frames"]
        if not all(np.isfinite([f["score"], f["extent"]]).all() for f in frames):
            raise ValueError("Non-finite trial")
        selected = best_frame(frames)
        return {
            "selected": selected["step"],
            "valid": selected["score"],
            "strip": [min(f["top"], f["bottom"]) for f in frames],
        }

    result = {1729: {mode: series(control[mode]) for mode in TRACES}}
    for folder in extra:
        seed = int(folder.name)
        if seed in result:
            raise ValueError("Repeated ink stream")
        result[seed] = {
            mode: series(recording(folder, ink, mode, seed)) for mode in TRACES
        }
    return result


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("root", type=Path)
    p.add_argument("--plan", action="store_true", help="Print training commands only")
    p.add_argument("--baseline", type=Path)
    p.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    p.add_argument("--out", type=Path, default=Path("build/inkstudy.json"))
    p.add_argument("--names", nargs="+", default=list(ALL), choices=ALL)
    p.add_argument("--ink-report", type=Path)
    p.add_argument("--replays", type=Path, nargs="+", default=[])
    p.add_argument("--streams", type=Path, nargs="*")
    p.add_argument(
        "--modes",
        nargs="+",
        choices=MODES + RELIEF + STRIPS + VOTES + CUBES + ("deep-relief",),
    )
    args = p.parse_args()
    if args.plan:
        for command in plan(
            args.root,
            args.masks,
            args.baseline or args.root / "v112",
            args.names,
            args.modes,
        ):
            print(command)
        raise SystemExit(0)
    if args.replays and (
        "roman61" not in args.names
        or (args.modes and not set(TRACES).issubset(args.modes))
    ):
        p.error("The replay needs roman61 and all four recorded training views")
    if args.streams is not None and not args.replays:
        p.error("Pass the original CPU recording with --replays")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    with np.load(args.masks) as masks:
        data = list(
            samples(
                args.root,
                masks,
                args.baseline or args.root / "v112",
                args.names,
                args.modes,
                json.loads(args.ink_report.read_text()) if args.ink_report else None,
            )
        )
        if args.replays:
            target = next(x for x in data if x["id"] == "roman61")
            studies_by_device = {}
            for location in args.replays:
                for mode in TRACES:
                    if not (location / mode / "trace.json").exists():
                        continue
                    result = trace(
                        location,
                        masks["roman61"],
                        mode,
                        target["views"][mode],
                        args.root / mode / "training.log",
                    )
                    device = result["device"].split(":")[0]
                    runs = studies_by_device.setdefault(device, {})
                    if mode in runs:
                        raise ValueError(f"Duplicate recording for {mode} on {device}")
                    runs[mode] = result
            if not studies_by_device or any(
                set(s) != set(TRACES) for s in studies_by_device.values()
            ):
                raise ValueError("Supply all four training views per device")
            # Keep the timeline in sync. Each panel can jump to its
            # own validation pick and show the other run at that step.
            recordings = [r for d in studies_by_device.values() for r in d.values()]
            stages = {100, *range(400, 7601, 400), *(r["selected"] for r in recordings)}
            for run in recordings:
                run["weights"] = {k: run["weights"][k] for k in sorted(stages)}
            target["replays"] = list(studies_by_device.values())
            if args.streams is not None:
                if "cpu" not in studies_by_device:
                    p.error("The additional streams need a matching CPU recording")
                target["streams"] = distribution(
                    studies_by_device["cpu"], masks["roman61"], args.streams
                )
    args.out.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
