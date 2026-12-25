import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backOf, before, findCrown, lowest, over } from '../src/radio/pelagic-front.js';
import { RAY, TURTLE, WHALE } from '../src/radio/pelagic-bodies.js';

const beats = {
  at: (turtle, who, angle) => Math.cos(angle),
  speed: (turtle, who, angle) => -Math.sin(angle),
};
const size = [2.9, 4.5, 3.7];
// As in pelagic.js: the way over each back, from x, z to x, z.
const ways = [
  [0.05, 0.02, 0.13, 0.5, 0.15, 0.1],
  [0.02, 0.4, 0.245, 0.575, 0.16, 0.13],
  [0.02, 0.3, 0.165, 0.89, 0.5, 0.16],
];

test('a swimmer of the manta scene keeps clear of the back it flies over, at every place and moment', () => {
  findCrown();
  for (const ground of [RAY, WHALE, TURTLE])
    for (const kind of [RAY, WHALE, TURTLE]) {
      if (kind === ground) continue;
      const rel = size[kind] / size[ground] / 20,
        [x0, z0, x1, z1] = ways[ground],
        height = over(kind, ground, rel, ways[ground], 0.1, beats);
      let last = height(0);
      for (let g = 0; g <= 1.0001; g += 0.05) {
        const x = x0 + (x1 - x0) * g,
          z = z0 + (z1 - z0) * g,
          y = height(g);
        assert.ok(Math.abs(y - last) < 0.035, 'an even way');
        last = y;
        assert.ok(y > backOf(ground, x, z, 0, 0, beats));
        // Seen from straight above, nothing of it has to be drawn nearer than it is.
        for (let how = 0; how < 12.6; how += 0.7) {
          const s = before(kind, how, 1, rel, x, y, z, ground, 0, 0, { x, y: 1, z }, beats);
          assert.ok(s > 0.88, `${kind} over ${ground} at ${g.toFixed(2)}, stroke ${how.toFixed(1)}: ${s}`);
        }
      }
    }
});

test('the lowest place of a wing goes down and up with the stroke, on the side that was asked for', () => {
  for (const kind of [RAY, WHALE, TURTLE])
    for (const side of [-1, 1]) {
      const heights = [];
      for (let how = 0; how < 12.6; how += 0.3) {
        const [x, y] = lowest(kind, how, 1, beats, 0, side);
        assert.ok(side * x > 0.45);
        heights.push(y);
      }
      assert.ok(Math.max(...heights) - Math.min(...heights) > 0.1);
    }
});
