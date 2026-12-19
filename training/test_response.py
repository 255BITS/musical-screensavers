"""Check the two failure modes independently, including on the shipped weights."""

import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import torch
from audition import load
from response import (
    FEATURES,
    NAMES,
    N,
    PairedJudge,
    Probe,
    calibration,
    choreography,
    intervals,
    key_response,
    listening_view,
    route_codes,
    style_rate,
)


class CriticTests(unittest.TestCase):
    def test_key_view_respects_independent_registers_and_clipped_votes(self):
        cue = torch.zeros(3, 16)
        cue[:, :3] = torch.eye(3) * 1.4 - 0.6
        votes = torch.zeros(4, 3, 8, requires_grad=True)
        live = key_response(cue, votes, "keys")
        self.assertEqual(live.shape, (3, 9))
        torch.testing.assert_close(live[:, :3], 0.74 * torch.eye(3))
        self.assertTrue(torch.all(live[:, 3:6] >= live[:, 6:]))
        torch.testing.assert_close(
            key_response(cue, votes, "blank-keys"), torch.zeros_like(live)
        )
        grad = torch.autograd.grad(live.sum(), votes)[0]
        outside = grad[:, :, :3] * (1 - torch.eye(3))
        torch.testing.assert_close(outside, torch.zeros_like(outside))
        self.assertTrue(torch.all(grad[:, :, :3].diagonal(dim1=1, dim2=2) > 0))
        clipped = votes.detach().clone()
        clipped[0, :, :3] = 2
        actual = key_response(cue, clipped, "keys")
        torch.testing.assert_close(actual[:, :3], 0.99 * torch.eye(3))
        torch.testing.assert_close(key_response(cue, clipped.flip(0), "keys"), actual)
        with self.assertRaises(ValueError):
            key_response(cue, votes[:3], "keys")

    def test_chooser_plays_two_differentiable_rows_for_each_reading(self):
        z = torch.arange(8 * 64 * 6).view(-1, 6).float().requires_grad_()
        codes = route_codes(z)
        torch.testing.assert_close(codes[0], 0.84 * z[0] + 0.16 * z[-1])
        torch.testing.assert_close(codes.sum(0), z.sum(0))
        codes[0::64].sum().backward()
        grad = z.grad.view(8, 64, 6)
        self.assertFalse(grad[:, 1:-1].any())
        torch.testing.assert_close(grad[:, 0], torch.full((8, 6), 0.84))
        torch.testing.assert_close(grad[:, -1], torch.full((8, 6), 0.16))

    def test_chooser_sees_two_way_margins_and_restores_runner_up_choices(self):
        data = torch.eye(12)[:8, None, :].repeat(1, 2, 1)
        data[:, 0, 11] = 1.7
        data.requires_grad_()
        observations = intervals(data, "preference")
        self.assertEqual(observations.shape, (2, 70))
        self.assertGreater(float(observations[0, -4].detach()), 0.97)
        self.assertLess(float(observations[1, -4].detach()), 0.01)
        self.assertLess(float(observations[0, -3].detach()), 0.01)
        torch.testing.assert_close(
            observations, intervals(data.flip(0) + 0.2, "preference")
        )
        torch.testing.assert_close(
            observations[:, -4:], intervals(data.flip(-1), "preference")[:, -4:]
        )
        quiet = intervals(torch.zeros_like(data), "preference")
        torch.testing.assert_close(quiet[:, -4:], torch.full((2, 4), 1 / 12))
        self.assertFalse(quiet[:, :-4].any())
        observations.square().mean().backward()
        self.assertTrue(torch.isfinite(data.grad).all())
        self.assertTrue(data.grad.abs().max() > 0)
        for mode in ("blank", "intervals", "correlation", "proximity"):
            self.assertEqual(intervals(data, mode).shape, (2, 70))
        with self.assertRaisesRegex(ValueError, "compatible"):
            intervals(data[..., :8], "preference")

    def test_runoff_remembers_which_two_choices_belong_together(self):
        # Two pairs of routes exchange runners-up. The frequencies of
        # first and second choices are individually identical.
        scores = torch.tensor([[4.0, 2.0, 0.0, 0.0], [0.0, 0.0, 4.0, 2.0]])
        x = torch.zeros(8, 2, 12)
        x[:, 0, :4] = scores.repeat(4, 1)
        x[:, 1, :4] = x[:, 0, [0, 3, 2, 1]]
        x.requires_grad_()
        m = intervals(x, "runoff")
        self.assertEqual(m.shape, (2, 70))
        torch.testing.assert_close(
            m[:, -4:],
            torch.tensor([[1.0, 0.5, 1.0, 0.5]]).repeat(2, 1),
            atol=5e-6,
            rtol=1e-5,
        )
        self.assertGreater(float(m[0, 0].detach()), 0.70)
        self.assertLess(float(m[1, 0].detach()), 0.002)
        torch.testing.assert_close(m, intervals(x.flip(0) - 0.5, "runoff"))
        # The 66 unordered events exhaust one unit of probability.
        torch.testing.assert_close((m[:, :-4].square() - 1e-6).sum(1), torch.ones(2))
        m.sum().backward()
        self.assertTrue(torch.isfinite(x.grad).all())
        self.assertTrue(x.grad.abs().max() > 0)
        extremes = (x.detach() * 500).requires_grad_()
        intervals(extremes, "runoff").sum().backward()
        self.assertTrue(torch.isfinite(extremes.grad).all())
        with self.assertRaisesRegex(ValueError, "compatible"):
            intervals(x[..., :8], "runoff")

    def test_rank_votes_see_the_fifth_contender_without_hard_sorting(self):
        scores = torch.arange(12.0) * 5
        x = scores.expand(8, 1, -1).clone()
        # Half the styles swap fourth and fifth. First through third
        # never change. Each individual performance is decisive.
        x[4:, 0, 7:9] = x[4:, 0, 7:9].flip(-1)
        from_shows = intervals(x, "order")
        self.assertEqual(from_shows.shape, (1, 70))
        rows = from_shows[0, :60].view(5, 12)
        torch.testing.assert_close(rows[:3], torch.eye(12).flip(0)[:3])
        torch.testing.assert_close(rows[3:, 7:9], torch.full((2, 2), 0.5))
        torch.testing.assert_close(from_shows[0, 60:65], torch.ones(5))
        torch.testing.assert_close(from_shows[0, -2:], torch.full((2,), 3 / 7))
        x[:, 0, 7:9] = 37.5
        tied = intervals(x, "order")
        torch.testing.assert_close(tied[0, :60], rows.flatten())
        torch.testing.assert_close(tied[0, 63:65], torch.full((2,), 0.5))
        torch.testing.assert_close(tied[0, -2:], torch.full((2,), 0.5))
        with self.assertRaisesRegex(ValueError, "compatible"):
            intervals(x[..., :8], "order")

    def test_rank_votes_are_symmetric_in_styles_and_have_finite_gradients(self):
        g = torch.Generator().manual_seed(913)
        x = torch.randn((8, 9, 12), generator=g, dtype=torch.float64)
        x[:, 0] = 0
        x[:, 1] *= 1000
        x.requires_grad_()
        scores = intervals(x, "order")
        first = scores[:, :60].reshape(-1, 5, 12)
        torch.testing.assert_close(first.sum(-1), torch.ones_like(first[..., 0]))
        torch.testing.assert_close(first[0], torch.full_like(first[0], 1 / 12))
        torch.testing.assert_close(scores, intervals(x.flip(0) - 0.5, "order"))
        moved = intervals(x.roll(1, -1), "order")
        torch.testing.assert_close(moved[:, :60], first.roll(1, -1).flatten(1))
        torch.testing.assert_close(moved[:, 60:], scores[:, 60:])
        scores.square().sum().backward()
        self.assertTrue(torch.isfinite(x.grad).all())
        self.assertGreater(x.grad.abs().max().item(), 0)

    def test_interval_channels_detect_changes_hidden_by_packed_summaries(self):
        # Leave mean, spread, first and second observations unchanged.
        # The last six takes can still exchange all their right hands.
        x = torch.tensor([0.0, 0.0, 1, -1, 1, -1, 1, -1])
        a = x.reshape(8, 1, 1).expand(-1, 2, 8).clone()
        b = a.clone()
        b[:, :, 1::2].neg_()
        torch.testing.assert_close(a[:2], b[:2])
        torch.testing.assert_close(a.mean(0), b.mean(0))
        torch.testing.assert_close(a.std(0), b.std(0))
        both = intervals(a, "intervals")
        self.assertEqual(both.shape, (2, 32))
        self.assertTrue((both[:, 0] > 0.1).all())
        self.assertTrue((intervals(b, "intervals")[:, 0] < -0.1).all())
        torch.testing.assert_close(intervals(a, "proximity"), intervals(b, "proximity"))
        torch.testing.assert_close(
            both, intervals(a, "proximity") + intervals(a, "correlation")
        )
        torch.testing.assert_close(intervals(b, "blank"), torch.zeros_like(both))

    def test_intervals_expose_crowding_with_identical_moments(self):
        # Both clouds have exactly the same covariance and the same
        # first two readings. Six more styles sit on two or six seats.
        a = torch.tensor([0.0, 0.0, 1, -1, 1, -1, 1, -1])
        b = torch.tensor([0.0, 0.0, 1, -1, 2, -2, 3, -3])
        b = b * (a.norm() / b.norm())
        x = torch.stack((a, b), dim=1).unsqueeze(-1).repeat(1, 1, 8)
        x.requires_grad_(True)
        context = intervals(x, "intervals")
        torch.testing.assert_close(context[0, :28], context[1, :28])
        self.assertGreater(context[0, -4], context[1, -4] + 0.1)
        torch.testing.assert_close(context, intervals(x.flip(0), "intervals"))
        context.sum().backward()
        self.assertTrue(x.grad.isfinite().all())
        self.assertTrue((x.grad.abs().sum(0) > 0).all())
        with self.assertRaises(ValueError):
            intervals(x[:2], "intervals")

    def test_style_rate_exposes_an_exchange_of_velocities(self):
        draws = torch.tensor([-1.0, -0.3, 0.3, 1.0]).view(4, 1, 1)
        speed = draws * 0.34
        swapped = speed.flip(0)
        torch.testing.assert_close(speed.mean(0), swapped.mean(0))
        torch.testing.assert_close(speed.std(0), swapped.std(0))
        self.assertTrue((style_rate(draws, speed) > 0).all())
        torch.testing.assert_close(
            style_rate(draws, speed), -style_rate(draws, swapped)
        )
        same = draws.clone().fill_(1).requires_grad_()
        style_rate(same, speed).sum().backward()
        self.assertTrue(torch.isfinite(same.grad).all())

    def test_tension_keeps_silence_and_hears_direction_and_material(self):
        cue = torch.zeros(4, 16)
        cue[:, 12] = torch.tensor([-0.5, 0.5, -0.5, 0.5])
        cue[:, 13:15] = torch.stack((cue[:, 12].sign(), torch.zeros(4)), 1)
        cue[2:, 15] = 0.7
        self.assertFalse(listening_view(cue, "tension").any())
        cue[:, 0], cue[:, 8] = 0.45, 0.32
        observed = listening_view(cue, "tension")
        self.assertEqual(observed.shape, (4, 4))
        self.assertGreater(float(observed[2, 0]), float(observed[0, 0]))
        torch.testing.assert_close(observed[::2, 2], -observed[1::2, 2])

    def test_a_front_can_cross_one_brightness_edge_at_three_speeds(self):
        cue = torch.zeros(2, 16)
        cue[:, :3] = 0.32
        cue[:, 13] = torch.tensor([-0.4, 0.4])
        change = listening_view(cue, "front").diff(dim=0)
        self.assertGreater(float(change[0, 0]), 0)
        self.assertLess(float(change[0, 2]), 0)
        self.assertEqual(change[0, 1].item(), 0)
        self.assertEqual(change[0, 3].item(), 0)
        self.assertFalse(listening_view(cue, "control").any())

    def test_route_cue_has_both_endpoints_and_hears_only_the_interior(self):
        a = torch.arange(4) / 4
        b = -a
        cue = torch.cat((a, b, torch.ones(4), torch.zeros(4))).repeat(3, 1)
        cue[:, 12] = torch.tensor([-1.0, 0.0, 1.0])
        route = listening_view(cue, "route")
        torch.testing.assert_close(route[0], a)
        torch.testing.assert_close(route[-1], b)
        self.assertGreater(route[1].norm(), 0)
        cue[:, 8:12] = 0
        torch.testing.assert_close(listening_view(cue, "route")[1], torch.zeros_like(a))
        self.assertFalse(listening_view(cue, "control").any())

    def test_separate_critic_reconstructs_exact_features_and_keeps_velocity_on_the_observed_side(
        self,
    ):
        for extra in (0, 8):
            d = PairedJudge(torch.nn.Identity())
            d.draw_width = 32
            d.rate_width = 32 + extra
            joined = torch.arange((88 + extra) * 5, dtype=torch.float32).reshape(5, -1)
            y, c = d.separate(joined)
            self.assertEqual(y.shape, (5, 48 + extra))
            self.assertEqual(c.shape, (5, 40))
            torch.testing.assert_close(c[:, :16], joined[:, :16])
            torch.testing.assert_close(c[:, 16:32], joined[:, 48:64])
            torch.testing.assert_close(c[:, 32:], joined[:, -8:])
            torch.testing.assert_close(d(y, c), joined, atol=0, rtol=0)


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
