# A growing tip

One small ParticleGAN 0.20.0 (recipe `unified_v22`, about 90 KB) for anything
which grows or jumps as a thin line: fungal cords, twigs, sparks. It learns from
traced recordings **what the real thing does round its own smooth course**: how
far it wanders to either side, how thick it is, and where something leaves it,
at what angle and how far. `src/radio/growth.js` then grows it along any guide.
The network never sees a letter and never paints.

## 1. Trace your recordings into cords

`trace.py` does it for bright threads on soil (fungus trays). For other stuff
write your own tracer; `train.py` only reads this `.npz`:

    points (n, 3)  x, y, width, about one point a step (a step: 2-3 widths), root first
    start  (c + 1) where each cord begins among the points (int64)
    home   (c)     which held-out unit it came from: a tree, a photograph, a bolt
    forks  (f, 5)  cord, point, side (-1 or 1), angle (radians), length (steps)
    homes  names of the units; those ending "_3" are held out, else every 7th

## 2. Train, look, export

A few minutes to half an hour on two threads:

    export OMP_NUM_THREADS=2      # with ParticleGAN 0.20.0 installed
    python train.py train cords.npz WORK 6000
    ... train.py export cords.npz WORK growth-SCENE OUT

Every 500 steps: `WORK/sheet.png` (real cords above, grown below over the same
guides) and a line of measures on held-out units: `distance` (generated against
real windows over real against real), `rough`, `forks`, `spread` (1 is as real).
Put `growth-SCENE.{bin,json}` into `models/` and the name into `painters` in
`src/radio/catalog.js`.

## 3. Grow

    const net = growthNet(models.nets['growth-SCENE']);
    const work = grow(net, guides, { step, rng, clear, branch });
    // run a little in each frame (spend); the result is the strands

A guide is `{ points: [[x, y], ...], width }` with, if wanted, `born`, `speed`,
`wander` (1 as the real thing), `forks` (share of the side branches taken),
`reach` (longest branch), `depth` (branches of branches), `taper: [from, to]`.
`step` is the length of one network step in your units: it sets the scale of the
wander. A strand is `{ points: [x, y, ...], width, born, parent, at, depth }`,
mothers before daughters. Units, drawing and light are the scene's business:
see `src/radio/mycelium-words.js`, which draws strands into the same height and
light pictures its ground shader already reads.

Letters turn far harder than real cords: keep `wander` near .4 along them and
let lead-ins and branches (`wander` 2) show what the network does.

## Data used by mycelium

"Fungal Network Grazer Analysis - Dataset", M. Fricker, C. A. Aguilar-Trigueros and
L. Boddy, https://zenodo.org/records/14931953, CC BY 4.0. *Phanerochaete velutina* and *Phallus impudicus*, days 4 to 38: 28 photographs, 7,870 cords,
7,018 forks. Tray 3 of each fungus is held out on every day.

## How good it is (mycelium, held-out trays, 9,387 windows)

After 6,000 steps (31 minutes on a loaded machine): distance 3.25 (real against real is 1), roughness .86,
forks .57 of the real rate, spread .59. The sheet of grown beside real cords
looks alike, but the numbers say it wanders less and forks less than the fungus
does. On the screen it shows in lead-ins, feeders and forks. In letter strokes,
filmed against a plain smooth guide, a viewer on a sofa would hardly see it.

## The twigs of solstice

`twigs.py` traces bare trees photographed against the sky: dark wood is thinned
to its middle lines and the shortest way from the foot makes the tree of cords.
`twigs.json` lists the seven photographs (CC0, public domain or CC BY 2.0 from
Wikimedia Commons, with their pages and authors) and the part of each which was
used. 3,143 cords, 102,846 points, 3,098 forks; two trees are held out whole.

    python twigs.py PHOTOS twigs.json twigs.npz
    python train.py train twigs.npz WORK 6000      # 28 minutes, two threads, busy machine
    python train.py export twigs.npz WORK growth-solstice OUT

Held out: distance 2.31 (real against real is 1), roughness 1.18, forks .58 of
the real rate (counting strong ones), spread .56. So it kinks a little more than
a real twig and repeats itself more. Its fork signal is faint: at the usual
threshold it forks a seventh as often as the trees, so solstice asks for fainter
rises (`least`). `src/radio/wonders/solstice-words.js` draws the strands with
the tree's own ribbons and leaves.

## The cuts of nave and manta

They have their own tracing and training; see [stone.md](stone.md).
