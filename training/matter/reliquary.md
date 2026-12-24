# Reliquary: the title poured on the flagstones

The network makes how a poured line lies: given the last four steps of a line
(a step is half a line width), the next four, each the flour at 15 places across
and how far the line strays. The scene fills that with its own grains along the
pen strokes of the title (`wonders/reliquary-words.js`).

Data: seven photographs of kolam (rice flour poured by hand), CC0, public
domain or CC BY 2.0, listed in `lists/reliquary-pour.tsv`. Credit is owed for
the CC BY ones. The pictures are kept outside the repo, in
`data/reliquary-pour`; they are not in the repo.

Preparation (`../reliquary-pour/pour.py`): white ridges followed, a profile
taken across each step, neighbouring lines cut off. `pour_gan.py`: ParticleGAN
0.20.0, unified_v22, 8000 steps, about 12 minutes on two processor threads.
Held out: all of one photograph (k21). Sliced Wasserstein against the held out
windows, as a multiple of that between two real halves: 0.66. Spread 0.67
against 0.88 real.

In the scene: an x height of 40 to 65 lines of 1080, poured down the middle of
the nave inside the candles at the piers. A title which cannot have 40 goes to
the strip (two rows of more than about 20 ems, so most long ones).

Faults: the profiles come from photographs, so heap height is inferred from
how white and full a line is, not measured. The model is narrower than the
data. To write without gaps the scene keeps a core along the middle of every
stroke, so from a sofa the learned line differs from an even bead only a little:
lumps and thick and thin places.
