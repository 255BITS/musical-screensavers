# Lightwriting

In the jellyfish scene the song name grows tentacles. At the lake it leaves a broken reflection. A line can start in one picture and let go in another. The letter shapes remain the same. Twenty-eight new conditional ParticleGANs handle different parts of that performance.

The [character study](letterpress.md) covers another 128 generators for accents, symbols and punctuation. It shows how we tested the width of a ring and checked that the short line under the o in № still appears when only a small fraction of the particles reach the screen.

## How a song finds its place

1. The renderer meters its own picture before drawing any player art. It integrates a 128 × 72 sample down to a 32 × 18 RGB light field. WebGL uses asynchronous readback during playback. Switching scenes invalidates a late reading. The host only needs this small field, a reserved rectangle for any holiday greeting, motion cues and a short history of the music. Song names and player commands stay with the host.
2. **Lightwell** scores candidate positions from local brightness, edges, colour, contrast and the direction of a nearby light. The [layout](../src/transport/setting.js) reserves space for the controls, the greeting and moving subjects such as the tree. It chooses one position for the lifetime of a line. A change in brightness can light up a stroke without displacing the word.
3. Each letter supplies a stable set of PGN1 particles. **Hairline** reads their neighbourhoods to vary the pressure and direction of the nib. **Glaze** reads the changing colour and brightness under the line. During a hold, **Rubato** responds to 16 channels of musical history and **Swash** bends the baseline at successive anchors. A drum hit can travel across an assembled word. It cannot trigger a fresh layout.
4. A [scene pairing](../src/transport/materials.js) chooses among **Anemone**, **Orbits**, **Cadenza**, **Cinders**, **Waterline**, **Lattice**, **Rosette**, **Argent**, **Voltaic** and **Auroral**. Each learns a different family of flights. The inputs include position along the flight, lane, destination, lighting, direction and measured musical features. A line keeps its incoming motion through a scene change. The picture visible at release chooses how the ink departs.
5. **Crosslight** samples the same transition that is moving across the picture. The viewer sends a 64 × 10 grid of coverage values. At nine places along the bent line the player measures the edge and its direction. The network shapes the local lift, glint and transfer of colour. It keeps the same latent sample for the entire pass. With an older viewer the player can still use the two scans along the control rail.
6. **Moonglade** breaks a reflection into 28 horizontal strips of light. The generator places each one in a moving wave field, taking the music and the brightness of the scene into account. The viewer projects the horizon through the camera for both sides of a crossing. A line can stay high in the sky while its image breaks up on the lake. The ripple samples the transition at the surface, where the timing can differ from that of the word.
7. **Silkweed** grows a translucent comb from the lowest particles in a word. One prior row follows 17 points from the root to the tip. **Dewfall** uses the gap to the water when choosing the drift, recoil and expanding wake of a drop. Both read the music, the angle and colour of the ink and a continuous phase. The [renderer](../src/transport/flourishes.js) joins the samples, keeps roots attached to letters and constrains a splash to land on the water.
8. **Nacre**, **Kiln**, **Dichroic**, **Mica**, **Lacquer** and **Brass** give the strokes their [surface](../src/transport/inlay.js). One learned prior row travels with the word. Each generator reads the music, the local light from Glaze and the angles of two incident waves at 45 places. Both renderers sample this field at each grain, including the slope from Hairline. During a transition only the two visible surfaces run. They meet where Crosslight sees the actual edge of the new picture.
9. **Hoarfrost**, **Garland** and **Goldleaf** put moving pressure, timing and glints into seasonal inscriptions, including those in the standalone Steam viewer. See [holiday ink](../src/holiday-ink.js) for the holiday assignments and the shared WebGL and Canvas sampling code.

The renderer anchors the two ends of each flight, interpolates neighbouring samples, limits highlights and draws the light. A reflected stroke is an optical effect of the same particles. There is no second alphabet for reflections and no fitted path stored in the viewer. The [training examples](lightwriting.py) are authored distributions, including variations in a hand, exposed to the discriminator during training. We keep the chosen generator and its learned prior intact. The [packing check](../tools/quills.mjs) verifies that the player and the public model files contain the same bytes.

## Did the networks learn the inputs?

The [full report](lightwriting-results.txt) measures the frozen generators on unseen samples. The negative control rolls the measured inputs by 163 observations while retaining position and the same prior rows. Lightwell's mean absolute error on the held-out crops was 0.0430 with the right lighting and 0.3856 with mismatched lighting. For Glaze those errors were 0.0758 and 0.3989. Hairline also has a complete unseen **face** as a test. Its error there was 0.0978 versus 0.4244.

We held the music fixed and swapped the transition geometry under Crosslight. Mean absolute error rose from 0.0354 to 0.3738. With the edges from Afterimages it rose from 0.0360 to 0.3922. Moonglade saw the same wave positions with the wrong music. Its error rose from 0.0399 to 0.1152 on the holdout.

For the two smallest gestures we kept the same phases and changed only the music. The errors rose from 0.0377 to 0.1461 for Silkweed and from 0.0370 to 0.1412 for Dewfall. We compared two fits per model by validation score. With six inputs, a scale of 0.42, a temporal weight of 3.2 and 4,900 steps the scores were 0.0630 and 0.0599. With eight inputs, a scale of 0.37, a weight of 3.8 and 4,600 steps they were 0.0688 and 0.0608. These runs changed several parameters and the seed. They select a whole checkpoint without isolating the effect of any single change.

For every model we also held the cue constant and evaluated the entire prior, repeating this at 24 cues. All 384 rows gave distinct outputs at every tested cue. The last section of the report gives the effective rank of each output cloud, measured by the entropy of its covariance spectrum, and the fraction of raw coordinates outside the renderer's range. Distinct rows alone would say little about whether the model uses its inputs or concentrates them into a narrow band.

### Does a new piece of music make a difference?

We kept all three movements of the [Lightwriting score](../tools/lightwriting.py) outside the training and selection sets. We encoded the 60 seconds twice, once directly and once through the meter filter, retaining 3,600 pairs of neighbouring frames in their own file. Across the 24 time-varying generators with music as the test input, mean absolute error on this score was 0.0382. When we shifted the music relative to each sampled cue it rose to 0.1073. Every generator's error at least doubled. These numbers measure agreement with the authored distribution at its central style. Aesthetic judgements still need playback. The three static probes use image or type data, and Crosslight has its own paired recordings of transition geometry.

We compared two condition scales for each surface. Both fits used seed 0, 4,900 steps, six latent dimensions, groups of four and a temporal weight of 3.2. We used the lower validation score to select the complete checkpoint. The final two columns measure the selected generator on the separate Lightwriting score.

| Ink | Score at 0.42 | Score at 0.325 | Correct music | Shifted music |
| --- | ---: | ---: | ---: | ---: |
| Nacre | **0.05918** | 0.06035 | 0.03769 | 0.07754 |
| Kiln | 0.05804 | **0.05693** | 0.03226 | 0.10909 |
| Dichroic | 0.06211 | **0.05687** | 0.03469 | 0.08433 |
| Mica | **0.05953** | 0.06263 | 0.03742 | 0.09137 |
| Lacquer | 0.06103 | **0.05891** | 0.03598 | 0.09293 |
| Brass | **0.05913** | 0.06147 | 0.03518 | 0.09894 |

To repeat the two fits change `--scale` between 0.42 and 0.325 and give each its own output folder.

```sh
python training/crossings.py --names nacre kiln dichroic mica lacquer brass --scale 0.42 --steps 4900 --pack 4 --seed 0 --latent 6 --temporal 3.2 --out build/shells
```

### Why scale the condition?

In early trials some models reproduced the general shape but moved too far between adjacent moments. We trained six [matched Anemone runs](lightwriting-paired.txt), changing only the scale applied to all 16 observations, both in training and at playback. We kept the same temporal critic, seed, six latent inputs, batch, schedule and 1,200 steps in each pair.

| Seed | Velocity error at 1.0 | Velocity error at 0.42 | Speed ratio at 0.42 |
| --- | ---: | ---: | ---: |
| 0 | 0.4164 | 0.2250 | 1.017 |
| 42 | 0.4216 | 0.2257 | 1.024 |
| 91 | 0.3987 | 0.2347 | 1.044 |

At the smaller scale the motion was closer to the target across all three pairs and retained its speed. The final generators use their own recorded scales. This experiment describes Anemone at one training budget. It does not establish an optimal scale for all ParticleGANs.

## How much does a readable letter move?

We replayed the 12 scene pairs from the film in the [lab](../tools/lab/hold.mjs) with *Cœur de mer* held in view. Each trial uses two stills, the transition's actual moving edge, a three-second crossing and 91 observations. The second pass shares the lead-in, light fields, transition, starting positions and seeds. Only the lettering receives silence from the start of the crossing. The music continues to drive the transition in both passes.

We tracked the mean position of the deposits in each character, then the mean for the entire line. The table shows the distance in pixels between consecutive observations, scaled to 1920 × 1080 at 30 Hz. Each pass contains 1,080 line movements and 9,720 character movements.

| Input to the lettering | Measurement | Median | 95th percentile | Maximum |
| --- | --- | ---: | ---: | ---: |
| Score | Whole line | 0.16 | 0.48 | 0.91 |
| Silent | Whole line | 0.10 | 0.34 | 0.76 |
| Score | Single character | 0.37 | 1.49 | 4.25 |
| Silent | Single character | 0.23 | 0.76 | 3.39 |

Measuring letters separately catches opposing movements that cancel in a line. The music also changes the light. At each instant we compared the mean luma of the deposits before blur and compositing. The median absolute difference between passes was 34.76 on a scale of 0 to 255. These measurements describe one readable phrase with these cues. They exclude gathering, release and reflections. Different scene captures can change the result.

After `npm run lab:crossings`, run `node tools/lab/hold.mjs` from the project root. The check flags a single-frame move of at least 1/20 em for the entire line or 1/8 em for one character. These limits apply to the test. The live player does not use them to clip the animation.

## Cost of the moving type

We measured the CPU time spent on the player’s lettering at a 1920 × 1080 viewport. The [benchmark](../tools/benchmark-lettering.mjs) uses the jellyfish scene's cues, a fixed light field and one simulated music step per 1/30 second. It measures from the vocal response through the draw call, including Canvas work or submission to WebGL. It excludes the underlying scene and time for the GPU to finish. These figures are from Chromium on a Radeon 760M system.

| First phrase | Particles | WebGL median / p95 | Canvas median / p95 |
| --- | ---: | ---: | ---: |
| Cœur de mer | 4,855 | 0.8 / 1.6 ms | 3.6 / 5.5 ms |
| I Will Follow You into the Dark (Live in London) | 12,695 | 1.2 / 2.0 ms | 7.5 / 9.6 ms |

The figures describe the readable hold. The benchmark also reports setup, gathering, release and rest. The longest single release draw for the longer name took 21.8 ms in Canvas. Preparation is split over several frames, and the same character positions survive every change of light.

```sh
SCENE=medusa TITLE='Cœur de mer' node tools/benchmark-lettering.mjs
CANVAS=1 SCENE=medusa TITLE='Cœur de mer' node tools/benchmark-lettering.mjs
```

## Reproduce

Use the [pinned environment](README.md) and run from the project root. The four compressed training tables contain signed observations and labels. Prepare the five original scores as in [Afterimages](afterimages.md). Replaying the fits from the published tables requires no browser or private music.

```sh
python -B -m tools.lightwriting
node training/memory.mjs --afterimages --lightwriting
python training/reproduce.py --names nacre kiln dichroic mica lacquer brass lightwell glaze hairline rubato swash anemone orbits cadenza cinders waterline lattice rosette argent voltaic auroral hoarfrost garland goldleaf crosslight moonglade silkweed dewfall --out build/pens --run
python training/audit_lightwriting.py --lightwriting --models build/pens
python training/audit_lightwriting.py --lightwriting
```

Run the matched comparison with one CPU thread per process.

```sh
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
for seed in 0 42 91
do
  for trial in unit scaled
  do
    scale=1
    if [ "$trial" = scaled ]; then scale=0.42; fi
    python training/crossings.py --names anemone --seed "$seed" --steps 1200 --latent 6 --temporal 3.2 --pack 4 --scale "$scale" --out "build/pairs/$seed/$trial"
  done
done
python training/audit_lightwriting.py --paired build/pairs
```

### Where the lighting came from

[Print Light](print-light.mjs) measures local neighbourhoods of the original 188 letter generators. It splits the serif face into 70 training, 12 validation and 12 unseen characters. All 94 sans-serif characters form the independent face test.

Lightwell and Glaze use 4,452 frames from 53 scenes in both renderers. Each seed contributes six frames per scene. At eight locations per adjacent pair we measure what was visible and how the light changed. That gives 29,680 examples per table. Training uses four seeds over two original scores. Crossings supplies validation, Afterimages the holdout and Electric Reef the independent test. The tables freeze the observations so differences in drivers, renderers or future changes to the art need not change the experiment.

[Ink Edge](ink-edge.mjs) runs all twelve transitions on 408 different ordered pairs of scenes. It keeps two adjacent observations of the same point, giving extra weight to spots where the pictures meet. Of 18,636 pairs, 9,912 go to training, 2,201 to validation and 2,217 to the holdout. Electric Reef and Afterimages supply separate checks with 2,134 and 2,172 pairs.

To regenerate the observations in a clean checkout, prepare the five scores as in [Afterimages](afterimages.md), then run the following. Re-recording pictures can produce different tables.

```bash
node tools/build.mjs --qa
mkdir -p build/maps
for mode in gl canvas
do
  unset CANVAS
  if [ "$mode" = canvas ]; then export CANVAS=1; fi
  for spec in night-drive:1431:4 waltz:2803:11 night-drive:3539:14 waltz:7193:7 crossings:4111:0 electric-reef:5877:17 afterimages:8807:1
  do
    IFS=: read -r score seed offset <<< "$spec"
    SCORE="$score" SEED="$seed" OFFSET="$offset" LEAD=58 TICKS=720 MAPS=1 node tools/motion.mjs build/qa/index.html "build/maps/$mode-$seed.json"
  done
done
unset CANVAS
node training/print-light.mjs
node training/print-light.mjs build/maps
node training/ink-edge.mjs
```
