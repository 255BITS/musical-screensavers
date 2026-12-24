# Titles painted by matter

A small conditional ParticleGAN 0.20.0 (recipe `unified_v22`) learns from
photographs of real stuff what it looks like where a line or a shape runs
through it. `src/radio/matter.js` then paints any title as that stuff on the
graphics card: a different particle every time, and drifting while it is held.

    matter.py   prepare: photographs -> crops with their condition; titles
    net.py      painter, critic, training, measures, export
    plates.mjs  the real word plates of three titles, to look at
    card.mjs    the card against the reference numbers, and what it costs
    lists/      which photographs, and which part of each

## The model

- Condition: signed distance to the edge of the line, clipped at .5 em and at
  4 px. 1 em is 48 px.
- Noise: a particle (16 numbers, learned prior of 1024), a field of 4 numbers at
  the corners of 16 px cells (it drifts), and one number a pixel of grain.
- Out: color (3), relief, and `cover`, how much of the line's pigment is there.
  All are measured on the photograph.
- Fully convolutional, 8 layers from 1/8 size to full. About 200 KB, weights in
  whole numbers.
- Critic: sees picture and condition together, at full size and at three smaller
  ones. Conditional transport compares the color at five distances from the
  line, given the distances pooled to 4 x 4.

## A new material, from folder to film

On the render machine, with the photographs in `I/data/SCENE/`, one
`SOURCES.tsv` naming page and license of each. Copy `matter.py`, `net.py` and
`lists/` to `I/matter-code/`. Here `I` is
the working folder and `W` is `runs/SCENE`.

1. Three word plates (on the laptop, from the worktree; any scene with words):

       far fw 'node tools/build.mjs --qa >/dev/null; PIECES=agate node training/matter/plates.mjs'
       scp build/shots/plates.json HOST:I/W/
       ./py20 matter-code/matter.py titles W W/plates.json

2. Crops and their condition:

       ./py20 matter-code/matter.py prepare data/SCENE/set W --list matter-code/lists/NAME.txt \
         --extract regions --long 2200 --stroke 7

   **Look at `W/pairs.jpg`**: photograph, mask, six crops with their conditions.
   The last line prints the quartiles of the stroke width. Aim for a median of 5
   to 9 px, as letters have. Change `--long` until it is so. This is the knob
   that matters most.
   - `--extract regions`: patches of one pigment (marble, lichen, rust).
   - `--extract dark` or `bright`: cracks, twigs, veins; caustics, filaments.
   - `--extract mask --masks DIR`: your own masks, `DIR/NAME.png`.
   - `--contrast` (1.6): how clearly a crop must show its shape in color alone.
     Lower it for faint stuff, but the letters will be faint too.

3. Train, in runs under twenty minutes. The same tag goes on where it stopped:

       nohup ./train20 -u matter-code/matter.py train W a 3000 1500 > W/a.log &   # to step 1500
       nohup ./train20 -u matter-code/matter.py train W a 3000 > W/a2.log &       # to 3000

   Every 500 steps it writes `W/a-STEP.jpg` and `.pt`, and one line of measures.

4. Measure and export:

       ./train20 matter-code/matter.py compare W a
       ./py20 matter-code/matter.py export W a matter-SCENE W/out

5. Put `matter-SCENE.{bin,json}` into `models/`, add the name to `painters` in
   `src/radio/catalog.js`, and in the scene, after it has set its own prepass and
   dispose:

       painter(w, models.nets['matter-SCENE'], (line, round) => score);

   The score picks among particles by the color of the line and round it. In the
   surface shader, after `matterGLSL`: `Matter m = matter(p);` with `p` as
   `words(p)` takes it, gives `m.tone`, `m.height`, `m.cover` and `m.d`.
   `m.tone` is as in the photograph (raise to 2.2 for linear light).

6. Check and film:

       far fw 'node --test tests/matter.test.mjs'
       far fw 'node training/matter/card.mjs matter-SCENE'    # worst of 255: under 1 in Chromium, 5 in Firefox
       far fw 'node tools/build.mjs --qa >/dev/null; PIECES=SCENE node tools/words-film.mjs'

   `TITLE="Rain"`, `TITLE="Don't Stop Believin' (Live at the Greek Theatre)"`.

## Reading a sheet

Rows: condition, the real crop, three particles, `cover`, then the titles.

- Good: the particle rows are stuff you could mistake for the real row, with the
  shapes where the condition has them; three clearly different colorings; the
  titles readable.
- Bad, seen here: checkerboard or woven hatching (nearest upsampling); a
  repeating wave in the ground (noise whose strength varies inside a cell);
  embossed edges (a critic or a transport feature that rewards edges); fine fur
  all over (line shapes in the crops far busier than letters).

## Where marbled paper stands (not yet good)

The model held here (`runs/agate`, tag `b`, step 3000) keeps a title readable,
but it does **not** look like marbled paper. On screen the letters are grainy
cream with a dark furry rim. Against held-out photographs it is about 4 times
as far off as real against real by color at distances, and 10 times by patches.
What to try next, in order:

- Smoother masks (`tidy` in `matter.py`, crumb 150, blur 2.5). One run was
  started and never finished because the card was taken.
- Fewer speckled (stone, spot) papers, more swirls, veins and combs.
- Longer adversarial training and a wider critic.
- `regions` makes the line one pigment, so veins inside the letters are not
  something the condition asks for. A mask drawn from larger shapes would.

Sources and licenses: `lists/marbled-sources.tsv`.

Lessons: full-resolution scans beat thumbnails; Wikimedia answers 429 to fast
downloads, so wait as long as it says; upsample bilinearly; keep noise variance
constant; the warm-up (each particle tied to one crop) is what gives spread.
