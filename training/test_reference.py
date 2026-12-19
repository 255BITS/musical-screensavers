"""Check the training inputs before any job moves to another machine."""

import contextlib
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import reference


class References(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.base = Path(folder.name)

    def test_frozen_readings_are_complete_without_a_wave_file(self):
        reference.scores(self.base, "frozen")
        self.assertEqual(len(list(self.base.glob("*.json"))), 7)
        for name in reference.SCORES:
            frames = json.loads((self.base / (name + ".json")).read_text())
            self.assertGreater(len(frames), 2400)
            self.assertTrue(
                all(
                    len(row) == 18 and min(row) >= 0 and max(row) <= 1 for row in frames
                )
            )

    def test_all_three_sets_can_share_one_worker_directory(self):
        names = set()
        for manifest, count in (
            (reference.FEATURES, 16),
            (reference.MANIFEST, 64),
            (reference.HEARING, 31),
        ):
            rows = json.loads(manifest.read_text())
            self.assertEqual(len(rows), count)
            self.assertTrue(names.isdisjoint(rows))
            for name, digest in rows.items():
                self.assertEqual(name, Path(name).name)
                self.assertTrue(name.endswith(".bin"))
                self.assertEqual(len(bytes.fromhex(digest)), 32)
            names.update(rows)

    def test_one_corrupt_file_and_one_missing_file_abort_verification(self):
        manifest = self.base / "play.json"
        names = ("kept.bin", "changed.bin", "missing.bin")
        data = b"test recording"
        expected = hashlib.sha256(data).hexdigest()
        manifest.write_text(json.dumps(dict.fromkeys(names, expected)))
        (self.base / names[0]).write_bytes(data)
        (self.base / names[1]).write_bytes(b"wrong")
        with self.assertRaisesRegex(ValueError, "inputs for changed.bin, missing.bin"):
            reference.verify(self.base, manifest)
        for name in names[1:]:
            (self.base / name).write_bytes(data)
        with contextlib.redirect_stdout(io.StringIO()):
            reference.verify(self.base, manifest)

    def test_replay_uses_the_selector_that_generated_the_coverage_tape(self):
        # Historical models alone cannot reproduce the recorded masks.
        with contextlib.chdir(self.base):
            for folder in (
                "models",
                "src/transport",
                "training",
                "build",
                "tools",
                "tests",
                "examples",
            ):
                Path(folder).mkdir(parents=True)
            Path("package.json").write_text("{}")
            old = Path("original")
            (old / "models").mkdir(parents=True)
            for filename in (
                "src/transport/stamps.js",
                "src/transport/quills.js",
                "src/transitions/direction.js",
            ):
                (old / filename).parent.mkdir(parents=True, exist_ok=True)
                (old / filename).write_text("frozen")
                Path(filename).parent.mkdir(parents=True, exist_ok=True)
                Path(filename).write_text("recent")

            def replay(command, cwd, check):
                self.assertTrue(check)
                self.assertEqual(command, ["node", "training/reveals.mjs", "--restore"])
                self.assertEqual(
                    (cwd / "src/transitions/direction.js").read_text(), "frozen"
                )
                raise RuntimeError("abort rehearsal")

            with (
                patch("reference.subprocess.run", side_effect=replay),
                self.assertRaisesRegex(RuntimeError, "abort rehearsal"),
            ):
                reference.record(old, Path("output"))
            self.assertFalse(Path("output").exists())
            self.assertEqual(Path("src/transitions/direction.js").read_text(), "recent")
