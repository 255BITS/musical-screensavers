// Compress offline renders to first and second moments. Runtime launches
// do not read back GPU data or stall the drawing queue at a transition.
import { readFileSync, writeFileSync } from 'node:fs';
import { names } from '../src/radio/catalog.js';
import { menu } from '../src/program.js';
import { catalog } from '../src/holidays/catalog.js';

const sets = process.argv.slice(2).map((path) => JSON.parse(readFileSync(path)));
if (sets.length < 2) throw Error('Pass at least two complete profile runs');
// Two authored cues describe the subject. The rest come from the pixels.
// The first distinguishes radial from horizontal shapes. The second
// distinguishes organic motion from articulated machines and tiling.
const circular =
  'orrery pulsar rings stardust eclipse vitrail turntable marbles trefoil bloom iris mosaic prism garden octopus midnight courtship magnetar koi nautilus cymatics opal vault powers epicycle zoetrope julia'.split(
    ' '
  );
const broad =
  'mirage mycelium murmuration dunes keys pendulum metropolis nave silks railway wishes woodchuck equinox manta polar tesla fractal solstice lampyris domino loom redshift'.split(
    ' '
  );
const flowing =
  'comb mirage medusa mycelium garden murmuration dunes octopus moonbell manta cuttle lava agate silks wishes hearth equinox polar magnetar koi nautilus opal fractal solstice lampyris vault iris julia bloom nave stardust pulsar redshift'.split(
    ' '
  );
const rigid =
  'orrery rings vitrail keys turntable metropolis marbles harmonograph mosaic helix railway musicbox midnight tesla cymatics powers freighter tessera epicycle zoetrope domino umbra reliquary loom'.split(
    ' '
  );
const cards = {};
for (const scene of [...names, ...menu.map((r) => r[0]), ...Object.keys(catalog)]) {
  const rows = sets.flatMap((set) => set[scene].data);
  const [x, y, r, luma, warm, texture] = rows[0].map(
    (_, i) => rows.reduce((a, row) => a + row[i], 0) / rows.length
  );
  const measured = [
    x / 0.108,
    y / 0.164,
    (r - 0.685) / 0.147,
    (luma - 69) / 39,
    warm / 49,
    (texture - 11.5) / 7,
  ];
  const motifs = [
    +circular.includes(scene) - broad.includes(scene),
    +flowing.includes(scene) - rigid.includes(scene),
  ];
  cards[scene] = [...measured.map(Math.tanh), ...motifs].map((x) => Math.round(x * 1000) / 1000);
}
writeFileSync(
  'src/transitions/scenes.json',
  '{\n' +
    Object.entries(cards)
      .map(([key, row]) => '  "' + key + '": ' + JSON.stringify(row))
      .join(',\n') +
    '\n}\n'
);
