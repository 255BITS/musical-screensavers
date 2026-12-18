"""Conditional ParticleGANs for direct spectral control.

G(z, audio) proposes a gesture. D sees the gesture and the identical audio
condition in each real/fake pair. All parameter and particle updates belong
to ParticleGAN's recipe components. Validation only selects an intact snapshot.
"""

import argparse
import copy
import hashlib
import json
import struct
from pathlib import Path

import numpy as np
import torch
from dynamics import H, N, network
from particlegan import (
    InputNoise,
    bind_formulation_records,
    critic_g_step_mode,
    get_recipe,
    init,
    scale_learning_rates,
    serial_autograd,
)
from particlegan.optim.constraint_geometry import constraint_geometry_backward
from particlegan.training import input_noise_std, output_noise_std
from torch import nn
from train import PIN

FEATURES, CHANNELS, BATCH = 16, 8, 64
NAMES = ("downbeat", "afterglow")
BINS = Path(__file__).with_name("calibration.json")


def score_rows(split):
    data = (Path("build") / f"spectrum-{split}.bin").read_bytes()
    rows = np.frombuffer(data, dtype=np.uint8).reshape(-1, FEATURES)
    return torch.tensor(rows, dtype=torch.float32) / 127.5 - 1


def calibration():
    # Unordered 5-bit centroids pooled across common combinations of
    # three energy bands and two onset flags. No samples or ordering.
    bins = torch.tensor(json.loads(BINS.read_text()))
    return (bins[:, 1:] / 15.5 - 1).repeat_interleave(bins[:, 0], dim=0)


def batches(rng):
    score, room = score_rows("train"), calibration()

    def sample(source, n):
        return source[torch.randint(len(source), (n,), generator=rng)]

    def draw():
        # Half from the scores, one eighth pooled live observations,
        # one quarter EQ / spectral dropout, one eighth sparse attacks
        # and silence. This keeps a quiet sub or a solo hat reachable.
        eq = sample(score, 16)
        mask = torch.rand(16, 3, generator=rng) * 1.35
        mask[mask < 0.28] = 0
        for i, (start, end) in enumerate(((0, 3), (3, 8), (8, 12))):
            eq[:, start:end] = (eq[:, start:end] + 1) * mask[:, i : i + 1] - 1
        eq[:, 14:] *= mask[:, ::2]
        pulses = torch.rand(8, FEATURES, generator=rng) * 2 - 1
        pulses[:, :12][torch.rand(8, 12, generator=rng) < 0.67] = -1
        pulses[:2, :14], pulses[:2, 14:] = -1, 0
        rows = torch.cat((sample(score, 32), sample(room, 8), eq, pulses))
        return rows[torch.randperm(BATCH, generator=rng)].clamp_(-1, 1)

    return draw


def choreography(name, x, style):
    """A performance distribution, with multiple drawings for each sound."""
    lo = x[:, :3].mean(1)
    mid = x[:, 3:8].mean(1)
    hi = x[:, 8:12].mean(1)
    hit, edge, bass_rise, air_rise = x[:, 12:].unbind(1)
    sub, snare, chime = x[:, 0] - x[:, 2], x[:, 6] - x[:, 3], x[:, 10] - x[:, 8]
    a, b, c, d, e, f = style.unbind(1)
    if name == "downbeat":
        # Displacement of the bass front, plucked body, fine glints, snap,
        # direction of the ripple, shear, split and rebound.
        mass = 1.16 * lo + 0.35 * hit + 0.72 * bass_rise
        fizz = 1.23 * hi + 0.32 * edge + 0.66 * air_rise
        pulse = 0.76 * hit + 0.57 * edge + 0.58 * (bass_rise + air_rise)
        gestures = (
            mass + 0.19 + 0.26 * a,
            1.17 * mid + 0.44 * snare + 0.29 * edge + 0.33 * b,
            fizz + 0.21 + 0.27 * c,
            pulse + 0.27 + 0.34 * d,
            0.91 * (bass_rise - air_rise) + 0.55 * (lo - hi) + 0.61 * e,
            0.87 * snare + 0.53 * sub + 0.36 * mass + 0.73 * f - 0.31 * b,
            0.86 * chime + 0.47 * fizz + 0.71 * b - 0.34 * d,
            0.72 * air_rise - 0.56 * hit + 0.38 * mid + 0.65 * a + 0.32 * c,
        )
    elif name == "afterglow":
        # Temperature, winding, focus, stretch, tilt, color separation,
        # depth of the shadows and persistence of a wake.
        chroma = 1.12 * (hi - lo) + 0.38 * air_rise
        twist = 1.23 * mid - 0.56 * (lo + hi) + 0.48 * snare
        volume = 0.54 * lo + 0.54 * mid + 0.48 * hi
        gestures = (
            chroma + 0.45 * a,
            twist + 0.58 * b,
            0.64 * volume + 0.58 * bass_rise + 0.73 * c,
            0.76 * lo - 0.53 * mid - 0.63 * air_rise + 0.67 * d,
            0.74 * sub - 0.63 * chime + 0.52 * twist + 0.85 * e,
            0.86 * hi + 0.47 * chime + 0.43 * edge - 0.48 * a + 0.51 * f,
            0.89 * volume + 0.52 * hit + 0.53 * b - 0.33 * c,
            0.67 * mid
            + 0.52 * lo
            - 0.55 * edge
            - 0.39 * bass_rise
            + 0.74 * f
            - 0.34 * d,
        )
    else:
        raise ValueError(name)
    return torch.stack(gestures, 1).tanh()


def moving_phase(x, scale):
    # Condition features for D only. Resolve a wave travelling in either
    # direction along the letters, even if its mean over a line is zero.
    s, c, v, f = x[:, 2], x[:, 3], x[:, 7], x[:, 8]
    return (
        torch.stack((s * f - c * v, c * f + s * v, s * f + c * v, c * f - s * v), 1)
        / scale
    )


def game(
    recipe,
    net,
    prior,
    pack,
    distance,
    *,
    temporal=0.0,
    channels=CHANNELS,
    phase_scale=None,
    velocity_scale=None,
):
    """ParticleGAN component API for a paired continuous condition.

    Passing [z, x] into G as one tensor keeps the condition attached even
    when unified_v20 replays a subset of inputs for its internal probes.
    """

    def single(x, y):
        if pack == 1:
            return torch.cat((x, y), 1)
        # Multiple gestures under the same sound let the discriminator
        # see when the generator has stopped using its style inputs.
        if pack >= 4:
            # A minibatch standard deviation per band, evaluated across
            # different priors with the sound held exactly fixed.
            draws = y.view(pack, len(x), channels)
            mean = draws.mean(0)
            deviations = draws - mean
            std = (deviations.square().mean(0) + 1e-7).sqrt()
            return torch.cat((x, mean, deviations[0], deviations[1], 2.5 * std), 1)
        a, b = y.chunk(2)
        if distance:
            # Give D a direct view of per-channel variation. It can
            # reject pairs that always agree, even near a sharp attack.
            return torch.cat((x, 0.5 * (a + b), a - b, 1.5 * (a - b).abs()), 1)
        return torch.cat((x, 0.5 * (a + b), 1.7 * (a - b)), 1)

    def joint(x, y):
        if not temporal:
            return single(x, y)
        # Keep each musical path together. A critic that only sees separate
        # instants cannot tell that styles were swapped half way through.
        here, before = x.chunk(2)
        draws, past = y.view(pack, 2, len(here), channels).unbind(1)
        delta = temporal * (draws - past)
        if velocity_scale is not None:
            delta = delta * velocity_scale
        speed = delta.mean(0)
        spread = ((delta - speed).square().mean(0) + 1e-7).sqrt()
        evidence = (
            single(here, draws.reshape(-1, channels)),
            here - before,
            speed,
            spread,
        )
        if phase_scale is not None:
            wave = moving_phase(here, phase_scale)
            # The critic can compare direction of rotation *and* velocity.
            # Neither this projection nor a desired output is fed to G.
            evidence += (wave, temporal * (wave - moving_phase(before, phase_scale)))
        return torch.cat(evidence, 1)

    groups = 4 if pack >= 4 else pack + int(distance)
    extra = FEATURES + 2 * channels if temporal else 0
    if phase_scale is not None:
        if not temporal or phase_scale <= 0:
            raise ValueError("Phase critic requires positive scale and paired data")
        extra += 8
    critic = network(FEATURES + groups * channels + extra, 1, 1)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(
        net, critic, prior, ema_critic=copy.deepcopy(critic)
    )
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in opt.param_groups] for opt in (gen, disc)]
    noise = torch.Generator().manual_seed(43)
    judge = InputNoise(critic, generator=noise)

    def update(step, x, y):
        scale_learning_rates(step, recipe, (gen, disc), rates, prior, penalty=penalty)
        judge.std = input_noise_std(recipe, step)
        sigma = output_noise_std(recipe, step)
        batch = len(x) // 2 if temporal else len(x)
        z, indices = prior.sample(pack * batch)
        if temporal:
            # One latent row per path, shared across both evaluations.
            z = z.view(pack, batch, -1).repeat(1, 2, 1).reshape(2 * pack * batch, -1)
            indices = indices.view(pack, batch).repeat(1, 2).reshape(-1)
        proposed = net(torch.cat((z, x.repeat(pack, 1)), 1))
        if sigma:
            proposed = proposed + sigma * torch.randn(proposed.shape, generator=noise)
        real, fake = joint(x, y), joint(x, proposed)
        disc.zero_grad(set_to_none=True)
        score = loss.d_loss(judge(real), judge(fake.detach()))
        (score + penalty(judge, real, fake.detach())).backward()
        disc.step()
        with critic_g_step_mode(critic):
            gen.zero_grad(set_to_none=True)
            score = loss.g_loss(judge(fake), judge(real).detach())
            total = score + spread(prior.z[indices.unique()])
            if hasattr(gen, "set_sampled_rows"):
                gen.set_sampled_rows(prior.z, indices)
            constraint_geometry_backward(total, gen, (score,))
            gen.step()

    return update


class Probe:
    def __init__(self, name, split):
        rng = torch.Generator().manual_seed(1907 if split == "holdout" else 923)
        source = score_rows(split)
        x = self.x = source[torch.randint(len(source), (N,), generator=rng)]
        style = torch.rand(N, 6, generator=rng) * 2 - 1
        self.target = choreography(name, x, style)
        second = choreography(name, x, torch.rand(N, 6, generator=rng) * 2 - 1)
        self.expected = (self.target - second).abs().mean(0)
        self.center = choreography(name, x, torch.zeros_like(style))
        basis = nn.functional.normalize(torch.randn(CHANNELS, 80, generator=rng), dim=0)
        self.basis = torch.cat((basis, torch.eye(CHANNELS)), 1)
        self.quantiles = (self.target @ self.basis).sort(0).values

    @torch.no_grad()
    def test(self, model, prior):
        predicted = model(torch.cat((prior, self.x), 1))
        sorted_y = (predicted @ self.basis).sort(0).values
        gap = (sorted_y - self.quantiles).abs().mean()

        # Check conditioning separately from the marginal distribution.
        def correlation(p):
            x, y = p - p.mean(0), self.center - self.center.mean(0)
            return nn.functional.cosine_similarity(x, y, dim=0)

        align = correlation(predicted)
        # Measure latent variation at the *same* musical inputs.
        other = model(torch.cat((prior.roll(137, 0), self.x), 1))
        variation = (predicted - other).abs().mean(0)
        # Sample the conditional center independently of the marginal test.
        samples = [predicted, other]
        for shift in range(2, 8):
            samples.append(model(torch.cat((prior.roll(137 * shift, 0), self.x), 1)))
        center_error = (torch.stack(samples).mean(0) - self.center).abs().mean().item()
        shuffled = correlation(predicted.roll(113, 0))
        return {
            "w1": round(gap.item(), 7),
            "aligned": [round(y, 5) for y in align.tolist()],
            "shuffled": round(shuffled.mean().item(), 5),
            "expected": [round(y, 5) for y in self.expected.tolist()],
            "center_error": round(center_error, 6),
            "variation": [round(y, 5) for y in variation.tolist()],
            "peak": round(predicted.abs().max().item(), 5),
        }


def rank(metrics):
    mismatch = np.abs(np.array(metrics["variation"]) / metrics["expected"] - 1)
    return float(
        metrics["w1"] + 0.11 * mismatch.mean() + 0.39 * metrics["center_error"]
    )


def train(name, latent, steps, out, pack, distance):
    torch.manual_seed(0)
    rng = torch.Generator().manual_seed(601)
    draw = batches(rng)
    recipe = get_recipe(
        "unified_v20",
        z_dim=latent,
        num_particles=N,
        total_steps=steps,
        batch_size=BATCH,
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    net = network(latent + FEATURES, CHANNELS, 0)
    update = game(recipe, net, prior, pack, distance)
    z0 = prior.z.detach().clone()
    valid = Probe(name, "valid")
    history = []
    best = float("inf")
    for step in range(1, steps + 1):
        x = draw()
        y = choreography(
            name, x.repeat(pack, 1), torch.rand(pack * BATCH, 6, generator=rng) * 2 - 1
        )
        with serial_autograd():
            update(step - 1, x, y)
        if step % 100 and step != steps:
            continue
        metrics = valid.test(net, prior.z)
        value = rank(metrics)
        history.append([step, round(value, 7)])
        if value < best and metrics["peak"] < 2.4:
            best, selected, validation = value, step, metrics
            weights = [w.detach().clone() for w in (prior.z, *net.parameters())]
        if step % 500 == 0 or step == steps:
            print(
                name,
                step,
                metrics["w1"],
                round(np.mean(metrics["aligned"]), 4),
                round(np.mean(metrics["variation"]), 4),
                flush=True,
            )

    test = Probe(name, "holdout")
    model = network(latent + FEATURES, CHANNELS, 0)
    initial = test.test(model, z0)
    with torch.no_grad():
        for actual, saved in zip(model.parameters(), weights[1:], strict=True):
            actual.copy_(saved)
        fitted = test.test(model, weights[0])
        # The same musical chord is used to check every exported prior row.
        note = torch.linspace(-0.85, 0.89, FEATURES)
        rows = model(torch.cat((weights[0], note.expand(N, -1)), 1))
    print(name, "selected", selected, "valid", best, "holdout", fitted, flush=True)
    data = struct.pack("<4sHHHH", b"PGN3", H, N, latent, CHANNELS)
    data += b"".join(v.numpy().astype("<f4").tobytes() for v in weights)
    meta = {
        "name": name,
        "particlegan": PIN,
        "recipe": "unified_v20",
        "count": N,
        "z_dim": latent,
        "pack": pack,
        "distance": distance,
        "condition_dim": FEATURES,
        "out_dim": CHANNELS,
        "hidden": H,
        "torch": torch.__version__,
        "numpy": np.__version__,
        "steps": steps,
        "batch": BATCH,
        "selected": selected,
        "gan_prior_shift": (weights[0] - z0).abs().mean().item(),
        "holdout_w1": [initial["w1"], fitted["w1"]],
        "validation": history,
        "sampling": "measured-audio",
        "valid": validation,
        "holdout": fitted,
        "condition": note.tolist(),
        "reference": {i: rows[i].tolist() for i in (0, 17, 258, 1014, 1535)},
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    out.mkdir(exist_ok=True, parents=True)
    (out / (name + ".pgn")).write_bytes(data)
    (out / (name + ".json")).write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--name", required=True, choices=NAMES)
    parser.add_argument("--latent", type=int, choices=(6, 8), required=True)
    parser.add_argument("--distance", action="store_true")
    parser.add_argument("--pack", type=int, choices=(1, 2, 4, 8), default=8)
    parser.add_argument("--steps", type=int, default=6000)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    if args.pack != 2 and args.distance:
        parser.error("distance requires two takes")
    train(args.name, args.latent, args.steps, args.out, args.pack, args.distance)
