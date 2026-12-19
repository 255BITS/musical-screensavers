"""Recover the specialized training options without changing legacy calls."""

import json
import unittest
from pathlib import Path

from reproduce import plan, recipe

MODELS = Path(__file__).resolve().parents[1] / "models"


class RecipeTest(unittest.TestCase):
    def test_discrete_flights_are_not_free_trajectories(self):
        meta = json.loads((MODELS / "cadenza.json").read_bytes())
        meta.update(
            recipe="unified_v21",
            interface="both",
            path_pairs=True,
            critic_view="flight",
            style_critic="intervals",
            phase_critic=False,
        )
        family, args = recipe(b"PGN3", meta)
        self.assertEqual(family, "crossings")
        self.assertEqual(args[:3], ["crossings.py", "--names", "cadenza"])
        self.assertIn("--path-pairs", args)
        self.assertNotIn("--phase-critic", args)
        self.assertNotIn("--route-blend", args)
        for flag in ("critic_view", "style_critic", "interface", "recipe"):
            self.assertEqual(
                args[1 + args.index("--" + flag.replace("_", "-"))], meta[flag]
            )
        del meta["path_pairs"]
        self.assertNotIn("--path-pairs", recipe(b"PGN3", meta)[1])

    def test_pairwise_rank_and_source_blend_are_independent(self):
        meta = json.loads((MODELS / "segue.json").read_bytes())
        meta.update(style_critic="order", route_blend=True)
        _, args = recipe(b"PGN3", meta)
        self.assertIn("--route-blend", args)
        self.assertIn("order", args)
        self.assertNotIn("--path-pairs", args)
        meta["route_blend"] = False
        self.assertNotIn("--route-blend", recipe(b"PGN3", meta)[1])

    def test_shipped_models_recover_the_cue_options_of_each_fit(self):
        for name in (
            "segue",
            "lattice",
            "soundboard",
            "tremolo",
            "waterline",
            "cinders",
        ):
            with self.subTest(name=name):
                group, args = plan(MODELS / f"{name}.pgn", Path("trial folder"))
                self.assertEqual(group, "crossings")
                self.assertEqual(args[-2:], ["--out", "trial folder"])
                meta = json.loads((MODELS / f"{name}.json").read_bytes())
                for arg in ("board_critic", "critic_view", "style_critic", "temporal"):
                    if arg in meta and meta[arg] is not None:
                        index = args.index("--" + arg.replace("_", "-"))
                        self.assertEqual(args[index + 1], str(meta[arg]))
                for flag in (
                    "coupling",
                    "phase_critic",
                    "balance_rate",
                    "route_blend",
                    "path_pairs",
                ):
                    self.assertEqual(
                        "--" + flag.replace("_", "-") in args, bool(meta.get(flag))
                    )
