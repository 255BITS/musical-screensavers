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

Still weak: some hands write small (the long title), an i joined after an a can
merge into it ("Rain" in one hand), t is often a looped or ticked form.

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

## Careful letters (round four)

The letters which failed on the TV (x, r, k, G, t) were failing in what the pen
was taught and in the draws it was asked with, not in the network's size.

- `hand_clean.py` marks, sign by sign, the share of real letters a reader can
  name (35% for the failing ones, 55% for the rest). The pen learns only those;
  held-out writers stay whole.
- The same warm start and adversarial stage as below, 1500 steps. On the clean
  letters the critic helps: unseen pairs 0.77 after the warm start, 0.87 after.
- `hand_draws.py` chose for each of the sixteen hands and each sign two draws
  of the chance numbers (and the number of strokes) which the reader names well
  and which look, to it, like real letters. x and k are made in two strokes, a
  t's bar must cross its stem, an i must be tall. The player still runs the
  network for every letter; nothing recorded is shipped.

## Letters with the right form (round five)

A reader alone picks shapes which only it likes: an i with two dots, a hooked t
which a sofa takes for an f, a G without its bar. `hand_draws.py` now asks each
try for the form real writers give the sign, before the reader sees it:

- height, depth, width and length of line within the middle of the real ones;
- sign by sign: s turns left, right, left; r has a stem and an arm; t stands
  straight; G has a bar and an open mouth; D is closed; x crosses; k returns to
  its stem; d has its bowl; c is empty in the middle; Y is not a 7;
- in four neighborhoods, with the chance the player adds.

The sixteen hands are chosen there too, from 160 particles, by their worst
letters (this replaces `hand_pick.py`). A hand which still cannot make a letter
borrows that one from the nearest hand which can; the draw names the hand.
`i j t f` are made in one stroke, their dot or bar being the mark output.

In the player the dot and bar keep the network's shape, and are seated: the dot
small and close over its stem, the bar across it (`seated` in hand.js). The pen
lifts before an i, and the letter before an i stands farther off. Word spaces
are a little narrower than the writers left them.

`node tools/hand-titles.mjs` writes 48 real titles to read, and
`node tools/hand-glyphs.mjs` one letter in every hand.

```
python training/hand_draws.py clean.npz m src/transport/cast/hand-data.js   # m: packed.pt, reader.pt
```

The TrOCR table above was measured before these draws and has not been redone.
`SIGNS=Y` chooses only those signs again. Still weak: a few hands' 9, capital Y
and k, a t with a kink, and a closing bracket which looks like a brace.

## Careful letters, retrained (round six)

A stranger read e as l, Y as H or K, the i of Rain as a brace, r as v, G as C
and k as d. More choosing did not mend it, so the pen was taught again:

- `hand_clean.py` now keeps a letter for its form as well as its name: the same
  rules `hand_draws.py` asks of a try (`form`) are asked of the real letters,
  and the best 25 % of the mistaken signs, 45 % of the rest, are learned. 54,287
  of 157,199 training letters.
- In the adversarial stage the reader's loss weighs the mistaken letters 2.5
  times, and a second auxiliary (`shaped`) is how far the pen's own e, i, I, Y,
  r, G, k, v, l, c and t are from the plain form. These are rules added to the
  critic's judgment, not learned from data.
- New form rules for e, r, i, I, h, H, Y, o, a, f and a longer bar for G.

Same commands as above with a clean set: `warm 7000`, `gan 1500 8000 0.3 0.6`.
Reader at step 1500: small letters 0.93, unseen pairs 0.885 (before 0.911 and
0.872); the kernel distance to held-out writers rose to 0.116 (other real
writers: 0.096), the price of learning only careful letters. TrOCR has not been
run again.

In the player a join is made only when it is short and low (under 0.7 x heights,
not from the top of a tall letter): long joins turned "an" into "em" and "nn"
into "mm". So the writing is nearer to print than before.

Still weak, by eye on 60 titles (`node tools/hand-titles.mjs`): "sl" can close
into an H; an o with its exit stroke reads as "ou" or "c" in two hands; the bar
of H wanders in some; "ev" can read "iu".

## How good it was before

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

## What read badly then

`x` in "Six" (as k), `r` (as n), `k` in "Greek" (as h), a t whose bar misses
the stem, and in the joined hands a small gap between words. "Rain" reads at
once. "Six Hundred Years of Gears" and long titles can be read, but not in one
second by a stranger.
