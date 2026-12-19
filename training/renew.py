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
from pathlib import Path

import numpy as np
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
        options = {"steps": steps, "formulation": FORMULATION}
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


def run(args, games):
    import torch
    from train import release_for

    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    release = release_for(FORMULATION)
    args.out.mkdir(exist_ok=True, parents=True)
    masks = np.load(args.masks) if any(g[0] == "marks" for g in games) else None
    failed = []
    for group, name, options in games:
        proof = args.out / f"{name}.done"
        record = args.out / f"{name}.json"
        weights = args.out / f"{name}.pgn"
        plan = {"options": options, "group": group, "particlegan": release}
        if proof.exists():
            if json.loads(proof.read_text()) != dict(
                plan, report=digest(record), sha256=digest(weights)
            ):
                raise ValueError(
                    f"Changed fit or plan for {name}. Use a new output directory"
                )
            print("Verified", name, flush=True)
            continue
        print("Starting", name, options, flush=True)
        try:
            play(group, name, options, args.out, masks)
        except ValueError as exc:
            failed.append(name)
            print("Rejected", name, str(exc), flush=True)
            continue
        m = json.loads(record.read_text())
        if (
            m["sha256"] != digest(weights)
            or m["particlegan"] != release
            or m["recipe"] != FORMULATION
            or m["steps"] != options["steps"]
        ):
            raise ValueError(f"Incomplete or stale export for {name}")
        tmp = proof.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(
                dict(plan, report=digest(record), sha256=m["sha256"]), sort_keys=True
            )
            + "\n"
        )
        tmp.replace(proof)
        print("Finished", name, m["selected"], flush=True)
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
        "--style-critic", choices=("intervals", "blank", "correlation", "proximity")
    )
    p.add_argument("--coupling", action="store_true")
    p.add_argument("--interface", choices=("joint", "generator", "critic", "both"))
    p.add_argument("--shard", type=int, default=0)
    p.add_argument("--of", type=int, default=1)
    budget = p.add_mutually_exclusive_group()
    budget.add_argument("--steps", type=int)
    budget.add_argument("--factor", type=float, default=2)
    p.add_argument("--list", action="store_true")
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
    if args.critic and set(args.groups) not in ({"motion"}, {"marks"}):
        p.error("--critic needs a single motion or marks group")
    if (args.phase or args.interface or args.coupling or args.critic_view) and set(
        args.groups
    ) != {"crossings"}:
        p.error("Use --groups crossings to change the conditional critic")
    if args.style_critic and not set(args.groups).issubset({"crossings", "response"}):
        p.error("Choose crossings and/or response to change the style critic")
    if args.tau is not None and not set(args.groups).issubset({"marks", "points"}):
        p.error("--tau applies to points and marks only")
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
    run(args, games)


if __name__ == "__main__":
    main()
