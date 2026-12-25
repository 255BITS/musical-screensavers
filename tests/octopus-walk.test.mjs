import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Patterns } from '../src/patterns.js';
import { random } from '../src/random.js';
import { Gaits } from '../src/radio/gaits.js';
import { Grip } from '../src/radio/octopus-grip.js';
import { knots, rows } from '../src/radio/octopus-body.js';
import { poseArms } from '../src/radio/octopus.js';
import { radiusAt, tall } from '../src/radio/octopus-pots.js';
import { Tale } from '../src/radio/octopus-tale.js';
import { Walk, WAY } from '../src/radio/octopus-walk.js';

const load = (name) => ({
  bytes: new Uint8Array(readFileSync(`models/gait/${name}.pgn`)),
  record: JSON.parse(readFileSync(`models/gait/${name}.json`)),
});
const files = { octopus: load('octopus'), octotip: load('octotip'), octoround: load('octoround') };
const seeds = [1, 2, 3, 11, 439];
const walker = (seed) => new Walk(new Gaits(files, seed).octopus({ seed }));

// One pot carried from its place to the next, as it is drawn: the points of the
// arms in the world at 60 frames a second.
function carried(seed, kind) {
  const tale = new Tale(random(seed), [0, 1, 2], false),
    walk = (tale.walk = walker(seed)),
    shapes = Array.from({ length: 8 }, () => new Float32Array(16)),
    arms = new Grip(new Float32Array(knots * 4 * rows), shapes, poseArms),
    place = new Float32Array(3 * knots),
    cup = new Float32Array(3 * knots),
    wide = new Float32Array(knots),
    frames = [];
  tale.enter('carry');
  tale.now.gait = 0;
  walk.set(1);
  for (let k = 0; k < 60 * 11.8; k++) {
    tale.step(1 / 60, { beat: false, hit: 0, low: 0 }, false);
    if (tale.act !== 'carry') break;
    const s = tale.now,
      bounce = -walk.sink(s.gait),
      c = Math.cos(s.tilt),
      e = Math.sin(s.tilt),
      lines = [],
      down = [];
    for (let i = 0; i < 8; i++) {
      arms.carry(i, place, cup, wide, { ...s, bounce, walk, kind, time: k / 60 });
      lines.push(
        Array.from({ length: knots }, (_, n) => {
          const [x, y, z] = place.subarray(3 * n);
          return [c * x - e * y + s.potX, e * x + c * y + s.lift + bounce, z, wide[n], x, y];
        }),
      );
      down.push(walk.state(i, s.gait).stand >= 0);
    }
    frames.push({ lines, down, x: s.potX, high: s.lift + bounce, tilt: s.tilt });
  }
  return { frames, walk };
}

test('the weights are small, credited and run as in training', () => {
  for (const [name, { bytes, record }] of Object.entries(files)) {
    assert.ok(bytes.length < 1e5, name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256, name);
    assert.ok(record.sources.every((s) => s.licence && s.url && s.changes));
    const { row, cue, codes } = record.reference;
    const got = new Patterns(bytes).run(row, row, 0, cue);
    codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `${name} code ${i}`));
  }
});

test('the free end bends no further than that pair of arms was seen to', () => {
  const { seen, recorded } = files.octotip.record;
  assert.equal(recorded.length, 4);
  for (const seed of seeds) {
    const octopus = new Gaits(files, seed).octopus({ seed });
    for (let i = 0; i < 8; i++)
      for (let k = 0; k < 100; k++)
        for (const place of [0, 1]) {
          const [least, most] = seen[Math.min(i, 7 - i)][place],
            bend = octopus.bend(i, place, k / 100);
          assert.ok(bend > least - 1e-3 && bend < most + 1e-3, `arm ${i} at ${k / 100}: ${bend}`);
        }
  }
});

test('at least four arms are under the load all the way, and all that walk at both ends', () => {
  for (const seed of seeds)
    for (const turn of [0, 1, 2, 3]) {
      const walk = walker(seed).set(turn);
      const standing = (way) => [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => walk.state(i, way).stand >= 0).length;
      for (let k = 0; k <= 500; k++) assert.ok(standing((WAY * k) / 500) >= 4, `seed ${seed} turn ${turn}`);
      assert.ok(standing(0) >= 6 && standing(WAY) >= 6);
      assert.equal(walk.along(0), 0);
      assert.ok(Math.abs(walk.along(WAY) - WAY) < 1e-4);
    }
});

test('feet stand still on the sand while the pot goes on, and nothing jumps', () => {
  for (const seed of seeds) {
    const kind = seed % 3,
      { frames } = carried(seed, kind),
      foot = 75,
      slips = [];
    let far = 0,
      deep = 0,
      swing = 0;
    for (let k = 1; k < frames.length; k++) {
      const now = frames[k],
        was = frames[k - 1],
        speed = now.x - was.x;
      assert.ok(Math.abs(now.high - was.high) < 0.08, `seed ${seed} the pot is dropped in one go`);
      now.lines.forEach((line, i) => {
        const p = line[foot],
          q = was.lines[i][foot];
        if (now.down[i] && was.down[i] && speed > 0.004) slips.push((p[0] - q[0]) / speed);
        for (let n = 0; n < knots; n++) {
          const a = line[n],
            b = was.lines[i][n];
          assert.ok(Number.isFinite(a[0] + a[1] + a[2] + a[3]));
          const moved = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          far = Math.max(far, moved);
          // The free part goes round the clay.
          if (n > 62 && a[5] > 0.05 && a[5] < tall)
            deep = Math.max(deep, radiusAt(kind, a[5]) - Math.hypot(a[4], a[2]));
        }
        if (!now.down[i]) swing = Math.max(swing, p[1]);
      });
    }
    slips.sort((a, b) => a - b);
    const median = slips[slips.length >> 1],
      mean = slips.reduce((a, b) => a + b, 0) / slips.length,
      worst = Math.max(-slips[0], slips.at(-1));
    assert.ok(Math.abs(median) < 0.05 && Math.abs(mean) < 0.05, `seed ${seed} slips ${median} ${mean}`);
    assert.ok(far < 0.13, `seed ${seed} a point moves ${far} in a frame`);
    assert.ok(swing > 0.15, `seed ${seed} lifts a foot by ${swing}`);
    assert.ok(deep < 0.01, `seed ${seed} ${deep} into the clay`);
  }
});

test('no arm folds, and none goes through another', () => {
  const from = 51, // where an arm leaves the clay
    less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    long = (a) => Math.hypot(a[0], a[1], a[2]);
  for (const seed of [1, 2, 3, 11, 21, 439, 709]) {
    const { frames } = carried(seed, seed % 3);
    for (let n = 0; n < frames.length; n += 4) {
      const { lines } = frames[n];
      lines.forEach((line, i) => {
        // How far it turns within twice its own thickness.
        for (let a = from + 2; a < knots - 2; a++) {
          let b = a;
          for (let way = 0; b < knots - 2 && way < 4 * line[a][3]; b++)
            way += long(less(line[b + 1], line[b]));
          const p = less(line[a], line[a - 1]),
            q = less(line[b + 1] ?? line[b], line[b + 1] ? line[b] : line[b - 1]),
            c = (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (long(p) * long(q));
          assert.ok(c > Math.cos((130 * Math.PI) / 180), `seed ${seed} frame ${n} arm ${i} folds at ${a}`);
        }
        for (let j = i + 1; j < 8; j++)
          for (let a = from; a < knots; a += 2)
            for (let b = from; b < knots; b += 2) {
              const p = line[a],
                q = lines[j][b],
                deep = p[3] + q[3] - long(less(p, q));
              assert.ok(deep < 0.05, `seed ${seed} frame ${n}: arm ${i} is ${deep} in arm ${j}`);
            }
      });
    }
  }
});

test('the load sinks and rises, and the pot does not go back', () => {
  for (const seed of seeds) {
    const walk = walker(seed).set(1);
    let low = 9,
      high = -9,
      last = 0;
    for (let k = 0; k <= 600; k++) {
      const way = (WAY * k) / 600,
        x = walk.along(way);
      assert.ok(x >= last);
      last = x;
      low = Math.min(low, walk.sink(way));
      high = Math.max(high, walk.sink(way));
    }
    assert.ok(high - low > 0.1 && high - low < 0.5, `seed ${seed} ${high - low}`);
  }
});
