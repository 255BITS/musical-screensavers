"""Check spatial and temporal comparisons at the inputs actually seen by G."""

import base64
import unittest

import numpy as np
import torch
from audit_pressure import conditions, hear, measure, paired, play_notes
from overtones import hearing_pair, performances, unpack_pair


class PickupTests(unittest.TestCase):
    def test_paired_replay_keeps_both_rotations_in_the_same_draw(self):
        def errors(x):
            return dict.fromkeys(("pressure", "motion", "slope"), x)

        before = [errors(4)] * 48
        # Each pair contributes the same mean. Sampling clips or frames
        # independently would produce an interval of nonzero width.
        after = [errors(1)] * 24 + [errors(5)] * 24
        for result in paired(before, after).values():
            self.assertEqual(result["lower_error_in"], 24)
            self.assertEqual(result["reduction"], 0.25)
            self.assertEqual(result["interval"], [0.25, 0.25])
        with self.assertRaises(ValueError):
            paired(before[:-1], after)
        with self.assertRaises(ValueError):
            paired([errors(0)] * 48, after)

    def test_all_stops_run_in_the_same_directions_as_the_player(self):
        row = np.arange(108, dtype=np.uint8)
        taps = conditions(
            {"steps": [0.01], "packets": base64.b64encode(row), "material": -0.85}
        )
        self.assertEqual(taps.shape, (2, 9, 16))
        torch.testing.assert_close(taps[0, :, 12:], taps[1, :, 12:])
        self.assertFalse(taps[0, :, :12].any())
        for j in range(9):
            idx = np.array([4 * j, 36 + 4 * (8 - j), 72 + 8 * abs(j - 4)])
            a = torch.from_numpy(row[idx]).float() / 255
            torch.testing.assert_close(taps[1, j, :12:4], a)
        z = torch.tensor([[-0.5], [0.5]])
        signal = hear(taps, z, lambda x, code: x[:, :8] * code)
        np.testing.assert_allclose(signal[0, :, 0], -signal[0, :, 1])

    def test_a_single_tiny_row_can_drop_out_while_another_rings(self):
        signal = np.zeros((4, 9, 2, 8), dtype=np.float32)
        signal[0, 0, 0, 0] = 1e-5
        signal[0, 0, 1, 0] = 0.9
        clip = {"steps": [1 / 30] * 4, "active": [True, True, False, False]}
        result = play_notes(signal, clip)
        self.assertGreater(result[1, 0, 0, 0], 0)
        self.assertEqual(result[2, 0, 0, 0], 0)
        self.assertGreater(result[-1, 0, 1, 0], 0)
        m = measure(result, result)
        for key in ("motion", "slope", "pressure"):
            self.assertEqual(m[key], 0)
            self.assertEqual(m[key + "_ratio"], 1)

    def test_spatial_alternatives_and_silence_keep_the_right_coordinate(self):
        taps = torch.tensor(
            [
                [code] + [255, 128, 128, 128] * 3 + [51, 255, 1, 128] * 3
                for code in (8, 32, 136, 65)
            ],
            dtype=torch.float32,
        )
        with self.assertRaisesRegex(ValueError, "adjacent"):
            unpack_pair(taps)
        taps = taps[:3]
        before = taps.clone()
        inputs = unpack_pair(taps)
        torch.testing.assert_close(taps, before)
        live, other = hearing_pair(
            inputs, torch.full((3, 1), 0.36), torch.zeros(3, 1, dtype=torch.bool)
        )
        torch.testing.assert_close(live[:, 12], torch.tensor([1.0, -1.0, 1.0]))
        torch.testing.assert_close(other[:, 12], torch.tensor([1.0, -0.75, 0.75]))
        torch.testing.assert_close(
            other[:, :4], torch.tensor([[0.2, 1.0, -1.0, 0.0]]).expand(3, 4)
        )
        torch.testing.assert_close(live[:, 15], other[:, 15])
        torch.testing.assert_close(live[0, 12:], other[0, 12:])
        _, mute = hearing_pair(
            inputs, torch.full((3, 1), 0.36), torch.ones(3, 1, dtype=torch.bool)
        )
        torch.testing.assert_close(live[:, 12:], mute[:, 12:])
        self.assertFalse(mute[:, :12].any())

    def test_validation_never_swaps_a_pickup_or_crosses_songs(self):
        for split in (
            "valid",
            "holdout",
            "reef",
            "afterimages",
            "lightwriting",
            "gravity",
        ):
            readings = performances(split)
            self.assertEqual(readings.shape[1], 26)
            torch.testing.assert_close(readings[:, 24], readings[:, 25])
            self.assertTrue(torch.isfinite(readings).all())
            self.assertGreater(len(readings), 128)
