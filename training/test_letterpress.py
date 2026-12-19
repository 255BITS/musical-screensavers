"""Separation, edge sampling and missing-stroke controls for the type archive."""

import unittest

import numpy as np
import torch
from inkcheck import islands, prefixes
from inktrace import bars
from letterpress import (
    RANKS,
    Mark,
    footprint,
    printed,
    relief,
    screen_angles,
    section,
    stroke_axes,
    stroke_ranks,
)


class InkTests(unittest.TestCase):
    def setUp(self):
        self.bars = np.zeros((48, 48), dtype=np.uint8)
        self.bars[:, :14] = self.bars[:, 34:] = 255

    def test_signed_batch_response_keeps_the_same_width_and_input_positions(self):
        ink = self.bars.T
        x = torch.linspace(-0.84, 0.84, 64)
        y = torch.full_like(x, -0.66)
        upper = torch.stack((x, y), 1)
        mixed = upper.clone()
        mixed[32:, 1].neg_()
        a, b, c = [
            Mark(ink, None, critic=view).observation()
            for view in ("relief", "balance", "local-balance")
        ]
        first, second = b(upper), b(mixed)
        self.assertEqual(first.shape, (64, 7))
        torch.testing.assert_close(second[:, :2], mixed)
        torch.testing.assert_close(second[:, 4:], a(mixed)[:, 4:])
        torch.testing.assert_close(c(upper)[0], c(mixed)[0])
        self.assertGreater(float(second[0, 3] - first[0, 3]), 0.3)
        torch.testing.assert_close(second.flip(0), b(mixed.flip(0)))
        # A shared lean has a finite gradient on both sides of the gap.
        mixed.requires_grad_()
        b(mixed)[0, 3].backward()
        self.assertTrue(torch.isfinite(mixed.grad).all())
        self.assertTrue((mixed.grad[1:, 1] > 0).all())

    def test_unique_particles_can_still_lose_an_entire_bar(self):
        points = np.column_stack((np.linspace(-0.81, 0.81, 2048), np.full(2048, -0.7)))
        result = bars(self.bars.T, points)
        self.assertEqual(
            (result["distinct"], result["top"], result["bottom"]), (2048, 2048, 0)
        )
        points[::2, 1] = 0.7
        points[0, 1] = 0.0
        points[1, 0] = 1.0
        result = bars(self.bars.T, points)
        self.assertEqual(
            (result["top"], result["bottom"], result["outside"]), (1023, 1023, 2)
        )
        with self.assertRaisesRegex(ValueError, "separated"):
            bars(self.bars, points)

    def test_real_width_survives_rotation_and_detects_a_folded_stroke(self):
        x = torch.linspace(-0.8, 0.8, 64, dtype=torch.float64)
        line = torch.stack((x, 0.5 * x), 1)
        thick = line.clone()
        thick[::2, 1] += 0.086
        strip = section(thick)
        self.assertLess(section(line)[:, 4:].abs().max(), 1e-10)
        self.assertGreater(strip[:, 4:].mean(), 0.003)
        torch.testing.assert_close(section(thick + 0.28), strip)
        torch.testing.assert_close(
            section(torch.stack((thick[:, 1], -thick[:, 0]), 1)), strip
        )
        shuffled = torch.arange(64).roll(4)
        torch.testing.assert_close(section(thick[shuffled]), strip[shuffled])
        tied = torch.zeros_like(thick)
        stack = torch.cat((line, thick, tied)).requires_grad_()
        actual = section(stack)
        torch.testing.assert_close(actual[64:128], strip)
        actual.square().mean().backward()
        self.assertTrue(torch.isfinite(stack.grad).all())
        self.assertGreater(stack.grad[64:128].abs().mean(), 0)
        with self.assertRaisesRegex(ValueError, "64"):
            section(stack[:-1])

    def test_relief_exposes_a_thin_diagonal_and_preserves_the_isotropic_budget(self):
        mask = np.eye(24, dtype=np.uint8) * 255
        center, matrix = relief(mask)
        self.assertGreater(
            matrix[0, 0] - matrix[0, 1], 5 * (matrix[0, 0] + matrix[0, 1])
        )
        np.testing.assert_allclose(matrix, matrix.T, atol=1e-7)
        other, transposed = relief(self.bars.T)
        order = [1, 0, 4, 3, 2]
        _, bars = relief(self.bars)
        np.testing.assert_allclose(transposed, bars[order][:, order], atol=1e-6)
        self.assertTrue(np.isfinite(center).all() and np.isfinite(other).all())
        with self.assertRaises(ValueError):
            relief(np.zeros_like(mask))
        x = (torch.arange(24) + 0.5) * (1.7 / 24) - 0.85
        data = torch.stack((x, x), 1).requires_grad_()
        live, control, blank = [
            Mark(mask, None, critic=mode).observation()(data)
            for mode in ("relief", "plain-relief", "blank-relief")
        ]
        torch.testing.assert_close(live[:, :2], data)
        self.assertFalse(blank[:, 2:].any())
        torch.testing.assert_close(
            live[:, 2:].square().mean(), control[:, 2:].square().mean()
        )
        live.square().mean().backward()
        self.assertTrue(torch.isfinite(data.grad).all())

    def test_cubic_view_resolves_three_strips_under_rotation(self):
        from train import network

        shape = np.zeros((65, 65), dtype=np.uint8)
        shape[[6, 32, 58]] = 255
        center, matrix = relief(shape, cubic=True)
        levels = (np.arange(65) + 0.5) * (1.7 / 65) - 0.85
        a = levels[58]
        # y³ − a²y vanishes on all three horizontal strokes.
        direction = np.zeros(9)
        direction[1], direction[-1] = -(a**2), 1
        np.testing.assert_allclose(
            matrix @ direction, 0.16 / 0.03 * direction, atol=1e-6
        )
        order = [1, 0, 4, 3, 2, 8, 7, 6, 5]
        turned, transform = relief(shape.T, cubic=True)
        np.testing.assert_allclose(turned, center[order], atol=1e-6)
        np.testing.assert_allclose(transform, matrix[order][:, order], atol=1e-6)
        hands = [Mark(shape, None, critic=k) for k in ("cubic", "plain-cubic")]
        x, y = np.nonzero(shape.T)
        points = torch.tensor(
            np.stack([levels[x], levels[y]], 1), dtype=torch.float32, requires_grad=True
        )
        left, right = [hand.observation()(points) for hand in hands]
        for hand, v in zip(hands, (left, right), strict=True):
            self.assertEqual(v.shape, (195, 11))
            torch.testing.assert_close(v[:, :2], points)
            self.assertEqual(hand.make_critic(network)(v).shape, (195, 1))
        torch.testing.assert_close(
            left[:, 2:].square().mean(), right[:, 2:].square().mean()
        )
        left[:, 2:].square().mean().backward()
        self.assertTrue(torch.isfinite(points.grad).all())

    def test_crosswise_ranks_find_thinning_at_one_end_of_a_line(self):
        # Narrow the right half only. A global count misses which end
        # the coincident grains came from. The paper stays stationary.
        p = torch.tensor(
            [[v, h] for h in (-1.0, 1.0) for v in (-1.0, 1.0) for _ in range(16)]
        )
        p[32:, 0] = 0
        p.requires_grad_()
        view = stroke_ranks(p, torch.eye(2))
        self.assertEqual(view.shape, (64, 8))
        self.assertGreater(view[32:, 4].mean().item(), 0.45)
        self.assertLess(view[:32, 4].mean().item(), 0.25)
        self.assertLess(view[:16, 0].max().item(), 0)
        self.assertGreater(view[16:32, 0].min().item(), 0)
        self.assertGreater(
            view[32:, 4].mean().item(),
            stroke_ranks(p, torch.eye(2), local=False)[32:, 4].mean().item(),
        )
        torch.testing.assert_close(
            view, stroke_ranks(p.flip(0) + 0.25, torch.eye(2)).flip(0)
        )
        mixed = torch.cat((p, p.flip(0)))
        torch.testing.assert_close(stroke_ranks(mixed, torch.eye(2))[:64], view)
        view.square().mean().backward()
        self.assertTrue(torch.isfinite(p.grad).all())
        self.assertGreater(p.grad.abs().max().item(), 0)
        with self.assertRaisesRegex(ValueError, "64"):
            stroke_ranks(mixed[:-1], torch.eye(2))

    def test_the_bitmap_cannot_label_a_generated_grain(self):
        from train import network

        ink = np.eye(24, dtype=np.uint8) * 255
        a = stroke_axes(ink)
        self.assertTrue(np.isfinite(a).all())
        self.assertGreater(np.linalg.norm(a[:, 0]), 15 * np.linalg.norm(a[:, 1]))
        self.assertTrue(np.isfinite(stroke_axes(np.ones((1, 1)))).all())
        with self.assertRaises(ValueError):
            stroke_axes(np.zeros((3, 4)))
        data = torch.linspace(-0.8, 0.8, 64)[:, None].expand(-1, 2)
        critics = [
            Mark(ink, None, critic=k).make_critic(network)
            for k in (*RANKS, "blank-section")
        ]
        for net in critics:
            torch.testing.assert_close(net[0](data)[:, :2], data)
            for left, right in zip(
                net.parameters(), critics[-1].parameters(), strict=True
            ):
                torch.testing.assert_close(left, right, atol=0, rtol=0)
        # At constant normal displacement the centred grains tie.
        across, along = critics[:2]
        self.assertLess(across[0](data)[:, 2:6].abs().max().item(), 1e-5)
        self.assertGreater(along[0](data)[:, 2:6].abs().max().item(), 0.28)

    def test_section_control_keeps_the_same_critic_weights(self):
        from train import network

        a, b = [
            Mark(self.bars, None, critic=name) for name in ("section", "blank-section")
        ]
        self.assertFalse(a.observe or b.observe)
        live, empty = a.make_critic(network), b.make_critic(network)
        for x, y in zip(live.parameters(), empty.parameters(), strict=True):
            torch.testing.assert_close(x, y)
        pts = torch.randn(64, 2, generator=torch.Generator().manual_seed(34))
        for view in (live[0], empty[0]):
            torch.testing.assert_close(view(pts)[:, :2], pts)
        self.assertFalse(empty[0](pts)[:, 2:].any())
        self.assertTrue(live[0](pts)[:, 2:].any())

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

    def test_unknown_critic_cannot_be_silently_trained_as_polar(self):
        with self.assertRaisesRegex(ValueError, "Unknown mark critic"):
            Mark(self.bars, None, critic="typo")

    def test_screen_retains_frequencies_without_target_phase_or_intensity(self):
        waves = screen_angles(self.bars)
        self.assertEqual(waves.shape, (4, 2))
        np.testing.assert_array_equal(waves[:, 1], 0)
        np.testing.assert_array_equal(waves, screen_angles(np.roll(self.bars, 9, 1)))
        np.testing.assert_array_equal(waves, screen_angles(self.bars / 2))
        np.testing.assert_array_equal(waves[:, ::-1], screen_angles(self.bars.T))
        thin = self.bars[:4].copy()
        np.testing.assert_array_equal(waves, screen_angles(thin))
        self.assertEqual(thin.shape, (4, 48))
        with self.assertRaises(ValueError):
            screen_angles(np.zeros_like(self.bars))

    def test_transverse_control_turns_only_the_training_screen(self):
        screen, control = (
            Mark(self.bars, None, critic=mode).observation()
            for mode in ("screen", "transverse")
        )
        torch.testing.assert_close(screen.gain, control.gain)
        torch.testing.assert_close(
            screen.waves.norm(dim=0) * screen.gain, torch.full((4,), 1.20)
        )
        torch.testing.assert_close(
            (screen.waves * control.waves).sum(0), torch.zeros(4)
        )
        pts = torch.tensor([[0.31, 0.11], [0.31, -0.25]])
        torch.testing.assert_close(*screen(pts)[:, 2:].unbind())
        self.assertFalse(torch.equal(*control(pts)[:, 2:].unbind()))

    def test_training_views_change_no_point_or_learned_prior(self):
        points = torch.tensor([[0.1, 0.2], [-0.5, 0.75]], requires_grad=True)
        for name, channels in [
            ("flat", 4),
            ("ripple", 4),
            ("xy", 6),
            ("null4", 6),
            ("hatch", 10),
            ("screen", 10),
            ("transverse", 10),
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
                bool(gradient.abs().sum() > 0),
                name in ("ripple", "xy", "hatch", "screen", "transverse"),
            )
