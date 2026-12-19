"""Run Hammer's 32-condition test, optionally checking a CPU Jacobi loop.

This is a stand-alone comparison against ParticleGAN's two pinned releases.
The regular training commands and all player code are independent of it.
"""

import argparse
import ctypes
import hashlib
import importlib
import json
import os
import platform
import subprocess
import tempfile
import time
from pathlib import Path
from unittest.mock import patch

import torch
from crossings import train
from pins import RELEASES
from train import release_for

KERNEL = Path(__file__).with_name("jacobi.c")
# Hammer, and the two Antiphon critic widths. All run the same
# eight sweeps with a single matrix or a batch of 64.
WIDTHS = (48, 56, 88)
SHAPES = {(n, n): torch.float64 for n in WIDTHS}
SHAPES.update({(64, n, n): torch.float32 for n in WIDTHS})


def native_functions():
    """The bindings are specific to the Linux CPU wheel used for these fits."""
    if (
        platform.system() != "Linux"
        or platform.machine() != "x86_64"
        or torch.__version__ != "2.15.0+cpu"
        or os.environ.get("ATEN_CPU_CAPABILITY") != "avx2"
        or torch.backends.cpu.get_cpu_capability() != "AVX2"
    ):
        raise RuntimeError(
            "Need the pinned Linux x86-64 CPU build with ATEN_CPU_CAPABILITY=avx2"
        )
    flags = next(
        line.split(":", 1)[1].split()
        for line in Path("/proc/cpuinfo").read_text().splitlines()
        if line.startswith("flags")
    )
    if not {"avx2", "fma"}.issubset(flags):
        raise RuntimeError("CPU lacks AVX2 or FMA")
    pytorch = ctypes.CDLL(str(Path(torch.__file__).parent / "lib/libtorch_cpu.so"))
    hypot = pytorch.Sleef_hypotd4_u05avx2
    with tempfile.TemporaryDirectory() as tmp:
        shared = Path(tmp) / "jacobi.so"
        subprocess.run(
            [
                "cc",
                "-shared",
                "-fPIC",
                "-O3",
                "-std=c11",
                "-mavx2",
                "-fno-fast-math",
                "-ffp-contract=off",
                str(KERNEL),
                "-lm",
                "-o",
                str(shared),
            ],
            check=True,
        )
        lib = ctypes.CDLL(str(shared))
    one, four = lib.sweep, lib.sweep4
    one.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int, ctypes.c_int]
    four.argtypes = [*one.argtypes, ctypes.c_void_p]
    one.restype = four.restype = None
    return one, four, hypot


def compatible(mat, sweeps):
    return (
        mat.device.type == "cpu"
        and mat.layout == torch.strided
        and SHAPES.get(tuple(mat.shape)) == mat.dtype
        and sweeps == 8
    )


def pack(x):
    return x.view(-1, 4, *x.shape[-2:]).movedim(1, -1).contiguous()


def unpack(x):
    return x.movedim(-1, 1).reshape(-1, *x.shape[1:3])


class Solver:
    def __init__(self, reference, compare):
        self.reference = reference
        self.compare = compare
        self.one, self.four, self.hypot = native_functions()
        self.calls = self.matrices = 0
        self.loop_time = self.reference_time = 0.0

    @torch.no_grad()
    def __call__(self, mat, *, sweeps=8):
        if not compatible(mat, sweeps):
            return self.reference(mat, sweeps=sweeps)

        start = time.perf_counter()
        # Operate only on private, contiguous float64 tensors. Keep the
        # original symmetrization, sort (including tie breaks) and cast.
        n = mat.size(-1)
        w = mat.double()
        a = (0.5 * (w + w.mT)).contiguous().view(-1, n, n)
        v = (
            torch.eye(n, dtype=torch.float64, device="cpu")
            .expand_as(a)
            .clone(memory_format=torch.contiguous_format)
        )
        if len(a) == 1:
            self.one(a.data_ptr(), v.data_ptr(), n, 8)
        else:
            ac, vc = pack(a), pack(v)
            if ac.data_ptr() % 32 or vc.data_ptr() % 32:
                raise RuntimeError("Misaligned temporary matrix")
            for x, y in zip(ac, vc, strict=True):
                self.four(x.data_ptr(), y.data_ptr(), n, 8, self.hypot)
            a, v = unpack(ac), unpack(vc)
        diag = a.diagonal(dim1=-2, dim2=-1)
        order = torch.argsort(diag, dim=-1)
        values = diag.gather(-1, order).reshape(mat.shape[:-1]).to(mat.dtype)
        vectors = (
            v.gather(-1, order.unsqueeze(1).expand_as(v))
            .reshape(mat.shape)
            .to(mat.dtype)
        )
        self.loop_time += time.perf_counter() - start
        self.calls += 1
        self.matrices += len(a)
        if self.compare:
            start = time.perf_counter()
            original = self.reference(mat, sweeps=sweeps)
            self.reference_time += time.perf_counter() - start
            for label, want, found in zip(
                ("values", "vectors"), original, (values, vectors), strict=True
            ):
                if not torch.equal(
                    want.contiguous().view(torch.uint8),
                    found.contiguous().view(torch.uint8),
                ):
                    raise ValueError(
                        f"Different {label} on call {self.calls}, shape {list(mat.shape)}"
                    )
            if self.calls == 2 or self.calls % 500 == 0:
                print("Checked", self.summary(), flush=True)
        return values, vectors

    def summary(self):
        return {
            "calls": self.calls,
            "matrices": self.matrices,
            "kernel_sha256": hashlib.sha256(KERNEL.read_bytes()).hexdigest(),
            "compiled_seconds": self.loop_time,
            "reference_seconds": self.reference_time,
        }


def benchmark(args):
    out = args.out.resolve()
    if out.is_relative_to(Path("models").resolve()) or (
        out.exists() and any(out.iterdir())
    ):
        raise ValueError("Give the experiment a fresh directory outside models/")
    if release_for(args.recipe) != RELEASES[args.recipe]:
        raise ValueError("Check the ParticleGAN checkout for this recipe")
    bank = importlib.import_module(f"particlegan._{args.recipe}.bank")
    run = None
    if args.mode != "reference":
        run = Solver(bank.zero_eigh_symmetric, args.mode == "check")
    begin = time.perf_counter()
    cpu = time.process_time()
    # Scope the substitution to this process and this one game. Never
    # modify the installed package or register a persistent torch op.
    with patch.object(bank, "zero_eigh_symmetric", run or bank.zero_eigh_symmetric):
        train(
            "hammer",
            args.steps,
            out,
            6,
            4,
            3.2,
            args.seed,
            scale=0.73,
            formulation=args.recipe,
            interface="both",
        )
    results = {
        "recipe": args.recipe,
        "mode": args.mode,
        "steps": args.steps,
        "seed": args.seed,
        "elapsed": time.perf_counter() - begin,
        "cpu": time.process_time() - cpu,
        **(run.summary() if run else {}),
    }
    if run and not run.calls:
        raise RuntimeError("No compatible matrix operations recorded")
    if args.against:
        for suffix in (".pgn", ".json"):
            name = "hammer" + suffix
            if (out / name).read_bytes() != (args.against / name).read_bytes():
                raise ValueError(f"Different {name} from reference run")
        results["matched"] = True
    (out / "benchmark.json").write_text(
        json.dumps(results, indent=2, allow_nan=False) + "\n"
    )
    print(results)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--mode", choices=("reference", "check", "fast"), required=True)
    p.add_argument("--recipe", choices=RELEASES, required=True)
    p.add_argument("--steps", type=int, default=4900)
    p.add_argument("--seed", type=int, default=0, help="Generator and prior seed")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument(
        "--against", type=Path, help="Compare both exported files to a reference run"
    )
    args = p.parse_args()
    if args.steps < 100 or args.steps % 100:
        p.error("Use a positive multiple of 100 steps")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    benchmark(args)
