"""Safety and model-selection checks for whole-library refits."""

import json
import unittest
from pathlib import Path

from compare_renewal import export_choice, extended_styles, improves, rejection, select
from renew import GROUPS

STYLES = {"spacing": 0.86, "gap": 1.2, "min_spacing": 0.72, "min_radius": 0.84}


class ChoiceTests(unittest.TestCase):
    def test_holdout_is_not_a_training_signal(self):
        base = STYLES | {
            "steps": 500,
            "score": 0.3,
            "valid": 0.3,
            "test": 0.001,
            "unique": 1536,
        }
        better = dict(base, valid=0.28, score=0.28, test=500)
        fits = {"gravity": base, "candidate": better}
        self.assertEqual(select("response", fits), "candidate")
        fits["candidate"]["test_score"] = 1e6
        self.assertEqual(select("response", fits), "candidate")
        fits["candidate"].update(score=0.31, test=0)
        self.assertEqual(select("response", fits), "gravity")

    def test_collapsing_styles_cannot_win_a_cue_match(self):
        base = STYLES | {"score": 0.2, "valid": 0.2, "effective_rank": 4.5}
        better = dict(
            base,
            score=0.12,
            valid=0.12,
            unique=384,
            speed_ratio=0.99,
            temporal=3.2,
            variation=1,
        )
        self.assertTrue(improves("crossings", base, better))
        for loss in (
            {"unique": 383},
            {"spacing": 0.80},
            {"gap": 1.26},
            {"min_radius": 0.61},
            {"min_spacing": 0.53},
            {"effective_rank": 3.5},
            {"variation": 0.4},
            {"speed_ratio": 1.18},
        ):
            self.assertFalse(improves("crossings", base, better | loss))

    def test_better_transition_scores_must_survive_the_player(self):
        before = {"total_variation": 0.15, "effective_choices": 3.9}
        after = {"total_variation": 0.12, "effective_choices": 4.0}
        base = STYLES | {
            "score": 0.2,
            "valid": 0.2,
            "effective_rank": 6.5,
            "playback": {"first": before, "alternate": before},
        }
        better = dict(
            base,
            score=0.16,
            valid=0.16,
            unique=384,
            temporal=0,
            variation=1,
            playback={"first": after, "alternate": after},
        )
        self.assertTrue(improves("crossings", base, better))
        for k in ("first", "alternate"):
            for loss in ({"total_variation": 0.16}, {"effective_choices": 3.8}):
                trial = dict(better, playback=better["playback"] | {k: after | loss})
                self.assertFalse(improves("crossings", base, trial))
                self.assertIn("transition", rejection("crossings", base, trial).lower())

    def test_a_dense_style_report_can_only_restrict_the_same_generator(self):
        meta = {"sha256": "a" * 64, "condition_scale": 0.42, "count": 1536}
        reading = {
            "sha256": meta["sha256"],
            "scale": 0.42,
            "count": 1536,
            "unique": 1536,
            "active": 254,
            "spacing": 0.93,
            "gap": 1.18,
            "smallest_radius": 0.80,
            "smallest_spacing": 0.70,
        }
        report = {"split": "valid", "cues": 256, "fits": {"afterglow": reading}}
        row = extended_styles(report, "afterglow", meta)
        base = STYLES | {"unique": 1536, "score": 0.24, "valid": 0.24, "extended": row}
        better = dict(base, score=0.21, valid=0.21)
        self.assertTrue(improves("response", base, better))
        for defect in (
            {"unique": 1535},
            {"active": 253},
            {"spacing": 0.4},
            {"min_spacing": 0.49},
            {"gap": 1.29},
        ):
            self.assertFalse(
                improves("response", base, better | {"extended": row | defect})
            )
        self.assertFalse(improves("response", base, better | {"gap": 1.5}))
        for wrong in ({"sha256": "b" * 64}, {"condition_scale": 0.2}, {"count": 384}):
            with self.assertRaises(ValueError):
                extended_styles(report, "afterglow", meta | wrong)
        for wrong in (
            {"split": "holdout"},
            {"cues": 16},
            {"fits": {}},
            {"fits": {"afterglow": reading | {"gap": float("nan")}}},
        ):
            with self.assertRaises(ValueError):
                extended_styles(report | wrong, "afterglow", meta)

    def test_spacing_and_response_both_matter(self):
        base = {
            "score": 0.2,
            "valid": 0.1,
            "rank": 0.109,
            "gap": 1,
            "spacing": 0.90,
            "alignment": 0.85,
        }
        new = dict(base, score=0.18, valid=0.085, rank=0.1, spacing=0.93)
        self.assertTrue(improves("motion", base, new))
        for issue in (
            {"spacing": 1.11},
            {"gap": 1.035},
            {"alignment": 0.79},
            {"rank": 0.11},
        ):
            self.assertFalse(improves("motion", base, new | issue))

    def test_lower_print_error_cannot_buy_a_thinner_stroke(self):
        base = {"score": 0.04, "valid": 0.014, "gap": 1.3, "spacing": 0.9}
        better = dict(base, score=0.02, valid=0.013)
        self.assertTrue(improves("marks", base, better))
        for loss in ({"spacing": 0.65}, {"gap": 1.38}, {"valid": 0.017}):
            self.assertFalse(improves("marks", base, better | loss))

    def test_a_folded_stroke_must_not_be_allowed_to_fold_further(self):
        base = {
            "score": 0.03,
            "valid": 0.007,
            "gap": 3.3,
            "spacing": 0.15,
            "steps": 3600,
        }
        sharp = dict(base, score=0.005, valid=0.005, gap=3.1, spacing=0.23)
        full = dict(base, score=0.021, valid=0.0071, gap=1.5, spacing=0.80)
        self.assertFalse(improves("marks", base, dict(sharp, spacing=0.14)))
        self.assertFalse(improves("marks", base, dict(sharp, gap=3.32)))
        fits = {"gravity": base, "narrow": sharp, "full": full}
        self.assertEqual(select("marks", fits), "full")
        self.assertEqual(
            select("marks", fits | {"full": dict(full, valid=0.009)}), "narrow"
        )
        # Stop ranking by spacing once both strokes are outside the danger zone.
        self.assertEqual(
            select("marks", fits | {"narrow": dict(sharp, spacing=0.6, gap=1.7)}),
            "narrow",
        )

    def test_lower_error_cannot_buy_missing_wire_segments(self):
        base = {"score": 0.05, "valid": 0.025, "coverage": 0.99, "precision": 0.985}
        new = dict(base, score=0.04, valid=0.021)
        self.assertTrue(improves("points", base, new))
        self.assertFalse(improves("points", base, dict(new, coverage=0.95)))
        self.assertFalse(improves("points", base, dict(new, precision=0.95)))

    def test_export_veto_does_not_rerank_or_replace_a_failed_baseline(self):
        good = {
            "aligned": 0.82,
            "center_alignment": 0.92,
            "shuffled": 0.01,
            "center_error": 0.05,
            "spread_error": 0.08,
            "variation": 1.08,
            "velocity_error": 0.20,
            "speed_ratio": 0.95,
        }
        base = {"temporal": 3.2, "holdout": good}
        self.assertEqual(export_choice("crossings", "first", base, base), ("first", {}))
        for field, value in (
            ("spread_error", 0.12),
            ("center_error", 0.13),
            ("variation", 1.16),
            ("velocity_error", 0.57),
            ("aligned", 0.58),
            ("shuffled", -0.05),
            ("center_alignment", 0.77),
            ("speed_ratio", 0.8),
        ):
            trial = dict(base, holdout=good | {field: value})
            with self.subTest(field=field):
                winner, details = export_choice("crossings", "first", base, trial)
                self.assertEqual(winner, "gravity")
                self.assertEqual(details["failed_export"], "first")
                self.assertTrue(details["export_issue"])
                with self.assertRaises(ValueError):
                    export_choice("crossings", "gravity", trial, trial)
        still = dict(base, temporal=0, holdout=dict(good, speed_ratio=0))
        self.assertEqual(
            export_choice("crossings", "first", base, still), ("first", {})
        )

    def test_recorded_choices_replay_for_every_family(self):
        rows = json.loads(Path(__file__).with_name("renewal.json").read_text())
        self.assertEqual({row["group"] for row in rows.values()}, set(GROUPS))
        for name, row in rows.items():
            fits = row["fits"]
            for label, run in fits.items():
                if label != "gravity":
                    self.assertEqual(
                        run.get("rejected"),
                        rejection(row["group"], fits["gravity"], run),
                        f"{name}/{label}",
                    )
            pick = select(row["group"], fits)
            if "failed_export" in row:
                self.assertIn(row["group"], ("marks", "crossings"), name)
                self.assertTrue(row["export_issue"], name)
                self.assertEqual(row["failed_export"], pick, name)
                self.assertNotEqual(pick, "gravity", name)
                pick = "gravity"
            self.assertEqual(row["winner"], pick, name)
