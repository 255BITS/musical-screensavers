// Exercise the choreography of the lamp. Drive its wax with deliberately
// sustained, loud inputs through every act, and check that none of it touches
// the glass unless it means to, jumps or loses its shape.
import assert from 'node:assert/strict';
import { models } from '../tests/load.mjs';
import { pieces as fields } from '../src/radio/catalog.js';
import { Movement } from '../src/holidays/direction.js';
import { random } from '../src/random.js';
import { Wax, pieces, loose, stride, glassRadius } from '../src/radio/wax-troupe.js';

export function rehearse(seed, seconds = 100) {
  const rng = random(seed);
  const design = new Movement(models.nets.lava, seed).pose;
  const drops = Array.from({ length: loose }, (_, i) =>
    models.nets[fields.lava[1 + (i % 3)]].sample(rng, 0.19),
  );
  const wax = new Wax(design, drops);
  const response = {};
  for (const key of ['wash', 'reverb', 'inflect', 'tideIn', 'tideOut']) response[key] = new Float32Array(4);
  const stats = { seed, acts: new Set(), closest: Infinity, jump: 0 };
  for (let i = 0; i < seconds * 30; i++) {
    const t = i / 30,
      hit = Math.exp(-9 * (t % 0.5));
    for (const key in response) response[key].fill(Math.cos(0.7 * t + key.length));
    wax.step(1 / 30, {
      punch: [hit, 0.8, 0.8, 0.8],
      bands: new Float32Array(12).fill(0.5 + 0.5 * hit),
      view: design,
      response,
      stroke: { part: () => 0.4 * hit },
      rare: t > 64 && t < 82.4 ? t - 64 : -1,
      calm: false,
    });
    stats.acts.add(wax.act);
    const { now, last } = wax;
    for (let k = 0; k < now.length; k++) assert.ok(Number.isFinite(now[k]), 'not a number');
    for (let k = 0; k < pieces; k++)
      for (const n of [stride * k, stride * k + 4]) {
        if (now[n + 3] < 0 || last[n + 3] < 0) continue;
        const y = Math.max(-1.7, Math.min(1.8, now[n + 1]));
        if (!wax.pressed[k]) stats.closest = Math.min(stats.closest, glassRadius(y) - now[n + 3] - Math.hypot(now[n], now[n + 2]));
        // A drop that starts again at the bottom does so inside the pool.
        if (i > 2 && Math.abs(now[n + 1]) < 1.4 && Math.abs(last[n + 1]) < 1.4) {
          const far = Math.hypot(...[0, 1, 2].map((m) => now[n + m] - last[n + m]));
          if (far > stats.jump) Object.assign(stats, { jump: far, when: [wax.act, k, t, wax.age] });
        }
      }
  }
  return stats;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (let i = 1; i <= 24; i++) {
    const stats = rehearse(Math.imul(i, 1413959) >>> 0);
    console.log(stats);
    assert.equal(stats.acts.size, 4);
    assert.ok(stats.closest > 0.05 && stats.jump < 0.26);
  }
}
