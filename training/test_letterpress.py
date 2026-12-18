"""Separation, edge sampling and missing-stroke controls for the type archive."""

import unittest

import numpy as np
import torch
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
