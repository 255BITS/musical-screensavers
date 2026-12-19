"""Negative controls for cue leakage, conditional collapse and temporal drift."""

import gzip
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import torch
from audit_choices import compare, reference
from audition import load
from crossings import NAMES, PARTICLES, PATHS, Probe, cards, pairs, target


class CrossingTests(unittest.TestCase):
    def test_alternate_movements_use_a_common_history_and_disjoint_music(self):
        rng = torch.Generator().manual_seed(433)
        cues = torch.rand(23, 2, 16, generator=rng)
        cues[:, 1, :12] = cues[:, 0, :12]
        cues[0, 1] = cues[0, 0]
        styles = 2 * torch.rand(96, 6, generator=rng) - 1
        expected, blocked = reference(cues, styles)
        replay, fixed = reference(cues, styles, blocked)
        self.assertTrue(torch.equal(blocked, fixed))
        self.assertTrue(torch.equal(replay, expected))
        self.assertTrue(torch.equal(replay[0, 0], replay[0, 1]))
        scores = compare(replay, expected, blocked)
        self.assertEqual(scores["alternate"]["total_variation"], 0)
        self.assertGreater(scores["first"]["changed_by_music"], 0)
        replay[17, 1, 2, 1] = blocked[17, 1]
        with self.assertRaisesRegex(ValueError, "blocked"):
            compare(replay, expected, blocked)

    def test_no_ordered_pair_leaks_between_splits(self):
        train, valid, test = [
            set(map(tuple, pairs(p).tolist())) for p in ("train", "valid", "holdout")
        ]
        self.assertEqual((len(train), len(valid), len(test)), (2056, 350, 350))
        scenes = range(len(cards()))
        all_pairs = {(i, j) for i in scenes for j in scenes if i != j}
        self.assertEqual(train | valid | test, all_pairs)
        self.assertFalse(train & valid or valid & test or train & test)
        self.assertTrue(torch.equal(pairs("holdout"), pairs("reef")))

    def test_ignoring_style_can_hide_behind_perfect_alignment(self):
        rng = torch.Generator().manual_seed(26)
        prior = torch.randn(PARTICLES, 6, generator=rng)
        sound = torch.rand(128, 4, generator=rng) * 2 - 1
        for name in ["segue", *PATHS]:
            with (
                self.subTest(name=name),
                patch("crossings.observations", return_value=sound),
            ):
                probe = Probe(name, "holdout")

                def ignore_style(x, name=name):
                    return target(name, x[:, 6:], torch.zeros_like(x[:, :6]))

                bad = probe.check(ignore_style, prior)
                self.assertGreater(bad["aligned"], 0.999)
                self.assertLess(abs(bad["shuffled"]), 0.1)
                self.assertEqual(bad["variation"], 0)
                self.assertEqual(bad["spread_error"], 1)

    def test_counterpoint_follows_music_scene_and_anchor_without_rerolling(self):
        for name in ("counterpoint", "calligraphy"):
            with self.subTest(name=name):
                self.check_voice(name)

    def check_voice(self, name):
        # Keep all nine anchors on the same prior, as they are during playback.
        # Swapping one cue must move the drawing. Holding the cue fixed must
        # still allow different draws of the learned particle table.
        models = Path(__file__).resolve().parents[1] / "models"
        net, prior, meta = load(models, name, PARTICLES)
        self.assertGreater(meta["temporal"], 0)
        self.assertGreater(meta["gan_prior_shift"], 0.001)
        rng = torch.Generator().manual_seed(66)
        now = torch.rand(228, 16, generator=rng) * 2 - 1
        past = (now + 0.04 * torch.randn(now.shape, generator=rng)).clamp(-1, 1)
        with patch("crossings.observations", return_value=torch.cat((now, past), 1)):
            probe = Probe(name, "holdout")
        x, earlier = probe.x, probe.past
        self.assertTrue(torch.equal(x[:, -1], earlier[:, -1]))
        self.assertLess((x[:, :6] - earlier[:, :6]).abs().max(), 0.081)
        z = prior.repeat(4, 1)

        @torch.no_grad()
        def generate(code, cues):
            return net(torch.cat((code, cues), 1))

        sample = generate(z, x)
        shifted = generate(z.roll(59, 0), earlier)
        self.assertLess(
            (sample - generate(z, earlier)).abs().mean(),
            (sample - shifted).abs().mean() * 0.25,
        )
        fixed = generate(prior, x[8].expand(PARTICLES, -1))
        self.assertEqual(torch.unique(fixed, dim=0).size(0), PARTICLES)
        self.assertGreater(fixed.std(0).min(), 0.05)
        for field in [slice(0, 6), slice(6, 15), slice(15, 16)]:
            cues = x.clone()
            cues[:, field] = x[:, field].roll(113, 0)
            moved = generate(z, cues) - sample
            style = torch.zeros(len(x), 6)
            goal = target(name, cues, style) - target(name, x, style)
            # Check direction, including on independently varied contrasts.
            self.assertGreater(
                torch.cosine_similarity(moved.flatten(), goal.flatten(), dim=0), 0.72
            )

    def test_good_marginals_can_still_ignore_the_cue(self):
        # Preserve every output and the entire projected distribution.
        # Reassign the results to the wrong conditions in a fixed order.
        rng = torch.Generator().manual_seed(180)
        sound = torch.rand(128, 4, generator=rng) * 2 - 1
        style = torch.rand(PARTICLES, 6, generator=rng) * 2 - 1
        with patch("crossings.observations", return_value=sound):
            probe = Probe("ribbons", "holdout")

        def right(x):
            return target("ribbons", x[:, 6:], x[:, :6])

        good = probe.check(right, style)
        wrong = probe.check(lambda x: right(x).roll(67, 0), style)
        self.assertAlmostEqual(good["w1"], wrong["w1"], places=6)
        self.assertAlmostEqual(good["variation"], wrong["variation"], places=6)
        self.assertGreater(good["center_alignment"], 0.9)
        self.assertLess(abs(wrong["center_alignment"]), 0.1)

    def test_relay_uses_distinct_light_directions_at_departure_and_arrival(self):
        import relay

        values, labels = relay.tables()
        self.assertEqual(values.shape, (53, 2, 40, 5))
        self.assertEqual(labels.shape, (53, 2, 40, 4))
        self.assertTrue((values.abs() <= 1).all())
        self.assertTrue((labels.abs() <= 1).all())
        # A scene-blind move toward the centre will not pass this test.
        net, z, _ = load(relay.ROOT / "models", "relay", PARTICLES)
        rng = torch.Generator().manual_seed(3426)
        src, dst = pairs("holdout").repeat(4, 1).unbind(1)
        music = torch.rand(len(src), 4, generator=rng) * 2 - 1
        cue, aux = relay.draw(src, dst, music, rng)
        prior = z[torch.randint(len(z), src.shape, generator=rng)]
        truth = relay.target(cue, torch.zeros(len(src), 6), aux)
        with torch.no_grad():
            pred = net(torch.cat([prior, cue], 1))
            swapped = torch.cat([cue[:, 5:10], cue[:, :5], cue[:, 10:]], 1)
            wrong = net(torch.cat([prior, swapped], 1))
        for pair in [slice(0, 2), slice(2, 4)]:
            correct = (pred[:, pair] - truth[:, pair]).square().mean()
            reversed_error = (wrong[:, pair] - truth[:, pair]).square().mean()
            self.assertLess(correct, 0.77 * reversed_error)

    def test_clock_training_archive_is_finite_and_complete(self):
        data = gzip.decompress(Path(__file__).with_name("coverage.bin.gz").read_bytes())
        rows = np.frombuffer(data, dtype="<f4", offset=32).reshape(-1, 24)
        self.assertEqual(rows.shape, (12096, 24))
        self.assertTrue(np.isfinite(rows).all())
        self.assertTrue((rows[:, 16:] >= 0).all())
        self.assertTrue((rows[:, 16:].sum(axis=1) > 0.9).all())
        self.assertEqual(np.unique(rows[:, :8], axis=0).shape[0], 2 * len(PATHS))

    def test_saved_priors_and_temporal_evidence(self):
        models = Path(__file__).resolve().parents[1] / "models"
        for name in NAMES:
            with self.subTest(name=name):
                net, z, meta = load(models, name, PARTICLES)
                self.assertEqual(torch.unique(z, dim=0).shape[0], PARTICLES)
                self.assertTrue(torch.isfinite(z).all())
                self.assertGreater(meta["gan_prior_shift"], 0.001)
                self.assertEqual(meta["pack"], 8)
                self.assertEqual(
                    meta["temporal"] > 0,
                    name in PATHS or name in ("legato", "undertow"),
                )
                self.assertLess(meta["holdout_w1"][1], meta["holdout_w1"][0])
                if name not in PATHS:
                    continue
                # Use fresh cue values so this also runs without any encoded songs.
                rng = torch.Generator().manual_seed(122)
                with patch(
                    "crossings.observations",
                    return_value=torch.rand(191, 4, generator=rng) * 2 - 1,
                ):
                    probe = Probe(name, "holdout")
                result = probe.check(net, z)
                self.assertGreater(result["center_alignment"], 0.8)
                self.assertLess(abs(result["variation"] - 1), 0.21)
                self.assertLess(abs(result["speed_ratio"] - 1), 0.21)
                self.assertLess(abs(result["shuffled"]), 0.11)
