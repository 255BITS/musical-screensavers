"""Match the player's discrete flight grid without leaking a style to the cue."""

import math
import unittest
from pathlib import Path
from unittest.mock import patch

import torch
from lightwriting import trail_pair
from path_replay import CUES, KNOTS, LANES, PARTICLES, TAKES, fan, measure, replay
from response import PairedJudge, flight, flight_rate, listening_view


class PathTests(unittest.TestCase):
    def test_neighbour_knots_use_one_performance_across_the_fan(self):
        a, b = torch.rand(2, 64, 16, generator=torch.Generator().manual_seed(441))
        before = torch.stack((a, b)).clone()
        p, q = trail_pair(a, b, torch.Generator().manual_seed(49))
        torch.testing.assert_close(torch.stack((a, b)), before)
        fixed = (q[:, 8:] == p[:, 8:]).all(1)
        self.assertEqual(fixed.sum().item(), 32)
        torch.testing.assert_close(p[~fixed], a[~fixed])
        torch.testing.assert_close(q[~fixed], b[~fixed])
        torch.testing.assert_close((p[fixed, 0] - q[fixed, 0]) * 12, torch.ones(32))
        torch.testing.assert_close(p[fixed, 6:], q[fixed, 6:])
        torch.testing.assert_close(p[fixed, 6].abs(), p[fixed, 7].abs())
        torch.testing.assert_close(p[fixed, 6] * 2, (p[fixed, 6] * 2).round())
        for k in (p[fixed], q[fixed]):
            phi = math.pi * (1 + k[:, 0]) / 2
            self.assertTrue((k[:, :8].abs() <= 1).all())
            torch.testing.assert_close(k[:, 1], 2 * phi.sin() - 1)
            torch.testing.assert_close(k[:, 4], (4 * phi).sin())
        with self.assertRaisesRegex(ValueError, "paired"):
            trail_pair(a[:7], b[:7], torch.Generator())

    def test_ends_are_pinned_and_quadrature_gives_a_rotating_grain(self):
        rng = torch.Generator().manual_seed(43)
        takes = (2 * torch.rand((4, 3, 8), generator=rng) - 1).requires_grad_()
        x = torch.zeros((3, 16))
        x[:, 0] = torch.tensor([-1.0, 0.0, 1.0])
        x[:, 1] = torch.tensor([-1.0, 1.0, -1.0])
        x[:, 6:9] = 0.68
        components = flight(x, takes)
        self.assertEqual(components.shape, (4, 3, 4))
        self.assertFalse(components[:, ::2].any())
        torch.testing.assert_close(components[:, 1, 0], 0.69 * takes[:, 1, 0])
        torch.testing.assert_close(components[:, 1, 1], takes[:, 1, 1])
        theta = 1.32 * 1.37 + math.tau * 0.21
        q = takes[:, 1]
        sine, cosine = components[:, 1, 2:].unbind(1)
        angle = 3.8 * q[:, 6] + theta + math.tau * 0.36
        torch.testing.assert_close(
            sine * math.cos(theta) + cosine * math.sin(theta),
            (0.153 + 0.104 * q[:, 3]) * angle.sin(),
        )
        x0 = x.roll(1, 0)
        change = flight_rate(x, x0, takes, takes, 3.2)
        self.assertEqual(change.shape, (3, 8))
        self.assertGreater(change[:, 4:].max().item(), 0.01)
        change.sum().backward()
        self.assertTrue(torch.isfinite(takes.grad).all())
        self.assertTrue(takes.grad[..., 6].abs().sum() > 0)
        self.assertFalse(listening_view(x, "flight")[::2].any())
        torch.testing.assert_close(
            listening_view(x, "flight"), listening_view(x, "blank-flight")
        )

    def test_critic_gets_the_flight_velocity_in_the_observations_only(self):
        judge = PairedJudge(torch.nn.Identity())
        for draw in (32, 64):
            judge.draw_width = draw
            judge.rate_width = 16 + 16 + 8
            packed = torch.randn(64, 16 + draw + judge.rate_width + 8)
            y, c = judge.separate(packed)
            self.assertEqual(c.shape, (64, 40))
            self.assertEqual(y.shape, (64, draw + 24))
            torch.testing.assert_close(judge(y, c), packed)
            packed[:, -16:-8] += 1
            diff, condition = judge.separate(packed)
            torch.testing.assert_close(condition, c)
            torch.testing.assert_close((diff - y)[:, -8:], torch.ones((64, 8)))

    @staticmethod
    def music(name, split, rng, count):
        x = torch.rand((count, 16), generator=rng) * 2 - 1
        x[:, 9] = x[:, 9].sign()
        return x, x

    def test_player_visits_every_row_once_per_lane_and_uses_both_hands(self):
        with patch("path_replay.crossings.draw", self.music):
            cues, rows, cases, _ = fan("lattice", "valid")
        self.assertEqual(cues.shape, (CUES, LANES, KNOTS, 16))
        self.assertEqual({c["hand"] for c in cases}, {-1, 1})
        for lane in range(LANES):
            torch.testing.assert_close(
                rows[:, :, lane].ravel().sort().values, torch.arange(PARTICLES)
            )
        for k, case in enumerate(cases):
            self.assertEqual(case["geometry"], cues[k, 0, 0, 8:].tolist())
            expected = (
                case["seed"] + 131 * (case["geometry"][1] > 0) + torch.arange(TAKES)
            ) % PARTICLES
            torch.testing.assert_close(expected, rows[:, k, 0])

    def test_rotation_is_not_scored_as_a_jump_on_a_different_axis(self):
        paths = torch.randn(
            (4, 2, 5, KNOTS, 4), generator=torch.Generator().manual_seed(12)
        )
        rotated = paths.clone()
        rotated[..., 2], rotated[..., 3] = -paths[..., 3], paths[..., 2]
        a, b = measure(paths), measure(rotated)
        for field in a:
            self.assertAlmostEqual(a[field], b[field], places=5)
        self.assertEqual(measure(paths[:1])["variation"], 0)
        self.assertEqual(measure(paths[..., :1, :].expand_as(paths))["speed"], 0)

    def test_js_replay_includes_the_interpolated_grain(self):
        folder = Path(__file__).resolve().parents[1] / "models"
        with patch("path_replay.crossings.draw", self.music):
            result = replay("cinders", [folder], "valid")[str(folder)]
        self.assertLess(result["player_max_error"], 5e-6)
        for field in ("velocity_error", "variation", "speed", "bend", "tail"):
            self.assertGreater(result[field], 0)
