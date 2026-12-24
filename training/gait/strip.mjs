// Poses for strip.py: node training/gait/strip.mjs recorded.json > poses.json
// The recorded strides are read by the same geometry as the painted ones.
import { readFileSync } from 'node:fs';
import { Locomotion, Stride, twoBone } from '../../src/radio/locomotion.js';

const record = JSON.parse(readFileSync('models/gait/gait.json')),
  horses = new Locomotion(new Uint8Array(readFileSync('models/gait/gait.pgn')), record),
  recorded = JSON.parse(readFileSync(process.argv[2]));

// Upper bones are not measured; these proportions are only for the drawing.
const skeleton = (stride, phase) => {
  const pose = stride.pose(phase);
  return pose.legs.map((leg, i) => {
    const fore = i % 2,
      at = fore ? 0.46 : -0.46,
      root = [fore ? 0.03 : -0.04, fore ? 0.76 + pose.front : 0.9 + pose.rear],
      top = twoBone(root, leg.knee, fore ? 0.22 : 0.36, fore ? 0.36 : 0.36, fore ? -1 : 1);
    return [root, top.middle, leg.knee, leg.fetlock, [leg.x, leg.y]].map(([x, y]) => [x + at, y]);
  });
};
const out = recorded.map(({ name, gait, speed, row }) => {
  const curves = Float32Array.from(row.flat()),
    mean = (c) => row.reduce((a, r) => a + r[c], 0) / row.length;
  const real = new Stride({
      gait,
      speed,
      length: mean(20),
      on: [0, 1, 2].reduce(
        (on, i) => [...on, (Math.atan2(mean(22 + 2 * i), mean(21 + 2 * i)) / (2 * Math.PI) + 1) % 1],
        [0]
      ),
      duty: [0, 1, 2, 3].map((i) => mean(27 + i)),
      curves,
      bones: record.bones,
    }),
    made = horses.stride(gait, speed, 3);
  const row8 = (stride) =>
    Array.from({ length: 8 }, (_, k) => ({
      legs: skeleton(stride, k / 8),
      down: stride.pose(k / 8).legs.map((l) => l.down),
      ...stride.trunk(k / 8),
    }));
  return { name, gait, speed, recorded: row8(real), painted: row8(made) };
});
console.log(JSON.stringify(out));
