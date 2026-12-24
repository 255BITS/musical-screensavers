# Grown lines: the titles of nave and manta

The course is the words plate thinned to its strokes (nave), or the strokes of the
handwriting pen (manta). For each short window of a stroke a
small ParticleGAN (0.20.0, `unified_v22`) makes how far the cut strays from the
course and how wide it is. `src/radio/grown.js` rasterises those lines into a
plate, and the scene's own shader makes of it a V cut in the floor (nave) or a
healed scratch in the hide of the one below (manta).

What the network does: the unevenness of the line and the change of its width.
What it does not do: the letter shapes (a typeface for nave, the pen for manta),
where the title lies, the taper and depth of each scratch (drawn at random in
`growPen`), the depth profile, the colour, the light.

## Data

nave: nine photographs of Roman inscriptions on marble, The Met Open Access, CC0:
objects 256772, 256771, 256773, 256774, 241996, 241944, 241990, 241931, 241932
(https://www.metmuseum.org/art/collection/search/NUMBER). Boxes as in
`training/matter/lists/nave-set.py`. 241996 and 241932 are held out.

manta: tooth scars on Risso's dolphins, iNaturalist observations, CC BY 4.0:

| file | observation | author |
|---|---|---|
| 20 | 141597940 | Jacobus Retief |
| 49 | 325235443 | Charlotte Kirchner |
| 47 (held out) | 325235440 | Charlotte Kirchner |
| 48 | 325235442 | Charlotte Kirchner |
| 52 | 325235449 | Charlotte Kirchner |
| 58 | 415210580 | Cricket Raspet |
| 17 | 136267556 | Morgan Caygill |
| 46 | 325235438 | Charlotte Kirchner |

(https://www.inaturalist.org/observations/NUMBER). The photographs were cropped,
filtered and traced; only the trained numbers are in this repository.

## Making it again

In the training folder (photographs and runs stay there):

    python stone_mask.py && python stone_data.py     # runs/nave-grow/pairs.npz
    python scar_data.py                              # runs/manta-grow/pairs.npz
    PYTHONPATH=pg20 THREADS=2 python grow_gan.py runs/nave-grow growth-nave 4000
    PYTHONPATH=pg20 THREADS=2 python grow_gan.py runs/manta-grow growth-manta 4000

Held out, step 4000 (sliced Wasserstein against real-against-real = 1; spread of
made and real offset and width): nave 0.55, [0.97, 0.99] against [1.12, 0.99];
manta 0.38, [0.72, 0.87] against [0.84, 0.83].

## Faults

- Filmed beside a plain line (no wander, one width), the difference is slight
  close up and about nothing from a sofa. The data are narrow grooves and scars;
  they do not differ much from an even line.
- Junctions are dropped from the data, so the network has not seen a serif or a
  crossing.
- Thinning loses small features of a typeface, so both scenes set capitals.
- One window of a manta photograph takes in ripples of water.
