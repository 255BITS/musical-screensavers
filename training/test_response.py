"""Check the two failure modes independently, including on the shipped weights."""

import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import torch
from audition import load
from response import FEATURES, NAMES, N, Probe, calibration, choreography


class ResponseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rooms = calibration()
        cls.folder = Path(__file__).resolve().parents[1] / "models"

    def test_calibration_is_a_bounded_unordered_table(self):
        base = torch.unique(self.rooms, dim=0)
        self.assertEqual(base.shape, (81, FEATURES))
        self.assertTrue(torch.isfinite(base).all())
        self.assertLessEqual(base.abs().max().item(), 1)
        self.assertTrue(
            torch.allclose((base + 1) * 15.5, ((base + 1) * 15.5).round(), atol=1e-6)
        )

    def test_constant_style_can_follow_a_song_perfectly(self):
        # A deterministic performer gets perfect alignment at any sound.
        # The variation test must still flag that it ignores the prior.
        prior = torch.rand(N, 6, generator=torch.Generator().manual_seed(57))
        for name in NAMES:
            with (
                self.subTest(name=name),
                patch("response.score_rows", return_value=self.rooms),
            ):
                probe = Probe(name, "holdout")

                def same_style(inputs, name=name):
                    return choreography(name, inputs[:, 6:], torch.zeros_like(prior))

                result = probe.test(same_style, prior)
                self.assertGreater(min(result["aligned"]), 0.999)
                self.assertEqual(max(result["variation"]), 0)
                self.assertGreater(min(result["expected"]), 0.02)

    def test_correct_marginal_can_ignore_the_music(self):
        # Shuffle the gesture targets without changing any marginal.
        # A distribution-only comparison cannot spot the broken pairing.
        for name in NAMES:
            with (
                self.subTest(name=name),
                patch("response.score_rows", return_value=self.rooms),
            ):
                probe = Probe(name, "holdout")
                shuffled = probe.target.roll(137, 0)
                result = probe.test(lambda inputs, y=shuffled: y, torch.zeros(N, 6))
                self.assertLess(result["w1"], 1e-6)
                self.assertLess(np.abs(result["aligned"]).mean(), 0.1)

    def test_room_levels_move_both_networks_and_leave_room_for_style(self):
        # Calibration was part of training. This is a runtime range check,
        # not a claim about previously unheard music.
        for name in NAMES:
            with (
                self.subTest(name=name),
                patch("response.score_rows", return_value=self.rooms),
            ):
                net, prior, _ = load(self.folder, name)
                result = Probe(name, "holdout").test(net, prior)
                self.assertGreater(np.mean(result["aligned"]), 0.55)
                self.assertLess(abs(result["shuffled"]), 0.08)
                ratio = np.array(result["variation"]) / result["expected"]
                self.assertGreater(min(ratio), 0.5)
                self.assertLess(max(ratio), 1.65)


if __name__ == "__main__":
    torch.set_num_threads(1)
    unittest.main()
