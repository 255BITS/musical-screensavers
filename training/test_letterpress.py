"""Separation, edge sampling and missing-stroke controls for the type archive."""

import unittest

import numpy as np
import torch
from inkcheck import islands, prefixes
from letterpress import Mark, footprint, printed


class InkTests(unittest.TestCase):
    def setUp(self):
        self.bars = np.zeros((48, 48), dtype=np.uint8)
        self.bars[:, :14] = self.bars[:, 34:] = 255

    def test_edge_mixture_samples_actual_ink_and_protects_both_bars(self):
        # A fine CDF of the real pixels is also used when drawing an ordinary
        # independent validation batch. No fake is ever passed to this object.
        for fraction in (0, 0.22, 0.52):
            mark = Mark(self.bars, None, 0.6, fraction)
            for stratified in (False, True):
                sample = mark.sampler("pause", stratified)
                points = sample(2048, torch.Generator().manual_seed(159)).numpy()
                x, y = np.floor((points / 1.7 + 0.5) * 48).astype(int).T
                self.assertTrue(np.all(self.bars[y, x] > 0))
                self.assertAlmostEqual(np.mean(x < 14), 0.5, delta=0.04)
                edge = (
                    (x == 0) | (x == 13) | (x == 34) | (x == 47) | (y == 0) | (y == 47)
                )
                self.assertGreaterEqual(edge.mean(), fraction)

    def test_a_cloud_of_distinct_points_can_miss_half_of_pause(self):
        y, x = np.nonzero(self.bars)
        points = (np.stack([x, y], 1) + 0.5) / 48 * 1.7 - 0.85
        for field, fraction in [(points, 1), (points[points[:, 0] < 0], 0.5)]:
            check = footprint(self.bars, field)
            self.assertEqual(check["precision"], 1)
            self.assertEqual(check["distinct"], len(field))
            self.assertEqual(check["coverage"], fraction)
            self.assertAlmostEqual(
                printed("pause", self.bars, field), fraction, delta=0.04
            )

    def test_sparse_hairline_is_part_of_the_coverage_target(self):
        mark = np.zeros((192, 192), dtype=np.uint8)
        mark[18:59, :] = 255
        mark[139, :] = 255
        y, x = np.nonzero(mark)
        body = (np.stack([x[y < 80], y[y < 80]], 1) + 0.5) / 192 * 1.7 - 0.85
        self.assertLess(footprint(mark, body)["coverage"], 0.94)
        mark[139, :] = 0
        self.assertEqual(footprint(mark, body)["coverage"], 1)

    def test_connected_diagonals_and_separate_dots(self):
        grid = np.eye(8, dtype=np.uint8) * 255
        grid[1, 6] = grid[3, 7] = 255
        labels, n = islands(grid)
        self.assertEqual(n, 3)
        self.assertEqual(len(set(labels.diagonal())), 1)
        with self.assertRaises(ValueError):
            islands(0 * grid)

    def test_an_accurate_main_letter_cannot_hide_a_missing_accent(self):
        letter = np.zeros((40, 40), dtype=np.uint8)
        letter[6:, :] = 255
        letter[:2, 18:20] = 255
        x, y = np.meshgrid(np.arange(40), np.arange(6, 40))
        xy = (np.stack([x.ravel(), y.ravel()], 1) + 0.5) / 40 * 1.7 - 0.85
        # All samples are in the lower component, very close to the dot.
        count, report = prefixes(letter, xy, [1, 0, 0, 1, 1])
        self.assertEqual(count, 2)
        for em in (32, 48):
            n, weakest, total = report[em]
            self.assertGreater(total, 0.99)
            self.assertEqual(n, 0)
            self.assertEqual(weakest, 0)

    def test_ink_check_uses_the_visible_prefix_in_permuted_order(self):
        p = np.zeros((2048, 2))
        p[:, 0] = -0.7
        p[(1301 * 200) % 2048, 0] = 0.7
        n, sizes = prefixes(self.bars, p, [1, 0, 0, 0.4, 0.4])
        self.assertEqual(n, 2)
        self.assertEqual(sizes[32][0], 0)
        self.assertEqual(sizes[48][0], 1)

    def test_training_views_change_no_point_or_learned_prior(self):
        points = torch.tensor([[0.1, 0.2], [-0.5, 0.75]], requires_grad=True)
        for name, channels in [
            ("flat", 4),
            ("ripple", 4),
            ("xy", 6),
            ("null4", 6),
            ("hatch", 10),
            ("null8", 10),
        ]:
            mark = Mark(self.bars, None, critic=name)
            view = mark.observation()
            observed = view(points)
            self.assertEqual(observed.shape, (2, channels))
            torch.testing.assert_close(observed[:, :2], points)
            self.assertEqual(list(view.parameters()), [])
            gradient = torch.autograd.grad(observed[:, 2:].sum(), points)[0]
            self.assertEqual(
                bool(gradient.abs().sum() > 0), name in ("ripple", "xy", "hatch")
            )
