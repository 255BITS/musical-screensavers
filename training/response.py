"""Conditional ParticleGANs for direct spectral control.

G(z, audio) proposes a gesture. D sees the gesture and the identical audio
condition in each real/fake pair. All parameter and particle updates belong
to ParticleGAN's recipe components. Validation only selects an intact snapshot.
"""

import argparse
import copy
import hashlib
import json
import math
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
from train import RECIPES, release_for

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


FLIGHT_VIEWS = ("flight", "blank-flight")
KEY_VIEWS = ("keys", "blank-keys")
VIEWS = (
    "route",
    "contrast",
    "articulation",
    "oscillator",
    "tension",
    "front",
    "control",
    *KEY_VIEWS,
    *FLIGHT_VIEWS,
)


def key_response(cue, draws, view):
    """Would the four votes let an attack through a resting or busy key?

    Both sides get the same static approximation of Hammers.step. The
    actual player also has per-key memory, band presence and a fallback
    for missing meter tags. These are not recorded in the training cue.
    """
    if view not in KEY_VIEWS or draws.shape != (4, len(cue), 8):
        raise ValueError("Four votes per key required")
    if view == "blank-keys":
        return draws.new_zeros((len(cue), 9))
    dry = draws.clamp(-1, 1).mean(0)
    weight = (0.74 + dry[:, :3] + 0.48 * dry[:, 3:6] + 0.01 * dry[:, 6:7]).clamp(
        0.1, 1.36
    )
    gain = ((cue[:, :3] + 0.6) / 1.4).clamp_min(0)
    force = gain * weight
    threshold = force.new_tensor([0.21, 0.17, 0.15])
    # The smooth margins show D what changes for a barely audible attack
    # and for a band with a little recent energy. Neither view supplies
    # note labels to the generator or adds a term to its loss.
    return torch.cat(
        (
            force,
            0.24 * ((force - threshold) / 0.085).tanh(),
            0.24 * ((force - threshold - 0.09) / 0.085).tanh(),
        ),
        1,
    )


def flight(x, draws):
    """Chord and rotating grain offsets in passage() before screen scaling.

    The last two coordinates are the quadrature components of the scatter.
    Adding a fixed clock and grain phase rotates those two components.
    There is no need to pick a particular particle to see its orbit.
    """
    u = (x[:, 0] + 1) * 0.5
    arc = (x[:, 1] + 1) * 0.5
    q = draws.clamp(-1, 1)
    turn = 3.8 * q[..., 6] + 0.72 * math.tau * u
    loose = 0.153 + 0.104 * q[..., 3]
    return arc[:, None] * torch.stack(
        (0.69 * q[..., 0], q[..., 1], loose * turn.sin(), loose * turn.cos()), -1
    )


def flight_rate(here, before, draws, past, temporal):
    velocity = temporal * (flight(here, draws) - flight(before, past))
    mean = velocity.mean(0)
    scatter = ((velocity - mean).square().mean(0) + 1e-7).sqrt()
    return torch.cat((mean, scatter), 1)


def listening_view(x, view):
    """Extra four-coordinate cue for a paired critic. G never sees it."""
    if view in FLIGHT_VIEWS:
        # At either end the grain is pinned. On the arch, the lane,
        # baseline destination, approach and musical accent matter.
        arc = 0.5 * (1 + x[:, 1:2])
        return arc * torch.cat((x[:, 6:9], (x[:, 14:15] + x[:, 15:16]) * 0.5), 1)
    if view == "route":
        # Each transition has an outgoing and incoming four-coordinate
        # scene profile, four music controls, then four phases. Play the
        # same profile chord at intermediate times, including its musical
        # inflection. The endpoints are the unaltered scene profiles.
        source, dest, music, phase = x.chunk(4, 1)
        t = (1 + phase[:, :1]) * 0.5
        return torch.lerp(source, dest, t) + (dest - source) * music * (t * (1 - t))
    if view == "contrast":
        # The first twelve coordinates are the same four instruments at
        # three time scales. Give D a view of changes that cancel under
        # the slow level follower.
        return 0.7 * (x[:, :4] - x[:, 4:8]) + 0.3 * (x[:, :4] - x[:, 8:12])
    if view == "articulation":
        change = x[:, :3] * (1 + 0.33 * x[:, 3:6])
        return torch.cat((change, (x[:, 12:13] + x[:, 13:14]) * 0.5), 1)
    if view == "oscillator":
        # Modulate the two harmonics with the strength of this particular
        # note. The same style plays the complete, unbroken vibration.
        return x[:, 2:6] * (0.65 + 0.44 * x[:, 6:7])
    if view == "tension":
        # A held note bends the middle more than the supports. The
        # out-of-phase parts of a chord twist in opposite directions.
        u, sine, cosine, material = x[:, 12:].unbind(1)
        soft = 0.75 + 0.36 * material - 0.42 * u.square()
        return torch.stack(
            (
                soft * (x[:, 0] - x[:, 4]),
                soft * (x[:, 2] + x[:, 6]),
                sine * x[:, 5] - u * x[:, 8],
                cosine * (x[:, 0] + x[:, 8]),
            ),
            1,
        )
    if view == "front":
        # Contrast distances to the low and high sources. A bright
        # cell slows the lower voice and gives the treble a clear path.
        # The measured route is private to the reference performance.
        low, middle, high = x[:, :3].unbind(1)
        light = x[:, 13]
        return torch.stack(
            (
                low * (0.7 + 0.5 * light),
                middle * (0.7 - 0.5 * light.square()),
                high * (0.7 - 0.5 * light),
                light * (low - high),
            ),
            1,
        )
    if view == "control":
        return torch.zeros_like(x[:, :4])
    raise ValueError(view)


def style_rate(draws, delta):
    """Can D distinguish trajectories that swap velocities between styles?

    Mean velocity and its spread are invariant under such a swap. The
    signed association below distinguishes expansion from contraction.
    Use a soft floor so near-coincident styles have a small response.
    """
    position = draws - draws.mean(0)
    radius = (position.square().mean(0) + 0.01).sqrt()
    return (position * delta).mean(0) / radius


STYLE_CRITICS = ("intervals", "blank", "correlation", "proximity")
ROUTE_CRITICS = (*STYLE_CRITICS, "preference", "runoff", "order")


def interval_width(takes, channels, mode):
    choices = ROUTE_CRITICS if channels == 12 else STYLE_CRITICS
    if takes < 4 or channels not in (8, 12) or mode not in choices:
        raise ValueError("Expected at least four packed styles and a compatible critic")
    return channels * (channels - 1) // 2 + 4


def preferences(draws):
    """Teach D to hear a choice and its three possible replacements.

    A transition that scores well can be unavailable because of the
    player's recent history. Compare all two-way preferences, then
    softly remove the favourite three times. At each round ask how
    often two different styles favour the same transition. The same
    calculation receives real or generated scores, never both.
    """
    takes, _, channels = draws.shape
    i, j = torch.triu_indices(channels, channels, 1, device=draws.device)
    margin = (0.4 * torch.tanh(4 * (draws[:, :, i] - draws[:, :, j]))).mean(0)
    logits = draws / 0.14
    overlap = []
    for turn in range(4):
        votes = logits.softmax(-1)
        rest = (votes.sum(0) - votes) / (takes - 1)
        overlap.append((votes * rest).sum(-1).mean(0))
        if turn < 3:
            # A single (1-p) only ties a strong front-runner with the
            # runner-up. Squaring it lets the second preference emerge.
            logits = logits + 2 * (1 - votes).clamp_min(1e-5).log()
    return torch.cat((margin, torch.stack(overlap, 1)), 1)


def runoff(draws):
    """Which other crossing would play if this one had just been used?

    Enumerate all twelve possible withdrawals, without sampling or
    sorting a discrete winner. Each take supplies both votes. Across the
    eight takes, count pairs of movements that can replace one another.
    """
    _, _, n = draws.shape
    logits = draws / 0.14
    first = logits.softmax(-1)
    veto = torch.eye(n, dtype=torch.bool, device=draws.device)
    allowed = logits.unsqueeze(-2).masked_fill(veto, -torch.inf)
    transfer = first.unsqueeze(-1) * allowed.softmax(-1)
    second = transfer.sum(-2)
    i, j = torch.triu_indices(n, n, 1, device=draws.device)
    pairs = transfer.mean(0)
    # The square root gives rare pairs a voice. The floor keeps the
    # derivative finite even when softmax underflows to an exact zero.
    together = (pairs[:, i, j] + pairs[:, j, i] + 1e-6).sqrt()
    concentration = []
    for votes in first, second:
        concentration.extend(
            (
                votes.square().sum(-1).mean(0),
                votes.mean(0).square().sum(-1),
            )
        )
    return torch.cat((together, torch.stack(concentration, 1)), 1)


def route_order(draws):
    """Let the critic hear the first five places on every ballot.

    The player can skip its first three choices. Along with the first
    four places, inspect the crossing immediately below the cut. Scores
    may tie, so keep distributions over identities at every rank.
    """
    takes, _, n = draws.shape
    # For place k (zero based) subtract the sum of absolute margins
    # from (n - 1 - 2k) times each score. Along descending scores the
    # difference of adjacent logits at i and i + 1 is exactly
    # (2 * (i - k) + 1) * (score[i] - score[i + 1]). The maximum is
    # therefore at k, with no sorting or discrete indices required.
    margins = (draws[..., None] - draws.unsqueeze(-2)).abs().sum(-1)
    slopes = n - 1 - 2 * torch.arange(5, device=draws.device, dtype=draws.dtype)
    logits = slopes[:, None] * draws.unsqueeze(-2) - margins.unsqueeze(-2)
    ballot = (logits / 0.14).softmax(-1)
    shares = ballot.mean(0).flatten(1)
    # A near tie in every performance is different from two decisive
    # performances disagreeing, even with identical vote shares.
    certainty = ballot.square().sum(-1).mean(0)
    others = (ballot.sum(0) - ballot) / (takes - 1)
    agreement = (ballot * others).sum(-1).mean(0)
    return torch.cat((shares, certainty, agreement), 1)


def intervals(draws, mode):
    """What changes together across performances of the very same cue?

    Four readings of pair distance catch repeated poses even with a good
    overall radius. The signed products distinguish e.g. a brush that lifts
    and brightens from one that lifts and darkens. Both populations get
    identical observations. They never share an example or a neighbour.
    """
    takes, batch, channels = draws.shape
    width = interval_width(takes, channels, mode)
    if mode == "order":
        return route_order(draws)
    if mode == "runoff":
        return runoff(draws)
    if mode == "preference":
        return preferences(draws)
    if mode == "blank":
        return draws.new_zeros((batch, width))
    if mode == "proximity":
        cross = draws.new_zeros((batch, width - 4))
    else:
        centered = draws - draws.mean(0)
        i, j = torch.triu_indices(channels, channels, 1, device=draws.device)
        product = (centered[:, :, i] * centered[:, :, j]).mean(0)
        energy = centered.square().mean(0)
        scale = (0.01 + 0.5 * (energy[:, i] + energy[:, j])).sqrt()
        cross = 2 * product / scale
    if mode == "correlation":
        close = draws.new_zeros((batch, 4))
    else:
        i, j = torch.triu_indices(takes, takes, 1, device=draws.device)
        distances = (draws[i] - draws[j]).square().mean(-1, keepdim=True)
        # Smooth coincidence counts. Even exact ties have finite gradients.
        widths = draws.new_tensor([0.075, 0.15, 0.3, 0.6])
        close = torch.exp(-distances / widths.square()).mean(0)
    return torch.cat((cross, close), 1)


class TwoInputs(nn.Sequential):
    """Same weights and first-layer column order as the concatenated host."""

    def forward(self, z, condition=None):
        return super().forward(
            torch.cat((z, condition), 1) if condition is not None else z
        )


class PairedJudge(nn.Sequential):
    def separate(self, packed):
        a = FEATURES + self.draw_width
        b = a + self.rate_width
        y = torch.cat((packed[:, FEATURES:a], packed[:, a + FEATURES : b]), 1)
        c = torch.cat(
            (packed[:, :FEATURES], packed[:, a : a + FEATURES], packed[:, b:]), 1
        )
        return y, c

    def forward(self, y, c):
        h = self.draw_width
        return super().forward(
            torch.cat(
                (
                    c[:, :FEATURES],
                    y[:, :h],
                    c[:, FEATURES : 2 * FEATURES],
                    y[:, h:],
                    c[:, 2 * FEATURES :],
                ),
                1,
            )
        )


def route_codes(z):
    """Play the router's 84/16 blend inside the adversarial game.

    The batch varies fastest, with one row per cue. Shift by one to
    borrow from a different cue. Each sampled row appears in both
    roles, and every take in a pack uses a disjoint pair of draws.
    """
    if z.ndim != 2 or len(z) < 2:
        raise ValueError("Expected at least two style rows")
    return 0.84 * z + 0.16 * z.roll(1, 0)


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
    interface="joint",
    view=None,
    coupling=False,
    style_critic=None,
    condition_scale=1.0,
    route_blend=False,
    features=FEATURES,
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
            parts = (x, mean, deviations[0], deviations[1], 2.5 * std)
            if style_critic:
                parts += (intervals(draws, style_critic),)
            if view in KEY_VIEWS:
                parts += (key_response(x / condition_scale, draws, view),)
            return torch.cat(parts, 1)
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
        if coupling:
            evidence += (style_rate(draws, delta),)
        if view in FLIGHT_VIEWS:
            here, before = here / condition_scale, before / condition_scale
            # This observation belongs to the output, never to the
            # condition. PairedJudge must not leak a vote to the cue.
            flight_terms = (
                flight_rate(here, before, draws, past, temporal)
                if view == "flight"
                else here.new_zeros((len(here), 8))
            )
            evidence += (flight_terms,)
        if view is not None:
            current = listening_view(here, view)
            evidence += (current, temporal * (current - listening_view(before, view)))
        if phase_scale is not None:
            wave = moving_phase(here, phase_scale)
            # The critic can compare direction of rotation *and* velocity.
            # Neither this projection nor a desired output is fed to G.
            evidence += (wave, temporal * (wave - moving_phase(before, phase_scale)))
        return torch.cat(evidence, 1)

    groups = 4 if pack >= 4 else pack + int(distance)
    rates_width = FEATURES + (2 + int(coupling)) * channels
    if view in FLIGHT_VIEWS:
        if channels != 8 or condition_scale <= 0:
            raise ValueError("Flight requires eight outputs and positive cue scale")
        rates_width += 8
    extra = rates_width if temporal else 0
    if view in KEY_VIEWS:
        if temporal or coupling or pack != 4 or channels != 8 or condition_scale <= 0:
            raise ValueError("Key response requires four votes on one reading")
        extra += 9
    elif (view or coupling) and (not temporal or pack < 4):
        raise ValueError("Listen across time using four or more styles")
    elif view:
        if phase_scale is not None or view not in VIEWS:
            raise ValueError("Select one paired critic view")
        extra += 8
    if phase_scale is not None:
        if not temporal or phase_scale <= 0:
            raise ValueError("Phase critic requires positive scale and paired data")
        extra += 8
    width = groups * channels
    if style_critic:
        width += interval_width(pack, channels, style_critic)
    critic = network(features + width + extra, 1, 1)
    separate = interface in ("critic", "both")
    if separate:
        if not temporal or pack < 4:
            raise ValueError("Separate cues require paired readings and packed styles")
        critic = PairedJudge(*critic)
        critic.draw_width = width
        critic.rate_width = rates_width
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
        if route_blend:
            z = route_codes(z)
        if temporal:
            # One latent row per path, shared across both evaluations.
            z = z.view(pack, batch, -1).repeat(1, 2, 1).reshape(2 * pack * batch, -1)
            indices = indices.view(pack, batch).repeat(1, 2).reshape(-1)
        condition = x.repeat(pack, 1)
        proposed = (
            net(z, condition)
            if interface in ("generator", "both")
            else net(torch.cat((z, condition), 1))
        )
        if sigma:
            proposed = proposed + sigma * torch.randn(proposed.shape, generator=noise)
        real, fake = joint(x, y), joint(x, proposed)
        args = ()
        if separate:
            real, c = critic.separate(real)
            fake, other = critic.separate(fake)
            if not step and not torch.equal(c, other):
                raise ValueError("Real and proposed cues disagree")
            args = (c,)
        disc.zero_grad(set_to_none=True)
        score = loss.d_loss(judge(real, *args), judge(fake.detach(), *args))
        (score + penalty(judge, real, fake.detach(), *args)).backward()
        disc.step()
        with critic_g_step_mode(critic):
            gen.zero_grad(set_to_none=True)
            generated = judge(fake, *args)
            measured = judge(real, *args)
            if separate and not step:
                assert getattr(generated, "_t1c_cont_cond", False) and getattr(
                    measured, "_t1c_cont_cond", False
                )
                print(
                    type(loss).__name__,
                    interface,
                    "continuous condition",
                    c.shape[1],
                    "observed",
                    fake.shape[1],
                    flush=True,
                )
            # Preserve the recipe's condition records on both endpoints.
            # critic_g_step_mode already freezes the critic. The old joint
            # experiment retains its exact detached endpoint for replay.
            score = loss.g_loss(generated, measured if separate else measured.detach())
            total = score + spread(prior.z[indices.unique()])
            if hasattr(gen, "set_sampled_rows"):
                gen.set_sampled_rows(prior.z, indices)
            constraint_geometry_backward(total, gen, (score,))
            gen.step()
        if separate and (step in (1, 49) or (step + 1) % 1000 == 0):
            record = getattr(disc, "record", None)
            bank = getattr(record, "cond_fiber_bank", None)
            print(
                "conditional step",
                step + 1,
                "bank",
                getattr(bank, "mode", None),
                "shape",
                getattr(bank, "d_c", None),
                getattr(bank, "d_x", None),
                "generator gain",
                getattr(gen, "_ema_func_gain", None),
                "cooling",
                getattr(record, "_thermal_scale", None),
                flush=True,
            )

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


def train(
    name,
    latent,
    steps,
    out,
    pack,
    distance,
    formulation="unified_v20",
    style_critic=None,
):
    release = release_for(formulation)
    torch.manual_seed(0)
    rng = torch.Generator().manual_seed(601)
    draw = batches(rng)
    recipe = get_recipe(
        formulation,
        z_dim=latent,
        num_particles=N,
        total_steps=steps,
        batch_size=BATCH,
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    net = network(latent + FEATURES, CHANNELS, 0)
    update = game(recipe, net, prior, pack, distance, style_critic=style_critic)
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
        "particlegan": release,
        "recipe": formulation,
        "count": N,
        "z_dim": latent,
        "pack": pack,
        "distance": distance,
        **({"style_critic": style_critic} if style_critic else {}),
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
    parser.add_argument("--style-critic", choices=STYLE_CRITICS)
    parser.add_argument("--pack", type=int, choices=(1, 2, 4, 8), default=8)
    parser.add_argument("--steps", type=int, default=6000)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--recipe", choices=RECIPES, default="unified_v20")
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    if args.pack != 2 and args.distance:
        parser.error("distance requires two takes")
    train(
        args.name,
        args.latent,
        args.steps,
        args.out,
        args.pack,
        args.distance,
        args.recipe,
        args.style_critic,
    )
