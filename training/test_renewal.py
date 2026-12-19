"""Safety and model-selection checks for whole-library refits."""

import json
import unittest
from pathlib import Path

from compare_renewal import improves, select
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

    def test_lower_error_cannot_buy_missing_wire_segments(self):
        base = {"score": 0.05, "valid": 0.025, "coverage": 0.99, "precision": 0.985}
        new = dict(base, score=0.04, valid=0.021)
        self.assertTrue(improves("points", base, new))
        self.assertFalse(improves("points", base, dict(new, coverage=0.95)))
        self.assertFalse(improves("points", base, dict(new, precision=0.95)))

    def test_recorded_choices_replay_for_every_family(self):
        rows = json.loads(Path(__file__).with_name("renewal.json").read_text())
        self.assertEqual({row["group"] for row in rows.values()}, set(GROUPS))
        for name, row in rows.items():
            pick = select(row["group"], row["fits"])
            if "failed_export" in row:
                self.assertEqual(row["group"], "marks", name)
                self.assertEqual(row["failed_export"], pick, name)
                self.assertNotEqual(pick, "gravity", name)
                pick = "gravity"
            self.assertEqual(row["winner"], pick, name)
