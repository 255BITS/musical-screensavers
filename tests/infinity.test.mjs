import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { Strokes } from '../src/radio/stroke.js';
import { julia, lava } from '../src/radio/light-sketches.js';
import { spirals, spiral, orbit, dive } from '../src/radio/infinity.js';

function follow({ u, v, k }, [x, y]) {
  for (let i = 0; i < k; i++) [x, y] = [u * x - v * y + x * x - y * y, v * x + u * y + 2 * x * y];
  return [x, y];
}
function close([a, b], [x, y], epsilon = 1e-12) {
  assert.ok(Math.hypot(a - x, b - y) < epsilon, JSON.stringify({ a, b, x, y }));
}
test('each lens follows an expanding fixed point of its own Julia set', () => {
  const choices = new Set();
  for (let i = -50; i <= 50; i++) choices.add(spiral(Array(12).fill(i / 50)));
  assert.equal(choices.size, spirals.length);
  for (const config of spirals) {
    const [cx, cy] = config;
    const { u, v, k, zoom, twist } = orbit(config);
    const a = u / 2,
      b = v / 2;
    close([a * a - b * b + cx, 2 * a * b + cy], [a, b]);
    assert.ok(zoom > 0 && k >= 3 && k <= 5 && Math.abs(twist) < Math.PI);
  }
});

test('the Julia dive meets the next chart with exactly the same position and velocity', () => {
  for (const config of spirals) {
    const o = orbit(config);
    // Test the center, filaments and outer corners of a wide display.
    for (const [x, y] of [
      [0, 0],
      [0.0047, 0.017],
      [0.08, -0.05],
      [-0.15, 0.035],
      [0.13, 0.08],
      [-0.021, -0.066],
    ]) {
      const at = (t) => dive(o, t, x, y, []);
      close(at(1), [x, y]);
      close(at(0), follow(o, at(1)));
      const h = 1e-6;
      const delta = (a, b) => a.map((v, i) => (v - b[i]) / (2 * h));
      close(delta(at(h), at(-h)), delta(follow(o, at(1 + h)), follow(o, at(1 - h))), 1e-7);
      for (let t = 0; t <= 1; t += 0.125) assert.ok(at(t).every(Number.isFinite));
    }
  }
});

test('rebasing preserves very small displacements without adding them to the fixed point', () => {
  for (const config of spirals) {
    const o = orbit(config);
    const tiny = dive(o, 0.35, 2e-24, -3e-24, []);
    assert.ok(Math.hypot(...tiny) > 1e-24);
    close(
      tiny.map((x) => x * 1e14),
      dive(o, 0.35, 2e-10, -3e-10, []),
      1e-17
    );
  }
});

test('Lava and Julia can alternate on the software renderer without sharing orbit state', () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  globalThis.MIDWINTER_QA = false;
  try {
    const canvas = createCanvas(576, 324);
    const c = canvas.getContext('2d');
    c.translate(288, 162);
    const field = () => Array.from({ length: 512 }, (_, i) => [Math.cos(i), Math.sin(i), 0, 0, 0, 0, 0, 0]);
    const zero = new Float32Array(12);
    const row = {
      c,
      w: 288,
      h: 162,
      b: field(),
      d: field(),
      m: zero,
      lightBands: zero,
      lightLevel: zero,
      stroke: new Strokes(),
      punch: zero,
      wash: zero,
      inflect: zero,
    };
    const bubbles = {
      ...row,
      a: field(),
      design: zero.slice(),
      v: zero,
      reverb: zero,
      tideIn: zero,
      tideOut: zero,
    };
    const spiral = { ...row, a: field(), v: zero };
    for (let t = 0; t < 4; t++) {
      bubbles.design[6] = [-0.7, -0.1, 0.2, 0.65][t];
      for (const [scene, values] of [
        [lava, bubbles],
        [julia, spiral],
      ]) {
        c.clearRect(-288, -162, 576, 324);
        scene({ ...values, t });
        const data = c.getImageData(0, 0, 576, 324).data;
        assert.ok(data.some((x, i) => i % 4 === 3 && x > 180));
      }
    }
  } finally {
    delete globalThis.document;
    delete globalThis.MIDWINTER_QA;
  }
});
