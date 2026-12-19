import unittest

import torch
from style_audit import compare, neighbors


class Styles(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        rng = torch.Generator().manual_seed(1554)
        self.clouds = [torch.randn(6, 384, 8, generator=rng) for _ in range(3)]

    def test_tiny_clusters_can_pass_uniqueness_and_spread(self):
        # 16 interpretations with a little noise at every copy.
        a, b, c = self.clouds
        clustered = a[:, :16].repeat(1, 24, 1) + a * 0.0001
        self.assertEqual(min(len(x.unique(dim=0)) for x in clustered), 384)
        stats = compare(clustered, b, c)
        self.assertTrue(0.8 < stats["radius"] < 1.2)
        self.assertLess(stats["spacing"], 0.001)
        self.assertGreater(stats["gap"], 1.3)

    def test_independent_distributions_and_translations(self):
        a, b, c = self.clouds
        stats = compare(a + 25, b - 10, c + 4)
        self.assertEqual(stats["active"], 6)
        for k in ("radius", "spacing", "gap"):
            self.assertTrue(0.94 < stats[k] < 1.06)
            self.assertAlmostEqual(stats[k], compare(a, b, c)[k], places=5)

    def test_single_static_output_and_silent_reference(self):
        a, b, c = self.clouds
        a[0].zero_()
        b[1].zero_()
        stats = compare(a, b, c)
        self.assertEqual(stats["active"], 5)
        self.assertEqual(stats["smallest_radius"], 0)
        self.assertEqual(stats["smallest_spacing"], 0)
        with self.assertRaises(ValueError):
            compare(a, b * 0, c)

    def test_batched_distances_never_mix_styles_from_other_cues(self):
        a, b, c = self.clouds
        a[1] *= 2
        a[4] *= 0.5
        b[2].zero_()
        stats = compare(a, b, c)
        per_cue = [
            compare(a[i : i + 1], b[i : i + 1], c[i : i + 1])
            for i in range(len(a))
            if i != 2
        ]
        for key in ("radius", "spacing", "gap"):
            values = [v[key] for v in per_cue]
            self.assertAlmostEqual(stats[key], sum(values) / len(values), places=5)
            if key == "gap":
                self.assertEqual(stats["largest_gap"], max(values))
            else:
                self.assertEqual(stats[f"smallest_{key}"], min(values))

    def test_ties_count_and_malformed_data_is_rejected(self):
        x = torch.tensor([[0.0], [0.0], [0.0], [0.0], [0.0], [1.0]])
        self.assertAlmostEqual(neighbors(x).item(), 1 / 6)
        a, b, c = self.clouds
        with self.assertRaises(ValueError):
            compare(a[:1], b, c)
        b[2, 5, 1] = float("nan")
        with self.assertRaises(ValueError):
            compare(a, b, c)
