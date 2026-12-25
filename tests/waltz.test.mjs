import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { waltz } from '../src/radio/waltz.js';
import { danced, turned } from '../src/radio/moonbell-steps.js';
import { world } from '../src/world.js';
import { models } from './load.mjs';

const bytes = new Uint8Array(readFileSync('models/gait/waltz.pgn')),
  record = JSON.parse(readFileSync('models/gait/waltz.json'));
const pair = (options) => waltz({ bytes, record }, options);

test('the waltz weights are small, recorded and run as in training', () => {
  assert.ok(bytes.length < 2e5);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
  assert.ok(record.sources.every((s) => s.licence && s.url && s.changes));
  const { row, cue, codes } = record.reference;
  const got = pair().net.run(row, row, 0, cue);
  codes.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-3, `code ${i}`));
});

test('a pair that does not turn does not dance', () => {
  const p = pair({ seed: 5 });
  for (let k = 0; k < 50; k++) p.turn(0.03);
  const before = p.pose();
  assert.equal(Math.abs(p.turn(0)), 0);
  assert.deepEqual(p.pose(), before);
});

test('both are low as the bar begins and high on the second and third beat', () => {
  for (const style of ['mid', 'standard']) {
    const p = pair({ style, seed: 3 }),
      rise = Array.from({ length: 6 }, () => [0, 0]);
    let n = 0;
    while (p.bar < 40) {
      p.turn(0.02);
      const { he, she } = p.pose(),
        at = Math.floor(((p.bar + 1 / 12) % 1) * 6);
      rise[at][0] += he.rise;
      rise[at][1] += she.rise;
      n++;
    }
    for (const who of [0, 1]) {
      const r = rise.map((v) => (6 * v[who]) / n);
      assert.equal(r.indexOf(Math.min(...r)), 0, `${style} ${r}`);
      assert.ok([3, 4].includes(r.indexOf(Math.max(...r))), `${style} ${r}`);
      assert.ok(Math.max(...r) - r[0] > 0.05 && Math.max(...r) - r[0] < 0.16, `${style} ${r}`);
    }
  }
});

test('nothing jumps from bar to bar, and the turn keeps its way', () => {
  for (const style of Object.keys(record.styles))
    for (const way of [1, -1])
      for (const seed of [1, 2, 3]) {
        const p = pair({ style, seed }),
          flat = () => Object.values(p.pose()).flatMap((o) => Object.values(o)),
          step = way * 0.023; // a sixtieth of a second
        let was = flat(),
          extra = 0;
        while (p.bar < 30) {
          const more = p.turn(step);
          assert.ok((step + more) * way > -0.01, `${style} turns back by ${more}`);
          extra += more;
          assert.ok(Math.abs(extra) < 1.2, 'the extra turn adds up');
          const now = flat();
          now.forEach((v, i) => assert.ok(Math.abs(v - was[i]) < 0.012, `${style} ${i} moves ${v - was[i]}`));
          was = now;
        }
      }
});

test("at the ball the foot in the air is the one that is lifted, and his legs keep their length", () => {
  for (const seed of [3, 8]) {
    const w = world(models, seed),
      p = { i: seed, angle: 0, way: 1 },
      dt = 1 / 60,
      half = 0.26;
    let one = 0,
      wrong = 0,
      flat = 0,
      was = null;
    for (let n = 0; n < 1500; n++) {
      p.angle += turned(w.gaits, [p], p, 1.4 * dt);
      const guest = (j) => ({
          j,
          one: { flare: 0.3 },
          seat: [(j ? -half : half) * Math.sin(p.angle), 0, (j ? -half : half) * Math.cos(p.angle)],
          size: j ? 1.06 : 1,
          rot: [0, 0, p.angle + (j ? 0 : Math.PI)],
          spin: p.angle + (j ? 0 : Math.PI),
          dip: 0,
          bow: 0,
          k: 1,
        }),
        she = guest(0),
        he = guest(1);
      danced(w.gaits, p, she, he, 1, dt);
      const { feet, lift } = he.steps,
        [left, right] = p.steps.legs.pose().legs;
      if (n < 120) continue;
      const hip = 0.97 - 0.3 * he.dip,
        stands = lift > 0 ? feet[1] : feet[0],
        far = Math.hypot(stands[0] - he.seat[0], stands[1] - he.seat[2]) / he.size;
      assert.ok(Math.hypot(hip, far) < 1.12, `a leg of ${Math.hypot(hip, far)}`);
      if (was) assert.ok(Math.abs(he.seat[1] - 0.3 * he.dip - was) < 0.02, 'his hips jump');
      was = he.seat[1] - 0.3 * he.dip;
      if (left.down === right.down) continue;
      one++;
      if (lift && (lift > 0 ? right : left).down) wrong++;
      if (Math.abs(lift) < 0.02) flat++;
    }
    assert.ok(one > 400, `one foot in the air in ${one} frames`);
    assert.equal(wrong, 0, 'a foot that is down is not lifted');
    assert.ok(flat < 0.2 * one, `the foot in the air drags in ${flat} of ${one} frames`);
  }
});
