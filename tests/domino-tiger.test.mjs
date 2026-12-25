import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models } from './load.mjs';
import { world } from '../src/world.js';
import { Tiger, limbs } from '../src/radio/wonders/domino-tiger.js';

const tigers = [709, 11, 3].map((seed) => new Tiger(world(models, { seed }).gaits, seed, false));
const pictures = (t) => Array.from({ length: Math.ceil((t.goes + 500) / t.step) }, (_, n) => n);
const parts = (t, n) => limbs(t.shot(n), t.course(n * t.step).place).parts;

test('from one picture to the next a planted paw goes exactly with the ground', () => {
  for (const t of tigers) {
    let planted = 0;
    for (const n of pictures(t)) {
      const way = t.course((n + 1) * t.step).way - t.course(n * t.step).way;
      assert.ok(way >= -1e-9, 'the ground never goes back');
      const a = parts(t, n),
        b = parts(t, n + 1);
      t.shot(n).legs.forEach((leg, i) => {
        if (!leg.down || !t.shot(n + 1).legs[i].down) return;
        planted++;
        assert.ok(Math.abs(b[i].foot[0] - a[i].foot[0] + way) < 1e-6, `picture ${n}, leg ${i}`);
      });
    }
    assert.ok(planted > 40, `${planted}`);
  }
});

test('the leap takes all four paws off the ground and no leg touches the log', () => {
  for (const t of tigers) {
    let aloft = 0;
    for (const n of pictures(t)) {
      const D = n * t.step,
        x = t.log(t.course(D).way);
      if (D > t.leaps && D < t.lands && t.shot(n).legs.every((leg) => !leg.down)) aloft++;
      for (const { root, joint, hock, foot } of parts(t, n))
        for (const [a, b, half] of [
          [root, joint, 2.5],
          [joint, hock, 2.2],
          [hock, foot, 2],
        ])
          for (let k = 0; k <= 20; k++) {
            const u = a[0] + ((b[0] - a[0]) * k) / 20,
              v = a[1] + ((b[1] - a[1]) * k) / 20;
            // the trunk lies from x - 9 to x + 8, its top 6 cells above the ground
            assert.ok(u + half <= x - 9 || u - half >= x + 8 || v + half < 56, `picture ${n}`);
          }
    }
    assert.ok(aloft >= 2, `${aloft} pictures in the air`);
  }
});
