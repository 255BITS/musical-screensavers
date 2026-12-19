"""Check timing boundaries with a counter in place of the optimizer."""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

import device_bench as bench
import torch


class TimingTest(unittest.TestCase):
    def test_invalid_device_and_cap_are_rejected_before_loading_a_game(self):
        for device, cap in (
            ("meta", 1),
            ("cuda:0", 0),
            ("cpu", 1.1),
            ("cuda:1", float("nan")),
        ):
            with (
                self.subTest(device=device, fraction=cap),
                self.assertRaises(ValueError),
            ):
                bench.trial("stag", torch.device(device), cap)

    def test_count_all_steps_but_exclude_warmup_from_throughput(self):
        for name, (warm, count) in bench.TIMING.items():
            with self.subTest(name=name):
                self.check_interval(name, warm, count)

    def check_interval(self, name, warm, count):
        game = SimpleNamespace(
            prior=SimpleNamespace(z=torch.ones(8, 2)),
            completed_steps=0,
            G=lambda z: z,
        )

        def step(x):
            self.assertEqual(x.item(), game.completed_steps + 1)
            game.completed_steps += 1

        game.step = step
        when = []

        def clock():
            when.append(game.completed_steps)
            return len(when) * 2

        with (
            patch("device_bench.prepare", return_value=(game, torch.tensor)),
            patch("device_bench.train.release_for", return_value=bench.RELEASE_019),
            patch("device_bench.time.perf_counter", side_effect=clock),
        ):
            data = bench.trial(name, torch.device("cpu"))
        self.assertEqual(when, [warm, warm + count])
        self.assertEqual(data["warmup"], warm)
        self.assertEqual(data["steps_s"], count / 2)
        self.assertIsNone(data["max_allocated"])
