"""A spatial critic must see one board, one style and two real measurements."""

import unittest
from pathlib import Path

import torch
from audit_board import listen, measure
from crossings import draw, train
from lightwriting import board_edges, board_pair, readings


class SoundboardTests(unittest.TestCase):
    def test_trilinear_sampler_keeps_pixel_centres_and_brightness(self):
        y = (torch.arange(18) + 0.5) / 18
        x = (torch.arange(32) + 0.5) / 32
        light = torch.stack([torch.full((18, 32), v) for v in [0, 0.51, 1.0]])
        volume = torch.stack(
            torch.broadcast_tensors(x, y[:, None], torch.arange(4)[:, None, None] / 3),
            -1,
        ).expand(3, 2, -1, -1, -1, -1)
        current = listen(volume, light, True)
        for axis, want in enumerate([x, y[:, None], light[:, None]]):
            torch.testing.assert_close(current[..., axis], want.expand(3, 2, 18, 32))
        legacy = listen(volume, light, False)
        self.assertAlmostEqual(legacy[1, 0, 0, 0, 2].item(), 2 / 3, places=6)
        with self.assertRaisesRegex(ValueError, "board count"):
            listen(volume, light[1:], True)

    def test_style_permutations_do_not_change_a_board_score(self):
        rng = torch.Generator().manual_seed(1042)
        original = torch.rand(3, 4, 18, 32, 8, generator=rng)
        seen = measure(original.flip(1), original)
        for key in ("arrival", "strength", "direction", "slope"):
            self.assertAlmostEqual(seen[key], 0, places=6)
        for key in ("contrast", "spread", "agreement"):
            self.assertAlmostEqual(seen[key], 1, places=6)

    def test_every_move_stays_on_one_board_and_is_one_cell(self):
        edges = board_edges()
        count = len(readings("soundboard", "train"))
        self.assertEqual(edges.shape, (count, 4))
        anchor = torch.arange(count)[:, None]
        self.assertTrue((edges // 576 == anchor // 576).all())
        dx = (edges % 32 - anchor % 32).abs()
        dy = (edges // 32 - anchor // 32).abs()
        self.assertTrue((dx + dy == 1).all())
        self.assertEqual(edges[0].tolist(), [1, 1, 32, 32])
        self.assertEqual(edges[575].tolist(), [574, 574, 543, 543])

    def test_matches_ordinary_training_even_after_many_batches(self):
        rng = torch.Generator().manual_seed(601)
        pair = torch.Generator().manual_seed(601)
        control = torch.Generator().manual_seed(601)
        direction = torch.Generator().manual_seed(607)
        for _ in range(8):
            here, value = draw("soundboard", "train", rng, 64)
            x, measured = board_pair(pair, direction, 64, "adjacent")
            same, recorded = board_pair(control, direction, 64, "self")
            self.assertTrue(torch.equal(x[:64], here))
            self.assertTrue(torch.equal(measured[:64], value))
            self.assertTrue(torch.equal(same, here.repeat(2, 1)))
            self.assertTrue(torch.equal(recorded, value.repeat(2, 1)))
            self.assertTrue((x[:64, 9:11] != x[64:, 9:11]).any(1).all())
            samples = torch.rand(4, 64, 6, generator=rng)
            for trial in pair, control:
                self.assertTrue(
                    torch.equal(samples, torch.rand(4, 64, 6, generator=trial))
                )

    def test_spatial_runs_cannot_reinterpret_a_clock_or_an_unrelated_score(self):
        for name, pack, rate, mode in [
            ("hammer", 4, 0, "adjacent"),
            ("soundboard", 4, 1, "self"),
            ("soundboard", 1, 0, "adjacent"),
            ("soundboard", 4, 0, "wrap"),
        ]:
            with self.assertRaisesRegex(ValueError, "Board pairs"):
                train(name, 100, Path("."), 6, pack, rate, 0, board_critic=mode)
