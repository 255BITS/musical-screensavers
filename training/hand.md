# The pen that writes titles

The harmonograph writes the song title on its sheet in handwriting. The strokes
are drawn by a small network in the player (`src/transport/cast/hand.js`,
149,339 weights for the pen and a small spacing
model in `hand-data.js`, 292 kB). Nothing recorded is replayed
or shipped.

## What it learns

p(a letter's pen path, lifts, timing, dot or bar, and join | the letter before,
the letter, the letter after, how the pen left the last one, the number of
strokes, who writes). A particle of the prior is a hand.

Data, all read only as data (credits in `notices/handwriting.txt`):

- PluColl (L. Schomaker, NICI and HP, 1994), CC BY 4.0,
  doi:10.5281/zenodo.7894283: small letters and their joins, with time.
- UJI Pen Characters v2 (Llorens et al., 2008), CC BY 4.0, UCI dataset 177:
  capitals, digits and signs, single characters.
- NIST Special Database 19, full page forms (US government work): only the
  space between words is measured, and only that statistic is kept (24
  quantiles a writer, 1,347 writers from 3,000 forms; median 0.96 x heights).

Neither pen set records pressure: the nib is down or up. So thick and thin is
still a rule (the width of a nib held at an angle), not learned.

Writers `annemiek floris ineke katrien mark paulus rintje tineke` and 25 letter
pairs (`hand_prep.UNSEEN`) are held out.

## Steps

```
python -I training/hand_cut.py DATA cut.pkl       # DATA: plucoll/unpack, ujipen2/u
python training/hand_prep.py cut.pkl data.npz
python training/hand_gan.py data.npz m reader     # judges legibility, not shipped
python training/hand_gan.py data.npz m warm 12000
python training/hand_gan.py data.npz m gan 2500 8000 0.08 1.5   # steps, schedule, reader weight, critic rate
python -I training/hand_words.py hsf_page.zip words.json FORMS_DIR
python training/hand_space.py data.npz m          # p(gap | two letters, hand)
python training/hand_export.py data.npz m m/served-1500.pt words.json src/transport/cast/hand-data.js
python training/hand_measure.py data.npz m/packed.pt
node tools/hand-sheet.mjs                         # LOOK at build/figures/hand-pen.png
node tools/hand-lines.mjs training/hand_phrases.txt lines.json
python training/hand_read.py TROCR data.npz lines.json        # the outside judge
```

`warm` is supervised regression. `gan` is ParticleGAN 0.20.0 (unified_v22)
from there: a particle is a hand, the critic sees two neighboring letters and
a third by the same writer, transport runs on letter features (shape, width,
slant, path, join, gap, time), writers' letters are balanced, and a reader's
loss is a protected auxiliary. The shipped pen is step 1500.

## The rules that were learned instead of written

- Letter gaps: a three-bell mixture of p(gap | the outline of the letter
  before, the outline of the next, hand). On pairs never seen its log loss is
  -0.29 against 0.55 for one bell.
- Word gaps: a real writer's distribution (NIST), with a floor tied to the
  hand's own letter gaps.
- Dots and the bar of t: the network's mark output, with no hand-set clamps.

Still hand-set: lean limits, the floor under word gaps, row step, nib width.

## Why training used to collapse

The critic could win on tablet tremble the network had no reason to learn.
Real and drawn strokes are now projected onto the same cubic B-spline (about a
third as many knots as points) before the critic and at serving. A smaller
critic and `d_lr_mult` help. No collapse in 2,500 steps, but after 2,000 the
letters drift from the real ones again, so an early checkpoint ships.

## How good it is

The outside judge is `microsoft/trocr-base-handwritten` (MIT), which chose
nothing. Share of characters it reads wrong in 70 lines drawn as the screen
draws them (30 titles and 40 lines of chance letters):

| pen | chance letters | all | lines the real hands also write |
|---|---|---|---|
| shipped before | 0.49 | 0.26 | 0.23 |
| regression alone, new rules | 0.42 | 0.22 | 0.22 |
| adversarial step 1500, shipped | 0.44 | 0.23 | 0.19 |
| held-out writers' own letters | 0.61 | 0.32 | 0.32 |

(The last row is low partly because lone letters of real writers, set side by
side, are not a line of writing.)

**So the adversarial stage does not yet carry the hand.** The training reader
says it does (small letters 0.81 to 0.92, unseen pairs 0.73 to 0.88), but that
reader is the auxiliary loss. The outside judge sees the same pen on all lines
and a little better only on titles. The gain since the old pen comes from the
smoothing, the data handling and the spacing. The kernel distance to held-out
writers in reader features stays about where regression left it (0.076 to
0.077; two sets of real writers: 0.038). A run with the reader loss off, to see
what the critic does alone, has not been made.

Word shapes against held-out writers (Wasserstein-1 in units of their spread,
eight measures averaged): other real writers 0.13; shipped hands 0.28 (old:
0.47); random particles 0.17 (old: 0.44). The reader picks the shipped hands,
which costs likeness.

## What still reads badly

`x` in "Six" (as k), `r` (as n), `k` in "Greek" (as h), a t whose bar misses
the stem, and in the joined hands a small gap between words. "Rain" reads at
once. "Six Hundred Years of Gears" and long titles can be read, but not in one
second by a stranger.
