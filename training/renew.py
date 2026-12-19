"""Repeat a library of adversarial games with a new ParticleGAN release.

Keep the old data streams, masks, widths and architectures by default. Each
fit starts from its recorded seed. No weight in the reference library is used
to initialize a game or provide a target. A worker can be interrupted between
fits. It verifies and skips complete games on the next run.
"""

import argparse
import gc
import hashlib
import json
import math
import tempfile
from pathlib import Path

import numpy as np
from pins import RELEASES
from reproduce import recipe

GROUPS = ("marks", "points", "motion", "crossings", "response")
FORMULATION = "unified_v21"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def library(baseline):
    for p in sorted((baseline / "models").glob("*.pgn")):
        m = json.loads(p.with_suffix(".json").read_text())
        if m["sha256"] != digest(p) or p.stem != m["name"]:
            raise ValueError(f"Check baseline {p}")
        group, _ = recipe(p.read_bytes()[:4], m)
        yield group, m
    for name, m in json.loads(
        (baseline / "models/letterpress/marks.json").read_text()
    ).items():
        if name != m["name"]:
            raise ValueError(f"Check baseline {name}")
        yield "marks", m


def schedule(args):
    games = {
        m["name"]: (group, m)
        for group, m in library(args.baseline)
        if group in args.groups
    }
    order = args.names or sorted(games)
    unknown = set(order) - games.keys()
    if unknown:
        raise ValueError(f"Unknown names in selection: {sorted(unknown)}")
    for name in dict.fromkeys(order):
        group, m = games[name]
        steps = args.steps or math.ceil(m["steps"] * args.factor / 100) * 100
        options = {"steps": steps, "formulation": args.recipe}
        if group in ("marks", "points"):
            options.update(
                warmup=m["warmup"],
                strata=m["strata"],
                sigma=m["prior_sigma"],
                tau=m["recipe_options"].get("rhbi_thermal_tau"),
                stream_seed=m["stream_seed"],
            )
            if args.tau is not None:
                options["tau"] = args.tau
            if group == "marks":
                options.update(
                    critic=args.critic or m.get("critic", "point"),
                    stroke_bias=m["stroke_bias"],
                    rim=m["rim"],
                )
        else:
            options.update(latent=args.latent or m["z_dim"])
            if group == "motion":
                options.update(
                    stratified=m.get("sampling") == "latin-hypercube",
                    seed=m.get("seed", 0),
                    bounded=m.get("activation") == "tanh",
                    features=args.critic or m["critic"],
                )
            else:
                options.update(pack=m["pack"])
                if args.style_critic:
                    options.update(style_critic=args.style_critic)
                if group == "crossings":
                    if args.path_pairs:
                        options["path_pairs"] = True
                    if args.route_blend:
                        options["route_blend"] = True
                    options.update(
                        seed=m["seed"],
                        temporal=m["temporal"],
                        scale=m.get("condition_scale", 1.0),
                        phase_critic=args.phase or m.get("phase_critic", False),
                        critic_view=args.critic_view or m.get("critic_view"),
                        coupling=args.coupling or m.get("coupling", False),
                        balance_rate=m.get("balance_rate", False),
                        interface=args.interface or m.get("interface", "joint"),
                    )
                else:
                    options.update(distance=m["distance"])
        yield group, name, options


def play(group, name, options, out, masks):
    options = options.copy()
    if group in ("marks", "points"):
        from train import train as fit

        if group == "marks":
            from letterpress import Mark

            options["subject"] = Mark(
                masks[name],
                json.loads(str(masks["metrics"])).get(name),
                **{k: options.pop(k) for k in ("stroke_bias", "rim", "critic")},
            )
    elif group == "motion":
        from dynamics import fit
    elif group == "crossings":
        from crossings import train as fit
    elif group == "response":
        from response import train as fit
    else:
        raise ValueError(group)
    fit(name=name, out=out, **options)


def receipt(root, group, name, options):
    """Check a closed fit before it can be skipped or moved between machines."""
    weights = root / f"{name}.pgn"
    record = root / f"{name}.json"
    report = json.loads(record.read_text())
    identity = RELEASES[options["formulation"]]
    if (
        report["sha256"] != digest(weights)
        or report["particlegan"] != identity
        or report["name"] != name
        or report["recipe"] != options["formulation"]
        or report["steps"] != options["steps"]
        or report["validation"][-1][0] != options["steps"]
        or report["selected"] not in dict(report["validation"])
    ):
        raise ValueError(f"Incomplete or stale export for {name} in {root}")
    return {
        "group": group,
        "options": options,
        "particlegan": identity,
        "report": digest(record),
        "sha256": report["sha256"],
    }


def verify(root, group, name, options):
    proof = json.loads((root / f"{name}.done").read_text())
    if receipt(root, group, name, options) != proof:
        raise ValueError(f"Changed fit or plan for {name} in {root}")
    return proof


def collect(sources, out, games, *, partial=False):
    """Combine disjoint batches. Never train here or choose between competing results."""
    pending = {}
    missing = []
    for group, name, options in games:
        if not name.isascii() or not name.isidentifier():
            raise ValueError(f"Unexpected model name {name!r}")
        copy = None
        stamp = None
        for folder in (out, *sources):
            if (folder / f"{name}.done").is_file():
                candidate = verify(folder, group, name, options)
                if stamp is not None and stamp != candidate:
                    raise ValueError(
                        f"Conflicting exports for {name} in {copy} and {folder}"
                    )
                if stamp is None:
                    copy, stamp = folder, candidate
        if stamp is None:
            missing.append(name)
        elif copy != out:
            pending[name] = (copy, group, options, stamp)
    if missing and not partial:
        raise ValueError("Missing completed games: " + ", ".join(missing))
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        stage = Path(tmp)
        for name, (folder, group, options, stamp) in pending.items():
            for ext in ("pgn", "json", "done"):
                filename = f"{name}.{ext}"
                target = out / filename
                block = (folder / filename).read_bytes()
                # A previous transfer may have ended before the receipt.
                if target.is_symlink() or (
                    target.exists() and target.read_bytes() != block
                ):
                    raise ValueError(f"Refusing to replace {target}")
                (stage / filename).write_bytes(block)
            if verify(stage, group, name, options) != stamp:
                raise ValueError(f"Source changed during transfer of {name}")
        for name in pending:
            # Publish the receipt last. An interrupted transfer never
            # turns a partial model into a completed one.
            for ext in ("pgn", "json", "done"):
                target = out / f"{name}.{ext}"
                try:
                    target.hardlink_to(stage / target.name)
                except FileExistsError:
                    if (
                        target.is_symlink()
                        or target.read_bytes() != (stage / target.name).read_bytes()
                    ):
                        raise ValueError(
                            f"Destination changed during transfer of {name}"
                        ) from None
    print(
        f"Copied {len(pending)}. Verified {len(games) - len(missing)} of {len(games)} games."
    )
    return missing


def run(args, games):
    import torch
    from train import release_for

    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    if release_for(args.recipe) != RELEASES[args.recipe]:
        raise ValueError("Unexpected ParticleGAN version")
    args.out.mkdir(exist_ok=True, parents=True)
    masks = np.load(args.masks) if any(g[0] == "marks" for g in games) else None
    failed = []
    for group, name, options in games:
        proof = args.out / f"{name}.done"
        if proof.exists():
            verify(args.out, group, name, options)
            print("Verified", name, flush=True)
            continue
        print("Starting", name, options, flush=True)
        try:
            play(group, name, options, args.out, masks)
        except ValueError as exc:
            failed.append(name)
            print("Rejected", name, str(exc), flush=True)
            continue
        stamp = receipt(args.out, group, name, options)
        tmp = proof.with_suffix(".tmp")
        tmp.write_text(json.dumps(stamp, sort_keys=True) + "\n")
        tmp.replace(proof)
        selected = json.loads(proof.with_suffix(".json").read_text())["selected"]
        print("Finished", name, selected, flush=True)
        gc.collect()
    if failed:
        raise RuntimeError(f"Rejected candidates: {failed}")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--baseline",
        type=Path,
        required=True,
        help="Reference checkout containing models/",
    )
    p.add_argument("--out", type=Path, required=True)
    p.add_argument(
        "--recipe",
        choices=tuple(RELEASES),
        default=FORMULATION,
        help="Use unified_v20 with the pinned 0.18.1 package for a matched control",
    )
    p.add_argument("--groups", nargs="+", choices=GROUPS, default=GROUPS)
    p.add_argument("--names", nargs="+")
    p.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    p.add_argument("--critic", help="Override the critic for marks or motion")
    p.add_argument(
        "--tau", type=float, help="Override ParticleGAN cooling for points or marks"
    )
    p.add_argument("--latent", type=int, choices=(6, 8))
    p.add_argument("--phase", action="store_true")
    p.add_argument("--critic-view")
    p.add_argument(
        "--style-critic",
        choices=(
            "intervals",
            "blank",
            "correlation",
            "proximity",
            "preference",
            "runoff",
            "order",
        ),
    )
    p.add_argument("--coupling", action="store_true")
    p.add_argument("--route-blend", action="store_true")
    p.add_argument("--path-pairs", action="store_true")
    p.add_argument("--interface", choices=("joint", "generator", "critic", "both"))
    p.add_argument("--shard", type=int, default=0)
    p.add_argument("--of", type=int, default=1)
    budget = p.add_mutually_exclusive_group()
    budget.add_argument("--steps", type=int)
    budget.add_argument("--factor", type=float, default=2)
    action = p.add_mutually_exclusive_group()
    action.add_argument("--list", action="store_true")
    action.add_argument(
        "--collect",
        nargs="+",
        type=Path,
        metavar="FOLDER",
        help="Verify and combine finished jobs without training",
    )
    p.add_argument(
        "--partial",
        action="store_true",
        help="Collect from workers that still have jobs in progress",
    )
    args = p.parse_args()
    if (
        not 0 <= args.shard < args.of
        or not 0 < args.factor < math.inf
        or (args.steps is not None and (args.steps < 100 or args.steps % 100))
    ):
        p.error("Check shard and training budget")
    if any(
        args.out.resolve().is_relative_to((root / "models").resolve())
        for root in (Path("."), args.baseline)
    ):
        p.error("Choose a separate candidate directory")
    if args.latent and {"marks", "points"}.intersection(args.groups):
        p.error("--latent needs motion, response or crossings")
    if (
        args.route_blend or args.style_critic in ("preference", "runoff", "order")
    ) and (set(args.groups) != {"crossings"} or args.names != ["segue"]):
        p.error("Use --groups crossings --names segue for route experiments")
    if args.critic and set(args.groups) not in ({"motion"}, {"marks"}):
        p.error("--critic needs a single motion or marks group")
    if (
        args.phase
        or args.interface
        or args.coupling
        or args.critic_view
        or args.path_pairs
    ) and set(args.groups) != {"crossings"}:
        p.error("Use --groups crossings to change the conditional critic")
    if args.style_critic and not set(args.groups).issubset({"crossings", "response"}):
        p.error("Choose crossings and/or response to change the style critic")
    if args.tau is not None and not set(args.groups).issubset({"marks", "points"}):
        p.error("--tau applies to points and marks only")
    if args.partial and not args.collect:
        p.error("--partial only applies to --collect")
    if args.collect and not all(root.is_dir() for root in args.collect):
        p.error("All source folders must exist")
    games = list(schedule(args))[args.shard :: args.of]
    print(
        len(games),
        "games",
        sum(opts["steps"] for _, _, opts in games),
        "steps",
        flush=True,
    )
    if args.list:
        for group, name, options in games:
            print(group, name, json.dumps(options, sort_keys=True))
        return
    if args.collect:
        collect(args.collect, args.out, games, partial=args.partial)
        return
    run(args, games)


if __name__ == "__main__":
    main()
