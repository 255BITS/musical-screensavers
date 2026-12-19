"""Controls for the grouped discriminator and the music/pose comparison."""

import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

import torch
from audit_arrangements import alignment, performance, statistics, weights
from audit_flight import curve_stats, trajectory_error
from compare_gallery import Candidate, challenge, select
from dynamics import Neighborhood, phrase_pairs

from radio import phrases


class ListeningTests(unittest.TestCase):
    def test_whole_excerpts_are_sampled_without_shuffling_or_trimming(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root, "sound.bin")
            matrix = torch.linspace(-1, 1, 800 * 4).view(800, 4)
            path.write_bytes(matrix.numpy().tobytes())
            cues = performance(path)
            self.assertEqual(cues.shape, (768, 4))
            torch.testing.assert_close(cues[[0, -1]], matrix[[0, -1]])
            self.assertTrue((cues[1:] > cues[:-1]).all())
            for bad in (
                b"",
                b"x" * 15,
                torch.full((4,), float("nan")).numpy().tobytes(),
            ):
                path.write_bytes(bad)
                with self.assertRaises(ValueError):
                    performance(path)


class NeighborhoodTests(unittest.TestCase):
    def test_named_temperatures_match_the_runtime_races(self):
        rows = torch.tensor([[0.0, 0.0, 0.0, 0.0], [0.6, 0.0, 0.0, 0.0]])
        cue = rows[:1]
        for key, temperature in [
            ("setlist", 0.225),
            ("mischief", 0.85),
            ("overture", 0.276),
            ("carillon", 0.276),
        ]:
            expected = torch.softmax(torch.tensor([0.0, -0.36 / temperature]), 0)
            torch.testing.assert_close(weights(rows, cue, key)[0], expected)
        for key in ["musicbox", "koi"]:
            torch.testing.assert_close(weights(rows, cue, key), weights(rows, cue))

    def test_batches_have_no_information_about_adjacent_probes(self):
        rng = torch.Generator().manual_seed(71)
        points = torch.randn(64, 8, generator=rng)
        other = torch.randn(64, 8, generator=rng)
        metrics = Neighborhood()
        first = metrics(points)
        stack = metrics(torch.cat([points, other, points]))
        self.assertEqual(first.shape, (64, 18))
        torch.testing.assert_close(first, stack[:64])
        torch.testing.assert_close(first, stack[-64:])
        torch.testing.assert_close(metrics(other), stack[64:-64])
        with self.assertRaises(ValueError):
            metrics(torch.cat((points, other[:3])))

    def test_octets_cannot_compare_points_from_the_next_group(self):
        rng = torch.Generator().manual_seed(72)
        a = torch.rand(64, 8, generator=rng)
        grouped = Neighborhood("octet")(a)
        torch.testing.assert_close(
            grouped, torch.cat([Neighborhood()(row) for row in a.split(8)])
        )
        self.assertFalse(torch.equal(grouped[:, -2:], Neighborhood()(a)[:, -2:]))

    def test_all_rows_get_differentiable_permutation_equivariant_features(self):
        rng = torch.Generator().manual_seed(422)
        x = torch.rand(64, 12, generator=rng, requires_grad=True)
        shuffle = torch.randperm(len(x), generator=rng)
        out = Neighborhood()(x)
        torch.testing.assert_close(Neighborhood()(x[shuffle]), out[shuffle])
        out[:, -2:].mean().backward()
        self.assertTrue(torch.isfinite(x.grad).all())
        self.assertTrue((x.grad.norm(dim=1) > 0).all())

    def test_weighted_density_changes_only_two_discriminator_features(self):
        x = torch.rand(64, 8, generator=torch.Generator().manual_seed(661))
        original = Neighborhood()(x)
        for name, weight in [("slender", 0.025), ("filament", 0.06)]:
            result = Neighborhood(name)(x)
            torch.testing.assert_close(original[:, :-2], result[:, :-2])
            torch.testing.assert_close(original[:, -2:] * weight, result[:, -2:])

    def test_closest_poses_change_one_channel_in_local_batches(self):
        rng = torch.Generator().manual_seed(162)
        x = torch.rand(128, 12, generator=rng, requires_grad=True)
        for suffix, base in (("", "neighbors"), ("-cross", "cross")):
            old = Neighborhood(base)(x)
            sensitive = Neighborhood("peak" + suffix)(x)
            for mode in ("peak", "peak-scaled", "gain"):
                d = Neighborhood(mode + suffix)
                rows = d(x)
                independent = torch.cat([d(group) for group in x.split(64)])
                torch.testing.assert_close(rows, independent)
                self.assertEqual(rows.shape, old.shape)
                torch.testing.assert_close(old[:, :25], rows[:, :25])
                torch.testing.assert_close(old[:, 26:], rows[:, 26:])
                expect = old if mode == "gain" else sensitive
                torch.testing.assert_close(
                    rows[:, 25], expect[:, 25] * (1 if mode == "peak" else 1.55)
                )
            diffs = x[0] - x[1:64]
            weights = torch.exp(-8 * diffs.square().mean(1))
            torch.testing.assert_close(sensitive[0, 25], weights.norm(p=6))
            self.assertLess(
                float(sensitive[0, 25].detach()), float(old[0, 25].detach())
            )
            sensitive[:, 25].mean().backward()
        self.assertTrue(torch.isfinite(x.grad).all())
        self.assertTrue(torch.all(x.grad.norm(dim=-1) > 0))

    def test_a_shell_cannot_hide_a_close_pair(self):
        # Six entries at affinity 1/sqrt(6) have the same second norm
        # as one neighbour at unit affinity. Their sixth norms differ.
        x = torch.full((2, 64, 12), 8.0)
        x[:, 0] = 0
        x[0, 1] = 0
        x[1, 1:7] = (torch.log(torch.tensor(6.0)) / 16).sqrt()
        old = Neighborhood("cross")(x.flatten(0, 1))[::64, 25]
        near = Neighborhood("peak-cross")(x.flatten(0, 1))[::64, 25]
        torch.testing.assert_close(old[0], old[1])
        self.assertGreater(near[0].item(), 1.7 * near[1].item())

    def test_listening_replays_the_row_race_without_itself(self):
        points = torch.rand(64, 12, generator=torch.Generator().manual_seed(842))
        for name in ("medusa", "mischief", "setlist"):
            view = Neighborhood("listening", name)(points)
            blank = Neighborhood("silent", name)(points)
            torch.testing.assert_close(view[:, :-16], blank[:, :-16])
            self.assertFalse(blank[:, -16:].any())
            for i in (0, 19, 63):
                other = torch.cat((points[:i], points[i + 1 :]))
                center, spread = statistics(other, points[i : i + 1, :4], name)
                torch.testing.assert_close(view[i, -16:-8], points[i, 4:] - center[0])
                torch.testing.assert_close(
                    view[i, -8:], (spread[0].square() + 1e-6).sqrt()
                )

    def test_answer_changes_the_question_on_the_same_other_styles(self):
        rng = torch.Generator().manual_seed(58)
        points = 2 * torch.rand(64, 12, generator=rng) - 1
        for name in ("medusa", "setlist"):
            reply = Neighborhood("answer", name)(points)[:, -16:]
            for i in (0, 17, 63):
                other = torch.cat((points[:i], points[i + 1 :]))
                for j, change in enumerate(((0, 0.32, 0, 0), (0, 0, 0.3, 0.21))):
                    delta = torch.tensor(change)
                    queries = torch.stack(
                        [points[i, :4] + delta, points[i, :4] - delta]
                    ).clamp(-1, 1)
                    main, _ = statistics(other, queries, name)
                    torch.testing.assert_close(
                        reply[i, 8 * j : 8 * (j + 1)],
                        main[0] - main[1],
                        atol=2e-6,
                        rtol=1e-5,
                    )

    def test_sensitivity_matches_replaying_the_listener_at_neighbouring_cues(self):
        rng = torch.Generator().manual_seed(388)
        rows = 2 * torch.rand(64, 12, generator=rng, dtype=torch.float64) - 1
        rows[:3, 0] = torch.tensor([-0.83, -0.16, 0.71])
        delta = 1e-5 * torch.eye(4, dtype=rows.dtype)
        for name in ("medusa", "setlist"):
            view = Neighborhood("sensitivity", name)(rows)
            for i in (0, 1, 2):
                others = torch.cat([rows[:i], rows[i + 1 :]])
                plus, _ = statistics(others, rows[i, :4] + delta, name)
                minus, _ = statistics(others, rows[i, :4] - delta, name)
                torch.testing.assert_close(
                    view[i, -32:].view(4, 8),
                    0.25 * (plus - minus) / (2e-5),
                    atol=2e-8,
                    rtol=1e-6,
                )
            # The anchor's pose must never contribute to its own prediction.
            replaced = rows.clone()
            replaced[1, 4:] *= -1
            again = Neighborhood("sensitivity", name)(replaced)
            torch.testing.assert_close(again[1, -32:], view[1, -32:])

    def test_phrasing_plays_recorded_cues_across_the_other_rows(self):
        questions = phrase_pairs()
        self.assertEqual(questions.shape, (2, 4, 4))
        q = questions.flatten(0, 1)
        codes = phrases()
        self.assertTrue((q[:, None] == codes[None]).all(-1).any(-1).all())
        low, high = questions.diagonal(dim1=1, dim2=2)
        self.assertTrue((low < high).all())
        rows = torch.rand(64, 12, generator=torch.Generator().manual_seed(3351)) * 2 - 1
        for name in ("medusa", "setlist"):
            view = Neighborhood("phrasing", name)
            result = view(rows)[:, -32:]
            for i in (0, 17, 63):
                others = torch.cat((rows[:i], rows[i + 1 :]))
                center, _ = statistics(others, q, name)
                torch.testing.assert_close(
                    result[i], (center[4:] - center[:4]).flatten(), atol=3e-6, rtol=1e-5
                )
                varied = rows.clone()
                varied[i] = 30
                torch.testing.assert_close(result[i], view(varied)[i, -32:])
        # A dominant row can still be left out without a division by zero.
        rows *= 20
        rows[0, :4] = q[0]
        self.assertTrue(torch.isfinite(view(rows)).all())

    def test_two_voices_are_weighted_as_distinct_draws_at_one_cue(self):
        rng = torch.Generator().manual_seed(92431)
        rows = torch.rand((64, 12), generator=rng, dtype=torch.float64) * 2 - 1
        for name in ("setlist", "medusa"):
            model = Neighborhood("voicing", name)
            observed = model(rows)
            self.assertEqual(observed.shape, Neighborhood("null32", name)(rows).shape)
            others = rows[1:]
            p = weights(others, rows[:1, :4], name).flatten()
            poses = others[:, 4:]
            residual = poses - (p @ poses)
            cov = (residual.T * p) @ residual
            i, j = torch.triu_indices(8, 8, 1)
            pairs = torch.triu_indices(len(poses), len(poses), 1)
            a, b = pairs
            mass = p[a] * p[b]
            delta = (poses[a] - poses[b]).square().mean(1)
            expected = torch.stack(
                [
                    mass @ torch.exp(-delta / w**2) / mass.sum()
                    for w in (0.075, 0.15, 0.3, 0.6)
                ]
            )
            torch.testing.assert_close(observed[0, -4:], expected)
            torch.testing.assert_close(
                observed[0, -32:-4],
                2 * cov[i, j] / (0.01 + 0.5 * (cov[i, i] + cov[j, j])).sqrt(),
            )
            moved = rows.clone()
            moved[0, 4:] = 0
            torch.testing.assert_close(model(moved)[0, -32:], observed[0, -32:])
            tied = torch.zeros_like(rows, requires_grad=True)
            probes = torch.cat((rows, tied))
            stack = model(probes)
            torch.testing.assert_close(stack[:64], observed)
            torch.testing.assert_close(
                stack[64:, -4:], torch.ones_like(stack[64:, -4:])
            )
            stack[:, -32:].sum().backward()
            self.assertTrue(torch.isfinite(tied.grad).all())

    def test_new_views_are_local_and_can_reject_coincident_neighbours(self):
        rng = torch.Generator().manual_seed(311)
        for feature, control, width in (
            ("listening", "silent", 12),
            ("answer", "silent", 12),
            ("sensitivity", "null32", 12),
            ("phrasing", "null32", 12),
            ("curvature", "flat", 8),
        ):
            x = torch.rand(64, width, generator=rng, requires_grad=True)
            shuffle = torch.randperm(64, generator=rng)
            view = Neighborhood(feature)
            observed = view(x)
            start = observed.shape[1] - (32 if control == "null32" else 16)
            torch.testing.assert_close(
                observed[:, :start], Neighborhood(control)(x)[:, :start]
            )
            torch.testing.assert_close(view(x[shuffle]), observed[shuffle])
            stack = view(torch.cat((x, torch.zeros_like(x))))
            torch.testing.assert_close(observed, stack[:64])
            self.assertLess(stack[64:, start:].abs().max().item(), 0.002)
            observed[:, start:].square().mean().backward()
            self.assertTrue(torch.isfinite(x.grad).all())
            self.assertTrue((x.grad.norm(dim=1) > 0).all())

    def test_cubic_speed_uses_the_whole_route(self):
        path = torch.zeros(2, 4, 3)
        path[0, :, 1] = torch.arange(4.0)
        straight, still = curve_stats(path)
        torch.testing.assert_close(straight, torch.tensor([3.0, 3.0, 0.0]))
        self.assertFalse(still.any())
        self.assertFalse(trajectory_error(path, path.flip(0)).any())

    def test_flight_geometry_stays_inside_each_trajectory(self):
        # Unit steps along X, Y and Z. All dot products vanish. The two
        # cross products (new velocity × previous) point along -Z and -X.
        path = torch.tensor(
            [[0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 1.0]]
        )
        examples = torch.cat([path, torch.zeros(63, 12)]).requires_grad_()
        for name in ("curves", "arcs", "accord", "chords"):
            result = Neighborhood(name)(examples)
            row = result[0, 26:]
            self.assertFalse(result[1:, 26:].any())
            if name in ("curves", "arcs"):
                self.assertEqual(len(row), 15)
                torch.testing.assert_close(row[:4], torch.arange(4.0))
                torch.testing.assert_close(
                    row[4:7], torch.full((3,), 0.57 if name == "arcs" else 1.0)
                )
                self.assertFalse(row[7:9].any())
                turns = torch.tensor([0.0, 0.0, -1.0, -1.0, 0.0, 0.0])
                torch.testing.assert_close(
                    row[9:], turns * (0.63 if name == "arcs" else 1.0)
                )
            else:
                self.assertEqual(len(row), 66)
                self.assertEqual(int((row > 0).sum()), 15)
            row.sum().backward()
            self.assertTrue(torch.isfinite(examples.grad).all())
            self.assertFalse(examples.grad[1:].any())

    def test_cross_pairs_only_the_music_and_pose_in_the_same_row(self):
        rng = torch.Generator().manual_seed(642)
        x = torch.rand(128, 12, generator=rng, requires_grad=True)
        out = Neighborhood("cross")(x)
        self.assertEqual(out.shape, (128, 58))
        torch.testing.assert_close(out[:, :26], Neighborhood()(x))
        stronger = Neighborhood("forte")(x)
        torch.testing.assert_close(stronger[:, :26], out[:, :26])
        torch.testing.assert_close(stronger[:, 26:], out[:, 26:] * 2.4)
        products = out[:, 26:].view(-1, 4, 8)
        for i in range(4):
            torch.testing.assert_close(products[:, i], x[:, i : i + 1] * x[:, 4:])
        products.sum().backward()
        self.assertTrue((x.grad > 0).all())
        with self.assertRaises(ValueError):
            Neighborhood("cross")(x[:, :8])

    def test_control_masks_never_change_the_other_features(self):
        x = torch.randn(64, 12, generator=torch.Generator().manual_seed(19))
        full = Neighborhood()(x)
        for mode in ["matched", "moments", "density"]:
            masked = Neighborhood(mode)(x)
            self.assertEqual(full.shape, masked.shape)
            torch.testing.assert_close(masked[:, :12], x)
            self.assertTrue(
                torch.equal(masked[:, 12:24], full[:, 12:24])
                if mode == "moments"
                else not masked[:, 12:24].any()
            )
            self.assertTrue(
                torch.equal(masked[:, 24:], full[:, 24:])
                if mode == "density"
                else not masked[:, 24:].any()
            )
        with self.assertRaises(ValueError):
            Neighborhood("misspelled")

    def test_coincident_points_look_denser_than_separated_ones(self):
        repeated = torch.zeros(64, 8)
        separate = torch.linspace(-1, 1, 64)[:, None].expand_as(repeated)
        dense = Neighborhood()(repeated)
        loose = Neighborhood()(separate)
        self.assertTrue((dense[:, -2:] > loose[:, -2:]).all())
        # A single sample has nobody else to match, even itself.
        self.assertEqual(Neighborhood()(separate[:1])[0, -2].item(), 0)


class SelectionTests(unittest.TestCase):
    def test_response_breaks_a_coverage_tie_without_looking_at_test_error(self):
        old = Candidate(
            Path("."), 6, 0.12, 3800, 0.095, 0.1, 1.21, 0.93, 0.48, (0.9, 0.14, 0.13)
        )
        less = Candidate(
            Path("."), 6, 0.04, 1600, 0.035, 0.003, 1.05, 0.98, 0.84, (0.79, 0.17, 0.08)
        )
        more = replace(less, width=8, test=0.05, response=(0.94, 0.09, 0.06))
        self.assertIs(select(old, [less, more]), more)
        self.assertEqual(
            challenge(replace(more, response=(0.84, 0.01, 0.01)), old), ("forte",)
        )
        self.assertFalse(challenge(replace(more, response=(0.85, 0.01, 0.01)), old))
        point = replace(old, response=None)
        self.assertEqual(challenge(point, point), ("moments", "octet"))
        self.assertFalse(challenge(replace(point, rank=0.01), point))
        self.assertIs(select(old, [less, replace(more, spacing=0.44)]), less)
        self.assertIs(select(old, [replace(more, gap=1.25)]), old)
        self.assertIs(select(old, [replace(more, response=(0.2, 0.6, 0.7))]), old)
        with self.assertRaises(ValueError):
            select(old, [less, replace(more, steps=2700)])
        with self.assertRaises(ValueError):
            select(old, [less, replace(more, response=None)])


class ArrangementTests(unittest.TestCase):
    def test_marginals_alone_do_not_encode_the_response(self):
        rng = torch.Generator().manual_seed(119)
        sound = torch.rand(2400, 4, generator=rng) * 2 - 1
        pose = torch.cat([sound, sound.square()], 1)
        rows = torch.cat([sound, pose], 1)
        cues = sound[::4]
        w = weights(rows, cues)
        torch.testing.assert_close(w.sum(1), torch.ones(len(cues)))
        center, _ = statistics(rows, cues)
        self.assertAlmostEqual(alignment(center, center), 1.0, places=5)
        self.assertEqual(alignment(center, torch.ones_like(center)), 0.0)
        scrambled = pose[torch.randperm(len(rows), generator=rng)]
        self.assertLess(abs(alignment(center, w @ scrambled)), 0.23)

    def test_matching_the_average_does_not_ensure_local_variation(self):
        on = torch.ones(64, 4)
        sound = torch.cat([on, -on])
        style = torch.arange(128).remainder(2).float() * 2 - 1
        expressive = sound + 0.7 * style[:, None]
        a, b = statistics(torch.cat([sound, expressive], 1), sound)
        x, y = statistics(torch.cat([sound, sound], 1), sound)
        torch.testing.assert_close(a, x)
        self.assertGreater(b.mean().item(), 0.67)
        self.assertLess(y.mean().item(), 0.001)


if __name__ == "__main__":
    unittest.main()
