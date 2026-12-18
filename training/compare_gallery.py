"""Compare gallery retrains with their earlier exports, then copy the winners.

Input width competes within the same training budget. Compare the winning
width against the previous generator for the same job. Neither decision
uses held-out W1. This program never opens an output for optimization.
"""

import argparse
import json
import shutil
from dataclasses import dataclass, replace
from pathlib import Path

import torch
from audit_arrangements import LISTENERS, inspect, performance
from compare_inputs import AFTERIMAGES, MUSIC, REEF, evaluate
from dynamics import OUTPUTS
from measure import load_generator

ALL = (*MUSIC, *REEF, *AFTERIMAGES)
CALENDAR = tuple(name for name in OUTPUTS if name not in ALL)


@dataclass(frozen=True)
class Candidate:
    folder: Path
    width: int
    rank: float
    steps: int
    valid: float
    test: float
    gap: float
    offset: float
    spacing: float
    response: tuple[float, float, float] | None = None

    def listen(self, name, excerpt):
        # The audit uses separate cue and reference draws (seed 31573).
        # Center each set independently so a shift between a score and a
        # synthetic cue cannot conceal a poor response within the music.
        points, _ = load_generator(self.folder, name)
        poses = torch.from_numpy(points)
        examples = inspect(poses, name, seed=274108)
        music = inspect(poses, name, seed=274108, excerpt=excerpt)
        response = tuple((examples[j] + music[j]) / 2 for j in (0, 2, 4))
        return replace(self, response=response)

    @property
    def score(self):
        if self.response is None:
            return self.rank
        match, error, spread = self.response
        return self.rank + 0.55 * error + 0.35 * spread + 0.24 * (1 - match)

    def line(self):
        music = (
            " ".join(f"{x:8.5f}" for x in self.response)
            if self.response is not None
            else "       -        -        -"
        )
        return (
            f"{self.width:2} {self.steps:5} {self.valid:8.5f} {self.test:8.5f} "
            f"{self.gap:6.3f} {self.offset:6.3f} {self.spacing:7.3f} {self.rank:8.5f}"
            f" {music} {self.score:9.6f}"
        )


def read(folder, name, width=None, *, critic="point"):
    meta = json.loads((folder / f"{name}.json").read_text())
    bounded = critic != "point"
    if (meta.get("activation") == "tanh") != bounded or meta.get(
        "critic", "point"
    ) != critic:
        raise ValueError(f"Wrong generator or discriminator for {folder}/{name}")
    width = width or meta["z_dim"]
    # The first Christmas networks predate Latin hypercube batches.
    rank, steps, measurements = evaluate(
        folder, name, width, allow_independent=not bounded and name in CALENDAR
    )
    valid = dict(meta["validation"])[meta["selected"]]
    return Candidate(folder, width, rank, steps, valid, *measurements)


def choose(pair):
    if pair[0].steps != pair[1].steps:
        raise ValueError("Compare input widths at identical training budgets")
    return min(pair, key=lambda x: x.rank)


def improves(previous, candidate):
    # A lower projection error can coexist with severe clumping. Insist
    # on a better score and spacing, with at most 2% extra coverage gap.
    return (
        candidate.rank < previous.rank
        and candidate.valid < previous.valid
        and abs(candidate.spacing - 1) < abs(previous.spacing - 1)
        and candidate.gap <= 1.02 * previous.gap
    )


def select(previous, challengers):
    if len({entry.steps for entry in challengers}) != 1:
        raise ValueError("Compare critics at the same training budget")
    if any(
        (entry.response is None) != (previous.response is None) for entry in challengers
    ):
        raise ValueError("Compare all or none of the conditional responses")
    eligible = (entry for entry in challengers if improves(previous, entry))
    return min([previous, *eligible], key=lambda entry: entry.score)


def challenge(winner, previous):
    # Reserve extra fits for weak validation associations or
    # cases where the neighborhood trials miss the coverage guard.
    if winner.response is not None:
        return ("forte",) if winner.response[0] < 0.85 else ()
    if winner is previous:
        return ("moments", "octet")
    return ()


def extend(methods, trials, name, root, excerpt):
    for extra in methods:
        for z in (6, 8):
            folder = root / f"{extra}{z}"
            row = read(folder, name, z, critic=extra)
            if extra == "forte":
                row = row.listen(name, excerpt)
            trials.append((extra, row))
    return select(trials[0][1], [entry for _, entry in trials[1:]])


def compare(args):
    records = []
    excerpt = performance(Path("build/sound-valid.bin")) if args.cross_six else None
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    for name in args.names:
        if name in AFTERIMAGES:
            previous = choose(
                [read(args.first_six, name, 6), read(args.first_eight, name, 8)]
            )
        else:
            previous = read(args.before, name)
        trials = [
            ("previous", previous),
            ("neighbors", read(args.six, name, 6, critic="neighbors")),
            ("neighbors", read(args.eight, name, 8, critic="neighbors")),
        ]
        if args.cross_six and name in LISTENERS:
            trials += [
                ("cross", read(args.cross_six, name, 6, critic="cross")),
                ("cross", read(args.cross_eight, name, 8, critic="cross")),
            ]
            trials = [(method, entry.listen(name, excerpt)) for method, entry in trials]
        previous = trials[0][1]
        selected = select(previous, [entry for _, entry in trials[1:]])
        additional = challenge(selected, previous) if args.extra else ()

        if additional:
            selected = extend(additional, trials, name, args.extra, excerpt)
            if any(m == "moments" and entry is selected for m, entry in trials):
                # These two critics retain a small amount of evidence about
                # crowding. Flight also tests features for 3D trajectories.
                shapes = (
                    ("curves", "accord", "arcs", "chords") if name == "flight" else ()
                )
                selected = extend(
                    (*shapes, "slender", "filament"), trials, name, args.extra, excerpt
                )
        for ext in ["pgn", "json"]:
            path = selected.folder / f"{name}.{ext}"
            shutil.copyfile(path, out / path.name)
        for method, entry in trials:
            decision = "ship" if entry is selected else "-"
            records.append(f"{name:14} {method:9} {decision:5} {entry.line()}")
            if entry is selected:
                print(name, method, selected.width, flush=True)
    report = (
        "model          method    pick   z steps    valid     test    gap offset spacing     rank"
        "    match mean-rms   sd-rms     score\n"
    )
    report_file = "calendar-trials.txt" if args.calendar else "gallery-trials.txt"
    (out / report_file).write_text(report + "\n".join(records) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--before", type=Path, required=True, help="v1.9.0 model directory"
    )
    parser.add_argument(
        "--first-six",
        type=Path,
        help="Afterimages PGN2 with 6 latent dimensions",
    )
    parser.add_argument(
        "--first-eight",
        type=Path,
        help="Afterimages PGN2 with 8 latent dimensions",
    )
    parser.add_argument(
        "--six", type=Path, required=True, help="PGN4 with 6 latent dimensions"
    )
    parser.add_argument(
        "--eight", type=Path, required=True, help="PGN4 with 8 latent dimensions"
    )
    parser.add_argument(
        "--cross-six", type=Path, help="Cross-feature directors with six inputs"
    )
    parser.add_argument(
        "--cross-eight", type=Path, help="Cross-feature directors with eight inputs"
    )
    parser.add_argument(
        "--extra",
        type=Path,
        help="Parent folder of the paired follow-up trials produced by reproduce.py",
    )
    parser.add_argument(
        "--out",
        type=Path,
        required=True,
        help="A separate directory for the selected weights and results",
    )
    parser.add_argument(
        "--calendar", action="store_true", help="Run the holiday and winter comparisons"
    )
    parser.add_argument("--names", nargs="+", choices=(*ALL, *CALENDAR))
    options = parser.parse_args()
    if bool(options.cross_six) != bool(options.cross_eight):
        parser.error("Supply both --cross-six and --cross-eight or neither")
    if options.extra and not options.cross_six:
        parser.error("The second round requires the cross trials")
    group = CALENDAR if options.calendar else ALL
    options.names = options.names or group
    if not set(options.names).issubset(group):
        parser.error("Separate gallery and calendar comparisons with --calendar")
    if set(options.names).intersection(AFTERIMAGES) and (
        not options.first_six or not options.first_eight
    ):
        parser.error("Afterimages also needs --first-six and --first-eight")
    if len(set(options.names)) != len(options.names):
        parser.error("Duplicate model requested")
    if options.out.resolve() in {
        x.resolve()
        for x in (
            options.before,
            options.first_six,
            options.first_eight,
            options.six,
            options.eight,
            options.cross_six,
            options.cross_eight,
        )
        if x is not None
    }:
        parser.error("Use a new output directory to preserve the comparisons")
    torch.set_num_threads(1)
    compare(options)
