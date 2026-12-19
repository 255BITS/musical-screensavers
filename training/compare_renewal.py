"""Select intact generators for Overtones and record every comparison.

The 1.12 library is immutable input. A candidate must improve validation,
with family-specific guards for spacing, motion and missing strokes. Test
scores never rank fits. A selected crossing or mark that fails the fixed
player checks reverts directly to the previous release.
"""

import argparse
import hashlib
import json
import shutil
from functools import cache
from pathlib import Path

import numpy as np
import torch
from audit_arrangements import LISTENERS, performance
from audit_crossings import probe, validation
from audition import load
from compare_gallery import read
from crossings import rank
from curves import measure
from ink_audit import score_mark
from letterpress import check_export, open_book, quality, validate
from letterpress import measure as print_mark
from measure import load_generator
from outline import distances
from pins import RELEASES
from renew import GROUPS, library
from response import Probe as ListeningProbe
from response import rank as listening_rank
from style_audit import audit as audit_styles
from train import wire


@cache
def excerpt():
    return performance(Path("build/sound-valid.bin"))


def summary(meta):
    return dict(
        sha256=meta["sha256"],
        recipe=meta["recipe"],
        steps=meta["steps"],
        selected=meta["selected"],
        valid=validation(meta),
        test=meta["holdout_w1"][1],
        **{
            k: meta[k]
            for k in (
                "z_dim",
                "critic",
                "activation",
                "distance",
                "phase_critic",
                "critic_view",
                "style_critic",
                "board_critic",
                "route_blend",
                "path_pairs",
                "coupling",
                "balance_rate",
                "interface",
                "temporal",
                "pack",
                "seed",
                "condition_scale",
                "sampling",
            )
            if k in meta and meta[k] != "stratified"
        },
    )


def mark_metrics(meta):
    row = {
        "score": quality(meta)[0],
        "coverage": meta["coverage"],
        "printed": meta["print_coverage"],
        "precision": meta["precision"],
    }
    if "ink" in meta:
        row["stroke"] = meta["ink"]["32"]["weakest"]
    return row


def point_metrics(folder, name, meta):
    points, _ = load_generator(folder, name)
    if len(np.unique(points, axis=0)) != meta["count"]:
        raise ValueError(f"Coincident particles for {name}")
    path = wire(name)
    if path is None:
        return {"score": validation(meta)}
    off, gaps = distances(points, path[0].numpy())
    precision = float((off <= 0.036).mean())
    coverage = float((gaps <= 0.036).mean())
    return {
        "score": validation(meta) + 0.1 * (2 - precision - coverage),
        "precision": precision,
        "coverage": coverage,
    }


def field_metrics(folder, name, meta):
    m = read(folder, name, critic=meta["critic"])
    if name in LISTENERS:
        m = m.listen(name, excerpt())
    details = {"score": m.score, "rank": m.rank, "gap": m.gap, "spacing": m.spacing}
    if m.response is not None:
        details.update(
            zip(("alignment", "center_error", "spread_error"), m.response, strict=True)
        )
    return details


@torch.no_grad()
def motion_metrics(folder, name, meta):
    # Evaluate variation across an entire prior at fixed validation cues.
    # Changing the song is not a substitute for variation in style.
    hearing = audit_styles(folder, name, "valid")
    styles = {
        "spacing": hearing["spacing"],
        "gap": hearing["gap"],
        "min_spacing": hearing["smallest_spacing"],
        "min_radius": hearing["smallest_radius"],
    }
    if meta["sampling"] == "measured-audio":
        net, prior, _ = load(folder, name)
        metrics = ListeningProbe(name, "valid").test(net, prior)
        if not np.isclose(listening_rank(metrics), validation(meta), atol=2e-5):
            raise ValueError(f"Changed validation for {name}")
        fixed = net(torch.cat((prior, torch.zeros((len(prior), 16))), 1))
        return {
            "score": validation(meta),
            "unique": min(hearing["unique"], len(torch.unique(fixed, dim=0))),
            **styles,
            "test_score": listening_rank(meta["holdout"]),
        }
    _, v = measure(folder, name, ("valid",))
    return {
        "score": validation(meta),
        "unique": min(hearing["unique"], v["unique"]),
        **styles,
        "effective_rank": v["mean_rank"],
        "variation": v["variation"],
        "speed_ratio": v["speed_ratio"],
        "test_score": rank(meta["holdout"]),
    }


def inspect(group, folder, name, meta):
    if meta["name"] != name or RELEASES.get(meta["recipe"]) != meta["particlegan"]:
        raise ValueError(f"Unexpected training record for {name}")
    if group == "marks":
        measurements = mark_metrics(meta)
    elif group == "points":
        measurements = point_metrics(folder, name, meta)
    elif group == "motion":
        measurements = field_metrics(folder, name, meta)
    else:
        measurements = motion_metrics(folder, name, meta)
    return {
        k: round(float(v), 9) if isinstance(v, (float, np.floating)) else v
        for k, v in (summary(meta) | measurements).items()
    }


def extended_styles(report, name, meta):
    """Check the provenance of a larger, separately computed validation pass."""
    if report.get("split") != "valid" or report.get("cues") != 256:
        raise ValueError("Need a 256-cue validation report")
    sample = report["fits"].get(name, {})
    if (
        sample.get("sha256") != meta["sha256"]
        or sample.get("scale") != meta.get("condition_scale", 1)
        or sample.get("count") != meta["count"]
        or not 0 < sample.get("active", 0) <= report["cues"]
    ):
        raise ValueError(f"Different generator or missing readings for {name}")
    record = {
        "cues": report["cues"],
        "active": sample["active"],
        "unique": sample["unique"],
        "spacing": sample["spacing"],
        "gap": sample["gap"],
        "min_spacing": sample["smallest_spacing"],
        "min_radius": sample["smallest_radius"],
    }
    if not all(np.isfinite(v) and v >= 0 for v in record.values()):
        raise ValueError(f"Invalid style report for {name}")
    return record


def style_check(base, row):
    # A broad response can still hide just a few repeated gestures.
    if not abs(row["spacing"] - 1) <= abs(base["spacing"] - 1) + 0.04:
        return "The local spacing of styles moved too far from the reference."
    if not row["gap"] <= 1.04 * base["gap"]:
        return "Gaps between gestures grew by more than 4%."
    if not row["min_spacing"] >= 0.75 * base["min_spacing"]:
        return "The closest group of styles became too crowded."
    if not row["min_radius"] >= 0.75 * base["min_radius"]:
        return "A cue lost too much of its range of motion."


def route_check(base, row):
    # Scores are real values but the player takes just one transition.
    # Require improvement with and without the recent-history veto.
    for key, where in (
        ("first", "on the first choice"),
        ("alternate", "with three choices excluded"),
    ):
        a, b = base["playback"][key], row["playback"][key]
        if not b["total_variation"] < a["total_variation"]:
            return f"The distribution of transitions did not improve {where}."
        if not b["effective_choices"] >= a["effective_choices"]:
            return f"Transition variety fell {where}."


def rejection(group, base, row):
    """First failed check in the same order as player selection. No test scores."""
    if not row["score"] < base["score"]:
        return "The selection score did not improve."
    if group == "marks":
        # Control both the relative loss and any defect beyond a
        # factor of two. A small win cannot remove an entire accent.
        if not row["valid"] <= base["valid"] * 1.12:
            return "Validation error rose by more than 12%."
        if not row["gap"] <= min(1.04 * base["gap"], max(base["gap"], 2)):
            return "The lettering developed wider gaps."
        if not row["spacing"] >= max(
            0.85 * min(base["spacing"], 1), min(base["spacing"], 0.5)
        ):
            return "The particles crowded together inside strokes."
        return
    if not row["valid"] < base["valid"]:
        return "The validation error did not improve."
    if group == "motion":
        if not row["rank"] < base["rank"]:
            return "The score for motion and coverage did not improve."
        if not abs(row["spacing"] - 1) < abs(base["spacing"] - 1):
            return "The spacing came no closer to the reference."
        if not row["gap"] <= 1.02 * base["gap"]:
            return "Gaps in the motion grew by more than 2%."
        if not row.get("alignment", 1) >= base.get("alignment", 1) - 0.01:
            return "The response lost too much alignment with the music."
        return
    if group == "points":
        for k, label in (("coverage", "Outline coverage"), ("precision", "Precision")):
            if not row.get(k, 1) >= base.get(k, 1) - 0.01:
                return label + " fell by more than one percentage point."
        return
    failure = style_check(base, row)
    if failure:
        return failure
    count = 384 if group == "crossings" else 1536
    if "extended" in base or "extended" in row:
        trial = row["extended"]
        reference = base["extended"]
        if trial["active"] != reference["active"] or trial["unique"] != count:
            return "The extended replay lost distinct styles or cues."
        failure = style_check(reference, trial)
        if failure:
            return "Across 256 cues, " + failure[0].lower() + failure[1:]
    if row["unique"] != count:
        return "Two or more styles produced the same output."
    if group == "crossings":
        if not row["effective_rank"] >= 0.85 * base["effective_rank"]:
            return "The motion lost independent directions."
        if not abs(row["variation"] - 1) <= 0.15:
            return "Variation differed from the reference by more than 15%."
        if row["temporal"] and not abs(row["speed_ratio"] - 1) <= 0.16:
            return "Speed differed from the reference by more than 16%."
        if "playback" in base or "playback" in row:
            return route_check(base, row)


def improves(group, base, row):
    return rejection(group, base, row) is None


def select(group, fits):
    base = fits["gravity"]
    if len(fits) == 1:
        return "gravity"

    def order(key):
        row = fits[key]
        defect = 1
        if group == "marks":
            # Prefer restoring the missing width if several fits pass
            # every existing print and validation test. Inside the
            # factor-of-two boundary only the usual print score matters.
            defect = max(1, row["gap"] / 2, 0.5 / max(row["spacing"], 1e-9))
        return defect, row["score"], row["steps"], key

    return min(
        (
            key
            for key, row in fits.items()
            if key == "gravity" or improves(group, base, row)
        ),
        key=order,
    )


def check_motion_export(meta):
    """Apply the fixed player limits in tests/models.test.mjs after selection."""
    h = meta["holdout"]
    if not (
        h["aligned"] > 0.58
        and h["center_alignment"] > 0.77
        and abs(h["shuffled"]) < 0.05
    ):
        raise ValueError("The exported motion lost its alignment with the cue.")
    if not h["spread_error"] < 0.12:
        raise ValueError(
            f"Spread error reached {h['spread_error']:.5f} on the export test. "
            "It must stay below 0.12."
        )
    if not (h["center_error"] < 0.13 and abs(h["variation"] - 1) < 0.15):
        raise ValueError("The centre or variation failed the motion export test.")
    if meta.get("temporal") and not (
        h["velocity_error"] < 0.56 and abs(h["speed_ratio"] - 1) < 0.16
    ):
        raise ValueError("The speed or velocity failed the motion export test.")


def export_choice(group, winner, base, choice, layout=None):
    """Veto an unsafe export once. Never use a test result to rank challengers."""
    if group not in ("marks", "crossings"):
        return winner, {}

    def check(meta):
        if group == "crossings":
            check_motion_export(meta)
        else:
            check_export(meta["name"], meta, layout)

    try:
        check(choice)
    except ValueError as exc:
        if winner == "gravity":
            raise
        check(base)
        return "gravity", {"failed_export": winner, "export_issue": str(exc)}
    return winner, {}


def compare(args):
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    reference = args.baseline / "models"
    masks = np.load(args.masks) if "marks" in args.groups else None
    if masks is not None:
        ink = json.loads(args.ink_report.read_text()) if args.ink_report else None
        originals, _ = open_book(masks, args.baseline)
        layout = json.loads(str(masks["metrics"]))
    challengers = {path.name: path for path in args.candidates}
    if "gravity" in challengers or len(challengers) != len(args.candidates):
        raise ValueError("Candidates must have distinct directory names")
    if args.out:
        for folder in [*args.candidates, reference, Path("models")]:
            if args.out.resolve().is_relative_to(folder.resolve()):
                raise ValueError("Choose an independent staging folder")
    rows = {}
    extra = {}
    for group, base in library(args.baseline):
        name = base["name"]
        if group not in args.groups or (args.names and name not in args.names):
            continue
        if group == "marks":
            base = print_mark(base, originals[name], masks[name])
        fits = {"gravity": inspect(group, reference, name, base)}
        sources = {"gravity": (reference, base)}
        for label, folder in challengers.items():
            p = folder / (name + ".json")
            if not p.is_file():
                continue
            m = (
                validate(p, masks[name])
                if group == "marks"
                else json.loads(p.read_text())
            )
            if (
                m["recipe"] != "unified_v21"
                or m["sha256"]
                != hashlib.sha256(p.with_suffix(".pgn").read_bytes()).hexdigest()
                or m["steps"] != m["validation"][-1][0]
                or m["count"] != base["count"]
            ):
                raise ValueError(f"Stale candidate {p}")
            fits[label] = inspect(group, folder, name, m)
            sources[label] = (folder, m)
        if group == "marks":
            raw = {
                label: originals[name]
                if label == "gravity"
                else (directory / f"{name}.pgn").read_bytes()
                for label, (directory, _) in sources.items()
            }
            details = score_mark(
                name,
                masks[name],
                raw,
                {k: m for k, (_, m) in sources.items()},
                cached=ink,
            )
            for label, report in fits.items():
                for field in ("gap", "offset", "spacing"):
                    report[field] = details[label][field]
        if args.style_reports and group in {"crossings", "response"}:
            for label, (_, meta) in sources.items():
                if label not in extra:
                    path = args.style_reports / (label + ".json")
                    extra[label] = json.loads(path.read_text())
                fits[label]["extended"] = extended_styles(extra[label], name, meta)
        if name == "segue" and len(sources) > 1:
            from audit_choices import study

            choices = study([folder for folder, _ in sources.values()], "valid")
            for label, (folder, _) in sources.items():
                fits[label]["playback"] = choices[str(folder)]
        for label, record in fits.items():
            if label != "gravity":
                failure = rejection(group, fits["gravity"], record)
                if failure:
                    record["rejected"] = failure
        winner = select(group, fits)
        choice = sources[winner][1]
        winner, gate = export_choice(
            group, winner, base, choice, layout.get(name) if group == "marks" else None
        )
        if args.out:
            stage = args.out / ("marks" if group == "marks" else "models")
            stage.mkdir(parents=True, exist_ok=True)
            src, meta = sources[winner]
            path = stage / name
            if winner == "gravity" and group == "marks":
                path.with_suffix(".pgn").write_bytes(originals[name])
                path.with_suffix(".json").write_text(json.dumps(meta) + "\n")
            else:
                for ext in (".pgn", ".json"):
                    shutil.copyfile(src / (name + ext), path.with_suffix(ext))
            if (
                hashlib.sha256(path.with_suffix(".pgn").read_bytes()).hexdigest()
                != meta["sha256"]
            ):
                raise ValueError(f"Corrupted weights for {name}")
        rows[name] = {"group": group, "winner": winner, "fits": fits, **gate}
        print(
            group,
            name,
            winner,
            *[f"{k}={r['score']:.7f}" for k, r in fits.items()],
            flush=True,
        )
        probe.cache_clear()
    if args.names and set(rows) != set(args.names):
        raise ValueError(f"Missing names: {set(args.names) - set(rows)}")
    lines = [
        f'  "{key}": ' + json.dumps(rows[key], separators=(",", ":"), allow_nan=False)
        for key in sorted(rows)
    ]
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text("{\n" + ",\n".join(lines) + "\n}\n")
    print(
        sum(v["winner"] != "gravity" for v in rows.values()), "replaced of", len(rows)
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--candidates", nargs="*", type=Path, default=[])
    parser.add_argument("--groups", nargs="+", choices=GROUPS, default=GROUPS)
    parser.add_argument("--names", nargs="+")
    parser.add_argument(
        "--out", type=Path, help="Stage whole winners outside the release"
    )
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    parser.add_argument(
        "--ink-report",
        type=Path,
        help="Reuse matching four-draw validation measurements from ink_audit.py",
    )
    parser.add_argument(
        "--style-reports",
        type=Path,
        help="Also require 256-cue validation from style_audit.py. Supply a directory containing gravity.json and a report per candidate folder.",
    )
    compare(parser.parse_args())
