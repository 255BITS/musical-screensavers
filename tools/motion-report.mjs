// Compare matched replays. Strong changes include fast intended motion.
// Use the scene breakdown to inspect those cases rather than optimizing
// for the lowest possible score, which would favor a still picture.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [a, b] = process.argv.slice(2).map((path) => JSON.parse(readFileSync(path)));
assert.ok(a && b, 'Pass the two JSON files produced by tools/motion.mjs');
const scenes = Object.keys(a);
assert.deepEqual(scenes.toSorted(), Object.keys(b).toSorted());
function describe(rows) {
  // A second difference needs three frames, so start at change two.
  const motion = rows.slice(1);
  const q = (i, p) => {
    const v = motion.map((r) => r[i]).sort((a, b) => a - b);
    const loc = (v.length - 1) * p,
      lo = Math.floor(loc);
    return v[lo] + (loc - lo) * (v[Math.ceil(loc)] - v[lo]);
  };
  return {
    samples: motion.length,
    median: q(1, 0.5),
    peak: q(1, 1),
    p99second: q(2, 0.99),
    large: motion.filter((row) => row[3] > 0.04).length,
  };
}
const results = scenes.map((scene) => {
  const first = a[scene],
    second = b[scene];
  assert.equal(first.webgl, second.webgl, scene + ' changed renderers');
  const timing = (plate) => plate.frames.map((r) => [r[0], r[7], r[8]]);
  assert.deepEqual(timing(first), timing(second), scene + ' mismatched timing or attacks');
  assert.ok(first.frames.length > 2, scene + ' too short');
  return { scene, before: describe(first.frames), after: describe(second.frames) };
});
const rounded = (x) => Number(x.toFixed(2));
const format = (a, b) => rounded(a) + ' → ' + rounded(b);
console.table(
  results.map(({ scene, before: x, after: y }) => ({
    scene,
    median: format(x.median, y.median),
    peak: format(x.peak, y.peak),
    'p99 second difference': format(x.p99second, y.p99second),
    large: format(x.large, y.large),
  }))
);
for (const which of ['before', 'after']) {
  const total = (key) => results.reduce((n, x) => n + x[which][key], 0);
  const average = (key) => rounded(total(key) / results.length);
  console.log(
    which,
    JSON.stringify({
      scenes: scenes.length,
      measurements: total('samples'),
      meanMedian: average('median'),
      meanPeak: average('peak'),
      meanP99Second: average('p99second'),
      largeChanges: total('large'),
    })
  );
}
