"""Clustering checks in the same coordinates as the PGN1 generator."""

import hashlib
import shlex
import unittest
from pathlib import Path

import numpy as np
import torch
from ink_audit import compare, distances, score_mark, spacing, summary
from inkstudy import ALL, plan, studies
from letterpress import Mark


class InkAuditTests(unittest.TestCase):
    def test_ink_study_plan_covers_each_view_once(self):
        root = Path("build/sample prints")
        planned = set()
        for line in plan(root, "source masks.npz", "first run", list(ALL)):
            words = shlex.split(line)
            folder = Path(words[words.index("--out") + 1])
            self.assertEqual(folder.parent, root)
            self.assertEqual(words[words.index("--masks") + 1], "source masks.npz")
            self.assertEqual(words[words.index("--baseline") + 1], "first run")
            if folder.name == "deep-relief":
                self.assertEqual(words[words.index("--critic") + 1], "relief")
                self.assertEqual(words[words.index("--factor") + 1], "4")
            for name in words[words.index("--names") + 1 :]:
                if name not in ALL:
                    break
                self.assertNotIn((folder.name, name), planned)
                planned.add((folder.name, name))
        self.assertEqual(
            planned,
            {
                (mode, name)
                for name in ALL
                for mode in studies(name)
                if mode != "gravity"
            },
        )

    def test_partial_mark_counts_and_exact_limits(self):
        a = {"gap": 2, "spacing": 0.5, "offset": 1}
        b = {"gap": 2.1, "spacing": 0.4, "offset": 1.2}
        old, new = summary(
            {"marks": {"x": {"gravity": a}, "y": {"gravity": b, "released": a}}}
        )
        self.assertEqual(old["marks"], 2)
        self.assertEqual(old["either"], 1)
        self.assertEqual(old["gap"], 2.05)
        self.assertEqual(old["spacing"], 0.45)
        self.assertEqual(new["marks"], 1)
        self.assertEqual(new["either"], 0)

    def test_self_never_counts_but_duplicates_do(self):
        values = torch.tensor([[0.75, 0.8], [0.75, 0.8], [0.75, 0.800001]])
        self.assertEqual(spacing(values), 0)
        delta = distances(values, values)[0, 2]
        self.assertGreater(delta, 0)
        self.assertLess(delta, 2e-6)

    def test_cached_measurements_cannot_swap_the_sample_or_weights(self):
        mask = np.ones((4, 4), dtype=np.uint8) * 255
        block = b"PGN1" + bytes(21260)
        digest = hashlib.sha256(block).hexdigest()
        meta = {
            "name": "x",
            "sha256": digest,
            "layout": None,
            "target_sha256": Mark(mask, None).digest,
        }
        args = (
            "x",
            mask,
            dict.fromkeys(("gravity", "renew"), block),
            dict.fromkeys(("gravity", "renew"), meta),
        )
        row = {"sha256": digest, "spacing": 1.01, "gap": 1.12, "offset": 0.9}
        report = {
            "split": "valid",
            "repeats": 4,
            "marks": {"x": {"gravity": row, "renew": row}},
        }
        self.assertEqual(score_mark(*args, cached=report)["renew"], row)
        for wrong in ({"split": "holdout"}, {"repeats": 1}):
            with self.assertRaisesRegex(ValueError, "Incompatible"):
                score_mark(*args, cached=report | wrong)
        for change in ({"sha256": "bad"}, {"spacing": float("nan")}, {"gap": -1}):
            report["marks"]["x"]["renew"] = row | change
            with self.assertRaisesRegex(ValueError, "Stale"):
                score_mark(*args, cached=report)

    def test_distinct_points_can_have_the_same_centroid_and_lose_a_stroke(self):
        def draw(n, g):
            return torch.rand((n, 2), generator=g) - 0.5

        g = torch.Generator().manual_seed(284)
        sample = draw(256, g)
        flat = sample.clone()
        flat[:, 1] = flat[:, 1].mean()
        self.assertEqual(flat.unique(dim=0).shape[0], 256)
        torch.testing.assert_close(sample.mean(0), flat.mean(0))
        rows = compare({"ink": sample, "line": flat, "again": sample.clone()}, draw)
        self.assertEqual(rows["ink"], rows["again"])
        self.assertGreater(rows["line"]["gap"], 4 * rows["ink"]["gap"])
        self.assertLess(rows["line"]["spacing"], 0.2 * rows["ink"]["spacing"])
        with self.assertRaises(ValueError):
            compare({"ink": sample, "partial": flat[:128]}, draw)
        with self.assertRaises(ValueError):
            compare({"ink": sample}, draw, repeats=0)
