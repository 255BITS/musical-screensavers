# Nave: the title cut into the floor

Cause in the scene: the church floor is stone, and churches cut names into it. We stop
walking, look down, read, and walk on over the words.

## Data

Photographs of V-cut (incised) lettering in marble, The Metropolitan Museum of Art open
access, CC0. Used: 024-029 and 049 (Roman and Cypriot plaques), 028 and 241932 (held out),
241931 (inscribed stele). Fetched to `data/nave/{raw,more}`, pages in its `SOURCES.tsv`
(`https://www.metmuseum.org/art/collection/search/<object id>`). Dropped: CC BY-SA 007,
relief and painted slabs, thin or rusty lettering whose grooves did not segment.

Each was cut to its lettering and resized so capitals are 38 px high (boxes below and in
`lists/nave-set.py`; it writes `data/nave/set`, from which the nine pictures named here
are copied to `data/nave/use`).

    name: x0 y0 x1 y1, capital height / width
    024 .17 .12 .85 .90 .062    025 .07 .13 .88 .88 .055    026 .14 .17 .87 .85 .065
    027 .12 .14 .90 .84 .055    028 .19 .18 .84 .80 .075    029 .19 .17 .83 .83 .105
    049 .19 .15 .83 .75 .09     241931 .14 .09 .85 .53 .058 241932 .16 .29 .96 .78 .044

    matter.py prepare data/nave/use runs/nave --extract cut --upright --long 100000 --trim 0 --share .26 --contrast 0 --crops 7000

`--extract cut`: the groove is found where the light changes much (a shaded wall beside a
lit one). The network's condition is only its spine at one width, spurs pruned; the target
is the real groove. So serifs, wedge ends, swelling, chips and dirt are the network's.
Color is the stone without the photographer's light; relief is a V whose width is the real
groove's; cover is the groove. The scene's window light does the color.

## Numbers (held-out whole photographs, step 800; real against real is 1)

by distance 11.8, patches 19.3, line agreement .769 (real .636), spread .63. Step 500: 12.3,
19.2. The distances are far from 1 because relief and cover are made from a segmentation
and two held photographs are unlike the rest; read the pictures, not the ratio.

## Faults

- Strokes waver and are thinner than a mason's; more training may steady them.
- The longest titles are small (capitals about 30 px at 1080).
- A candelabrum can stand before the first letter.
- Folded or open floor: the strip (seen 0).
