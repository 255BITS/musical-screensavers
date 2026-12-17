"""Synthetic controls for the optional training diagnostics."""

import unittest

import numpy as np
import torch
from measure import ratios, spacing
from outline import distances


class CoverageTests(unittest.TestCase):
    def test_reference_has_unit_ratios(self):
        rng = torch.Generator().manual_seed(97)
        real, control = torch.rand((2, 90, 8), generator=rng, dtype=torch.float64)
        self.assertEqual(ratios(control, real, control), (1, 1, 1))

    def test_distinct_points_can_miss_a_whole_mode(self):
        # All points are distinct, both clouds sit close to true points,
        # but one omits one of two equally populated regions.
        near = torch.linspace(-0.25, 0.25, 80, dtype=torch.float64)[:, None]
        real = torch.cat((near - 2, near + 2))
        control = real + 0.001
        left = torch.cat((near - 2 - 0.00001, near - 2 + 0.00001))
        self.assertEqual(len(left.unique()), len(left))
        gap, offset, spread = ratios(left, real, control)
        self.assertGreater(gap, 100)
        self.assertLess(offset, 0.1)
        self.assertLess(spread, 0.01)
        self.assertEqual(spacing(torch.zeros_like(real)), 0)

    def test_light_can_be_on_the_line_with_large_unlit_gaps(self):
        points = np.zeros((12, 2))
        segments = np.array([[[0.0, 0.0], [1.0, 0.0]], [[1.0, 0.0], [1.0, 0.0]]])
        off, gaps = distances(points, segments)
        self.assertTrue(np.all(off == 0))
        self.assertAlmostEqual((gaps <= 0.1).mean(), 0.1, places=3)

    def test_insufficient_data(self):
        with self.assertRaises(ValueError):
            ratios(torch.zeros((10, 2)), torch.zeros((11, 2)), torch.zeros((10, 2)))


if __name__ == "__main__":
    torch.set_num_threads(1)
    unittest.main()
