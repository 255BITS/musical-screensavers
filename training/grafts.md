# Titles made of the picture

Until now every song title used the same lettering and borrowed two colours from
the picture behind it. Now each of the 53 scenes writes the title in its own
material: bent neon tubes in the city, letters pressed into the record, a name
that burns on the mantelpiece. A small ParticleGAN trained on that scene paints
the strokes while you watch.

## What a graft learns

1. [capture.mjs](../tools/graft/capture.mjs) draws a scene in up to ten seeded
   arrangements, three moments each.
2. [graft.py](graft.py) follows bright ridges through those pictures (a
   tentacle, a groove, the rim of a petal) and straightens each one into a
   strand of 48 × 16 texels.
3. The strands of one scene are reduced to 64 principal patterns. They keep
   80 to 98% of the variation, depending on the scene.
4. A conditional ParticleGAN with 384 prior rows learns how to weigh those
   patterns. Its eight cues are the two main colours of the picture, the width
   of the stroke and its brightness. The critic sees four strands from one
   picture at a time, so it notices a missing kind of strand or a repeated one.

One row of the prior is one complete strand. Moving between two rows turns one
strand into another without a cut, so the letters stay alive while they hold.
The browser runs the network on the processor for eight strands a frame and
paints 32 of them on the graphics chip. Tests compare it with the reference
values that training stored, to within 0.0002.

## Strands with an edge

Blended patterns are soft: they keep about half of a strand's strongest edges
(37 to 55% in the four scenes below), however long they train.
[strands.py](strands.py) changes two things. A strand is now 55 weights and
three colours, and its patterns blend into fields that choose between those
colours, so a border stays sharp. The critic no longer compares weights. It
looks at four painted strands together with the light of their picture.

Silks, eclipse, polar and domino use it. On eight sealed arrangements their
distance to real strands fell from .084 to .066, .037 to .027, .059 to .053 and
.077 to .072. A second random start gave .067, .029, .054 and .072. A Gaussian
that looks up 12,000 stored strands by their light still matches the colours
better in all four. It matches small shapes worse in three and as well in polar.

On the screen the difference is small. Letters are narrow and every cast colours
its strands again, so the other scenes keep their first format.

## What did not work

The first version generated single points: a position across the stroke and a
colour. The critic could only judge points, so every strand of a scene
converged on the same horizontal bands and some hues were wrong. Letting the
network paint whole strands fixed both.

We compared three sizes on the same scenes. 48 patterns with 64 hidden units
looked soft. 96 patterns with 128 units brought back noise and cost 257 KB a
scene. 64 patterns with 96 units kept the texture at 164 KB.

Two arrangements were too few to learn from. A scene picks its palette from its
seed, and a graft that had seen two palettes guessed badly at a third. The second
round used eight arrangements for learning and kept two sealed for the final
measurement. Scenes with a fixed palette, mostly the holiday ones, kept their
first fit.

[grafts.json](../models/grafts/grafts.json) lists every fit: the held-out
distance, the same distance with the cues shuffled, and the distance between two
samples of real strands, which is the best score one could expect.

## Reproduce it

```sh
node tools/build.mjs --qa && node tools/graft/capture.mjs
python -B training/graft.py --jobs 6 --out build/graft/fitted
node tools/graft/pack.mjs build/graft/fitted
# the four crisp scenes
python -B training/strands.py silks --full
for s in eclipse polar domino; do python -B training/strands.py $s; done
node tools/graft/pack.mjs --add build/graft/fitted
```

Each fit runs 6,000 steps on one processor core. Use the pinned versions of
PyTorch, NumPy and ParticleGAN from the [training guide](README.md#reproduce-locally).

## Figures that come and go

At a peak in the music some scenes gather their own particles into a figure: gold
leaves the ring of koi, becomes one great carp, and the carp becomes a dragon.
These are small unconditional ParticleGANs trained on [drawings](figures/). The
[shader](../src/radio/dream.js) runs the whole network once for every particle.
It walks through the prior along a curve that keeps neighbours together, so light
flows through the body, and it blends two generators to turn one figure into
another. While no figure is showing, the networks do not run.
