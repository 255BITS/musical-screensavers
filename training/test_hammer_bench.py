"""The optional experiment must never change other training jobs."""

import os
import unittest
from unittest.mock import Mock, patch

import torch
from hammer_bench import Solver, compatible, pack, unpack


class JacobiTest(unittest.TestCase):
    def test_only_two_observed_layouts_are_candidates(self):
        self.assertTrue(compatible(torch.empty(48, 48, dtype=torch.float64), 8))
        self.assertTrue(compatible(torch.empty(64, 48, 48), 8))
        self.assertFalse(compatible(torch.empty(48, 48), 8))
        self.assertFalse(compatible(torch.empty(64, 48, 48), 7))
        self.assertFalse(compatible(torch.empty(64, 48, 48, dtype=torch.float64), 8))
        self.assertFalse(compatible(torch.empty(64, 48, 48, device="meta"), 8))

    def test_four_lanes_follow_independent_inputs(self):
        x = torch.arange(64 * 48 * 48).reshape(64, 48, 48).mT
        pieces = pack(x)
        self.assertTrue(pieces.is_contiguous())
        self.assertEqual(pieces.shape, (16, 48, 48, 4))
        self.assertTrue(torch.equal(pieces[2, :, :, 1], x[9]))
        self.assertTrue(torch.equal(unpack(pieces), x))

    def test_another_shape_uses_the_original_function(self):
        slow = Mock(return_value="handled")
        with patch("hammer_bench.native_functions", return_value=(None, None, None)):
            solver = Solver(slow, compare=True)
        matrix = torch.eye(32)
        self.assertEqual(solver(matrix, sweeps=9), "handled")
        slow.assert_called_once_with(matrix, sweeps=9)
        self.assertEqual(solver.calls, 0)

    def test_mismatch_fails_even_for_one_bit(self):
        x = torch.eye(48, dtype=torch.float64)
        expected = torch.ones(48, dtype=x.dtype)
        expected[0] = torch.nextafter(expected[0], torch.tensor(0.0, dtype=x.dtype))
        ref = Mock(return_value=(expected, x))
        with patch("hammer_bench.native_functions", return_value=(Mock(), None, None)):
            solver = Solver(ref, compare=True)
        with self.assertRaisesRegex(ValueError, "Different values"):
            solver(x)

    @unittest.skipUnless(
        os.environ.get("CHECK_JACOBI") == "1", "optional AVX2 benchmark"
    )
    def test_cpu_wheel_handles_ties_sparse_inputs_and_mixed_scales(self):
        from particlegan._unified_v21.bank import zero_eigh_symmetric

        solver = Solver(zero_eigh_symmetric, compare=True)
        rng = torch.Generator().manual_seed(209)
        for batch, dtype in (((), torch.float64), ((64,), torch.float32)):
            x = torch.randn((*batch, 48, 48), generator=rng, dtype=dtype)
            if batch:
                x[0].zero_()
                x[1] = torch.eye(48)
                x[2] = x[2].triu(8)
                x[3] *= 1e-22
                x[4] *= 1e18
            original = x.clone()
            vals, vectors = solver(x.mT)
            self.assertTrue(torch.isfinite(vals).all())
            self.assertTrue(torch.isfinite(vectors).all())
            self.assertTrue(torch.equal(x, original))
        self.assertEqual((solver.calls, solver.matrices), (2, 65))
