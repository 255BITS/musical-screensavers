"""Training plans should be inspectable without PyTorch or a write to models."""

import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from training import reproduce

LEDGER = json.loads((reproduce.ROOT / "training/renewal.json").read_bytes())


class ReproductionTests(unittest.TestCase):
    def test_every_network_has_a_plan(self):
        kinds = {}
        for path in sorted(reproduce.MODELS.glob("*.pgn")):
            group, argv = reproduce.plan(path, Path("build/retrained"))
            self.assertIn(path.stem, argv)
            self.assertIn("--steps", argv)
            self.assertEqual(argv[-2:], ["--out", "build/retrained"])
            kinds[group] = kinds.get(group, 0) + 1
        self.assertEqual(
            kinds, {"points": 29, "motion": 118, "response": 2, "crossings": 110}
        )

    def test_reruns_use_the_selected_settings(self):
        def command(name):
            return reproduce.plan(
                reproduce.MODELS / (name + ".pgn"), Path("build/mock")
            )[1]

        bolt = command("bolt")
        self.assertEqual(bolt[bolt.index("--tau") + 1], "0.00525")
        self.assertEqual(bolt[bolt.index("--stream-seed") + 1], "391")
        mycelium = command("mycelium")
        for option in ("--stratified", "--features", "--bounded"):
            self.assertIn(option, mycelium)
        self.assertIn("--name", command("downbeat"))
        for name in ["hammer", "felt", "keel", "antiphon"]:
            modern = command(name)
            self.assertEqual(modern[modern.index("--recipe") + 1], "unified_v21")
        self.assertEqual("--recipe" in bolt, LEDGER["bolt"]["winner"] != "gravity")
        orbit = command("orbits")
        self.assertEqual(orbit[orbit.index("--scale") + 1], "0.42")
        self.assertNotIn("--scale", command("undertow"))
        undertow = command("undertow")
        self.assertEqual(undertow[undertow.index("--temporal") + 1], "6.4")

    def test_trials_cover_paired_alternates_and_new_baselines(self):
        jobs = list(reproduce.trials(Path("build/all")))
        # Two widths for 106 fields and directors, 55 music trials,
        # 21 additional comparisons and twelve new baselines.
        self.assertEqual(len(jobs), 2 * (106 + 55 + 21 + 12))
        self.assertEqual(len({(job[4], job[-1]) for job in jobs}), len(jobs))
        examples = list(
            reproduce.trials(Path("build/all"), ["tesla", "orrery", "kindle"])
        )
        self.assertEqual(len(examples), 6 + 6 + 10)
        self.assertEqual({job[4] for job in examples}, {"tesla", "orrery", "kindle"})
        alt = next(job for job in examples if job[-1].endswith("/previous8"))
        self.assertNotIn("--bounded", alt)
        self.assertEqual(alt[alt.index("--seed") + 1], "91")
        self.assertEqual(sum("forte" in job for job in examples), 2)
        self.assertEqual(sum("moments" in job for job in examples), 2)
        self.assertEqual(sum("octet" in job for job in examples), 2)
        for method in ("slender", "filament", "arcs", "chords", "accord", "curves"):
            self.assertEqual(sum(method in job and "flight" in job for job in jobs), 2)

    def test_gravity_ledger_replays_selected_training_options(self):
        sheet = (
            (reproduce.ROOT / "training/gravity-trials.txt").read_text().splitlines()
        )
        out = Path("build/variants")
        jobs = list(reproduce.gravity_trials(out))
        selected = {}
        for command, line in zip(jobs, sheet[1:], strict=True):
            row = dict(zip(sheet[0].split(), line.split(), strict=True))
            name, label = row["name"], row["trial"]
            self.assertEqual(command[4], name)
            self.assertEqual(Path(command[-1]), out / label.rstrip("*"))
            self.assertEqual("--phase-critic" in command, label.startswith("phase"))
            self.assertEqual("--balance-rate" in command, label.startswith("rate"))
            if label.endswith("*"):
                self.assertNotIn(name, selected)
                selected[name] = float(row["validation"])
                meta = LEDGER[name]["fits"]["gravity"]
                group, opts = reproduce.recipe(b"PGN3", dict(meta, name=name))
                self.assertEqual(group, "crossings")
                self.assertEqual(command, reproduce.invocation(opts, Path(command[-1])))
                self.assertEqual(meta["sha256"], row["sha256"])
                self.assertEqual(meta["selected"], int(row["selected"]))
        self.assertEqual(len(selected), 49)
        for line in sheet[1:]:
            row = dict(zip(sheet[0].split(), line.split(), strict=True))
            self.assertLessEqual(selected[row["name"]], float(row["validation"]))
        self.assertEqual(
            len(list(reproduce.gravity_trials(out, ["cleave", "systole"]))), 6
        )

    def test_crossing_trials_match_selected_weights(self):
        jobs = list(reproduce.crossing_trials(Path("build/all")))
        sheet = reproduce.ROOT / "training/crossing-trials.txt"
        rows = [row.split() for row in sheet.read_text().splitlines()[1:]]
        self.assertEqual(len(jobs), 38)
        self.assertEqual(len({(job[4], job[-1]) for job in jobs}), len(jobs))
        self.assertEqual(len({job[4] for job in jobs}), 18)
        for row, job in zip(rows, jobs, strict=True):
            name, trial = row[:2]
            self.assertEqual(name, job[4])
            self.assertEqual(Path(job[-1]).name, trial.removesuffix("*"))
            self.assertEqual(job[2], "training/crossings.py")
        for name in {job[4] for job in jobs}:
            group = [r for r in rows if r[0] == name]
            self.assertEqual(len(group), 4 if name == "undertow" else 2)
            self.assertEqual({r[4] for r in group}, {"6", "8"})
            if name == "undertow":
                self.assertEqual({float(r[3]) for r in group}, {4.8, 6.4})
                self.assertEqual(len({(r[3], r[4]) for r in group}), 4)
            else:
                self.assertEqual(len({(r[2], r[3], r[5], r[6]) for r in group}), 1)
            (picked,) = [r for r in group if r[1].endswith("*")]
            self.assertEqual(picked, min(group, key=lambda r: float(r[8])))
            meta = LEDGER[name]["fits"]["gravity"]
            self.assertEqual(
                list(map(float, picked[2:8])),
                [
                    meta[k]
                    for k in ("pack", "temporal", "z_dim", "seed", "steps", "selected")
                ],
            )
            self.assertAlmostEqual(float(picked[8]), meta["valid"], places=5)

    def test_conditions_use_recorded_version_and_training_only_features(self):
        for path in reproduce.MODELS.glob("*.pgn"):
            meta = json.loads(path.with_suffix(".json").read_bytes())
            group, argv = reproduce.plan(path, Path("build/inspection"))
            self.assertEqual("--recipe" in argv, meta["recipe"] == "unified_v21")
            if group != "crossings":
                continue
            for key in ("coupling", "phase_critic", "balance_rate", "route_blend"):
                self.assertEqual(
                    "--" + key.replace("_", "-") in argv, bool(meta.get(key))
                )
            for key in ("interface", "critic_view", "style_critic", "board_critic"):
                option = "--" + key.replace("_", "-")
                self.assertEqual(option in argv, bool(meta.get(key)))
                if option in argv:
                    self.assertEqual(argv[argv.index(option) + 1], meta[key])

    def test_wrong_binary_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / "bolt.pgn"
            copy.write_bytes(b"PGN1")
            copy.with_suffix(".json").write_bytes(
                (reproduce.MODELS / "bolt.json").read_bytes()
            )
            with self.assertRaises(ValueError):
                reproduce.plan(copy, Path(tmp))

    def test_planning_never_runs_a_trainer(self):
        with patch.object(reproduce.subprocess, "run") as run:
            output = io.StringIO()
            with (
                patch.object(sys, "argv", ["prog", "--names", "bolt", "bolt"]),
                redirect_stdout(output),
            ):
                reproduce.main()
            self.assertEqual(len(output.getvalue().splitlines()), 1)
            args = ["prog", "--out", str(reproduce.MODELS), "--run"]
            with (
                patch.object(sys, "argv", args),
                redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                reproduce.main()
            run.assert_not_called()
