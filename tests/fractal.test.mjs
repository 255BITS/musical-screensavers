import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readPainter } from '../src/radio/wonders/fractal-skin.js';
import { Flight } from '../src/radio/wonders/fractal-flight.js';
import { random } from '../src/random.js';
import { shows } from '../src/radio/index.js';
import { stages } from '../src/post.js';
import { models } from './load.mjs';

const bytes = new Uint8Array(readFileSync('models/skins/fractal.skn'));
const record = JSON.parse(readFileSync('models/skins/fractal.json', 'utf8'));

test('the painter reads its weights, and refuses damaged ones', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
  assert.equal(record.recipe, 'unified_v21');
  assert.ok(bytes.length < 1.5e6);
  assert.throws(() => readPainter(bytes.slice(0, -1)), /length/);
  const broken = bytes.slice();
  broken[0] = 0;
  assert.throws(() => readPainter(broken), /Invalid/);
});

// The shaders do the same sums with the same table of weights (Painter.weights).
test('it paints what the trained network paints', () => {
  const p = readPainter(bytes),
    { row, every, values } = record.reference;
  const { plan, scales: styles } = p.style(p.prior.subarray(row * p.latent, (row + 1) * p.latent));
  let field = plan,
    size = 8;
  p.layers.forEach(({ a, b, up, bias, grit, base, res }, k) => {
    const out = new Float32Array(b * res * res),
      { scale, gain } = styles[k],
      hold = (v) => Math.min(res - 1, Math.max(0, v)) >> up;
    for (let o = 0; o < b; o++)
      for (let i = 0; i < a; i++)
        for (let t = 0; t < 9; t++) {
          const cell = base + (((o >> 2) * (a >> 2) + (i >> 2)) * 9 + t) * 4 + (i & 3),
            w = p.weights[4 * cell + (o & 3)] * scale[i] * gain[o];
          const dx = (t % 3) - 1,
            dy = Math.floor(t / 3) - 1;
          for (let y = 0; y < res; y++) {
            const from = (i * size + hold(y + dy)) * size,
              to = (o * res + y) * res;
            for (let x = 0; x < res; x++) out[to + x] += w * field[from + hold(x + dx)];
          }
        }
    for (let o = 0; o < b; o++)
      for (let j = 0; j < res * res; j++) {
        const y = out[o * res * res + j] + bias[o] + grit[o] * p.grain[((j / res) | 0) * 256 + (j % res)];
        out[o * res * res + j] = 1.4 * (y < 0 ? 0.2 * y : y);
      }
    field = out;
    size = res;
  });
  const { w, bias, cols } = p.dense.out;
  let n = 0;
  for (let c = 0; c < 3; c++)
    for (let y = 0; y < 256; y += every)
      for (let x = 0; x < 256; x += every) {
        let v = bias[c];
        for (let i = 0; i < cols; i++) v += w[c * cols + i] * field[(i * 256 + y) * 256 + x];
        assert.ok(Math.abs(v - values[n++]) < 0.004, `${c} ${x} ${y}: ${v}`);
      }
  assert.equal(n, values.length);
});

test('no flight ever jumps, whatever the music does', () => {
  // Domes grow and go with the order of the mirrors: no faster than the eye can follow.
  const fold = 0.016;
  const limits = { shape: 0.4, shift: 0.09, way: 0.02, aisle: 0.06, stand: 0.06, light: 0.6 };
  for (let seed = 1; seed < 9; seed++) {
    const rng = random(seed),
      flight = new Flight(
        random(seed + 50),
        Float32Array.from({ length: 12 }, () => rng() - 0.5),
        false,
      );
    const signal = new Float32Array(4);
    let struck = 0,
      before = flight.view(1),
      moved = 0;
    for (let i = 0; i < 30 * 90; i++) {
      if (rng() < 0.006) struck++;
      signal[0] = rng();
      signal[1] = rng();
      const loud = i % 40 < 6 ? 1 : 0;
      flight.step(1 / 30, { low: loud, mid: loud, foresight: { signal, struck, until: Infinity } });
      const now = flight.view(1);
      for (const key in limits)
        now[key].forEach((v, k) => {
          let d = v - before[key][k];
          if (key === 'shift') d -= (k ? 2 : 4) * Math.round(d / (k ? 2 : 4));
          if (key === 'light' && !k) return;
          assert.ok(Math.abs(d) < limits[key], `${key} ${k} moved ${d}`);
        });
      assert.ok(Math.abs(now.yaw - before.yaw) < 0.03 && Math.abs(now.pitch - before.pitch) < 0.03);
      assert.ok(Math.abs(Math.log(now.shape[0] / before.shape[0])) < fold);
      moved += Math.abs(now.shape[0] - before.shape[0]);
      // Never in a wall.
      const [x, y, wide, high] = now.aisle;
      assert.ok(Math.hypot((now.stand[0] - x) / wide, (now.stand[1] - y) / high) < 0.62);
      before = now;
    }
    assert.ok(moved > 6, 'the order of the mirrors changes');
  }
});

// A slide that only ever comes closer to its goal leaves a rose with one crooked arm.
test('every room is whole in the end', () => {
  for (let seed = 1; seed < 9; seed++) {
    const flight = new Flight(random(seed), new Float32Array(12), false);
    const calm = { signal: new Float32Array(4), struck: 0, until: 0 };
    for (let room = 0; room < 6; room++) {
      calm.struck++;
      for (let i = 0; i < 30 * 17; i++) flight.step(1 / 30, { low: 0, mid: 0, foresight: calm });
      const order = flight.view(1).shape[0];
      assert.ok(Math.abs(order / Math.round(order) - 1) < 0.01, `${order} mirrors`);
    }
  }
});

// The player frees a uniform called `ink` as if it were a texture (src/theater.js).
test('nothing in the scene takes the name of what the player frees', () => {
  const w = shows.fractal(models, 3);
  for (const scene of stages(w)) scene.traverse((o) => assert.equal(o.material?.uniforms?.ink, undefined));
  w.dispose();
});
