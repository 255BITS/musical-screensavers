"""Exercise a two-machine handoff without running a trainer."""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from pins import RELEASES
from renew import FORMULATION, collect, digest, receipt, verify


class TransferTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.a, self.b, self.to = (root / name for name in ("a", "b", "to"))
        self.plan = {"steps": 200, "formulation": FORMULATION, "latent": 6}
        self.games = [("motion", name, self.plan) for name in ("medusa", "fins")]
        self.a.mkdir()
        self.b.mkdir()

    def emit(self, where, name, data=b"independent training run"):
        binary = where / (name + ".pgn")
        binary.write_bytes(data)
        meta = {
            "name": name,
            "sha256": digest(binary),
            "particlegan": RELEASES[FORMULATION],
            "recipe": FORMULATION,
            "steps": 200,
            "validation": [[100, 0.01], [200, 0.02]],
            "selected": 100,
        }
        binary.with_suffix(".json").write_text(json.dumps(meta))
        stamp = receipt(where, "motion", name, self.plan)
        binary.with_suffix(".done").write_text(json.dumps(stamp))
        return binary

    def gather(self, partial=False):
        with contextlib.redirect_stdout(io.StringIO()):
            return collect([self.a, self.b], self.to, self.games, partial=partial)

    def test_equal_budget_old_recipe_needs_its_own_receipt(self):
        old_plan = self.plan | {"formulation": "unified_v20"}
        self.emit(self.a, "medusa")
        with self.assertRaisesRegex(ValueError, "stale export"):
            verify(self.a, "motion", "medusa", old_plan)
        binary = self.emit(self.b, "medusa")
        record = binary.with_suffix(".json")
        old = json.loads(record.read_text())
        old.update(recipe="unified_v20", particlegan=RELEASES["unified_v20"])
        record.write_text(json.dumps(old))
        stamp = receipt(self.b, "motion", "medusa", old_plan)
        binary.with_suffix(".done").write_text(json.dumps(stamp))
        verify(self.b, "motion", "medusa", old_plan)
        with self.assertRaisesRegex(ValueError, "stale export"):
            verify(self.b, "motion", "medusa", self.plan)

    def test_live_transfer_waits_for_receipts_and_never_rewrites_finished_files(self):
        self.emit(self.a, "medusa")
        weights = self.emit(self.b, "fins")
        proof = weights.with_suffix(".done")
        data = proof.read_bytes()
        proof.unlink()
        with self.assertRaisesRegex(ValueError, "Missing completed games: fins"):
            self.gather()
        self.assertFalse(self.to.exists())
        self.assertEqual(self.gather(partial=True), ["fins"])
        finished = self.to / "medusa.pgn"
        self.assertNotEqual(
            finished.stat().st_ino, (self.a / "medusa.pgn").stat().st_ino
        )
        before = finished.stat()
        self.assertFalse((self.to / "fins.pgn").exists())
        proof.write_bytes(data)
        self.emit(self.b, "medusa")
        self.assertEqual(self.gather(), [])
        self.assertEqual(self.gather(), [])
        self.assertEqual(finished.stat().st_mtime_ns, before.st_mtime_ns)
        self.assertEqual(finished.stat().st_ino, before.st_ino)
        for game in self.games:
            verify(self.to, *game)

    def test_corrupt_files_and_changed_plans_do_not_pass(self):
        weight = self.emit(self.a, "medusa")
        report = weight.with_suffix(".json")
        report.write_bytes(report.read_bytes() + b" ")
        with self.assertRaisesRegex(ValueError, "Changed fit"):
            self.gather(partial=True)
        self.emit(self.a, "medusa").write_bytes(b"broken")
        with self.assertRaisesRegex(ValueError, "stale export"):
            self.gather(partial=True)
        self.emit(self.a, "medusa")
        self.plan["latent"] = 8
        with self.assertRaisesRegex(ValueError, "Changed fit"):
            self.gather(partial=True)
        self.assertFalse(self.to.exists())

    def test_distinct_results_for_one_seed_need_distinct_output_directories(self):
        self.emit(self.a, "medusa")
        self.emit(self.b, "medusa", b"other arithmetic")
        with self.assertRaisesRegex(ValueError, "Conflicting exports"):
            self.gather(partial=True)
        self.assertFalse(self.to.exists())

    def test_partial_destination_can_only_be_completed_with_the_same_bytes(self):
        self.emit(self.a, "medusa")
        weight = self.emit(self.b, "fins")
        self.to.mkdir()
        half = self.to / "fins.pgn"
        half.write_bytes(b"another experiment")
        with self.assertRaisesRegex(ValueError, "Refusing to replace"):
            self.gather()
        self.assertFalse((self.to / "medusa.done").exists())
        self.assertEqual(half.read_bytes(), b"another experiment")
        half.write_bytes(weight.read_bytes())
        self.assertEqual(self.gather(), [])

    def test_unfinished_curves_and_wrong_selected_steps_are_rejected(self):
        weight = self.emit(self.a, "medusa")
        record = weight.with_suffix(".json")
        meta = json.loads(record.read_text())
        for changes in (
            {"selected": 75},
            {"validation": [[100, 0.02]]},
            {"name": "fins"},
            {"particlegan": "stale"},
        ):
            record.write_text(json.dumps(dict(meta, **changes)))
            with self.assertRaisesRegex(ValueError, "stale export"):
                self.gather(partial=True)
