// Poses for leap_strip.py: node training/gait/leap_strip.mjs MODEL_DIR recorded.json > poses.json
// A recording is read by the same reader as the painted leap.
import { readFileSync } from 'node:fs';
import { Leaps } from '../../src/radio/leap.js';

const [dir, file] = process.argv.slice(2),
  record = JSON.parse(readFileSync(dir + '/leap.json')),
  model = new Leaps(new Uint8Array(readFileSync(dir + '/leap.pgn')), record),
  recorded = JSON.parse(readFileSync(file));

const moments = (jump) =>
  Array.from({ length: 9 }, (_, k) => {
    const pose = jump.pose(k / 8);
    return {
      legs: pose.legs.map((l) => [l.knee, l.fetlock, [l.x, l.y], l.down]),
      front: pose.front,
      rear: pose.rear,
      head: pose.head,
      covered: jump.covered(k / 8),
    };
  });

const out = recorded.map((r) => {
  // the recording itself in place of a painted block
  const net = { n: 1, run: () => null, block: () => Float32Array.from(r.x.flat()) },
    ask = { animal: r.animal, length: r.length, height: r.height, seed: 3 },
    stored = new (class extends Leaps {})(new Uint8Array(readFileSync(dir + '/leap.pgn')), record);
  stored.net = net;
  const painted = model.leaper(ask);
  return {
    ...r,
    x: undefined,
    recorded: moments(stored.leaper(ask)),
    painted: moments(painted),
    total: painted.total,
  };
});
console.log(JSON.stringify(out));
