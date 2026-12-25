import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { Strokes } from '../src/radio/stroke.js';
import { julia, lava } from '../src/radio/light-sketches.js';
import { apply, bones, clearance, cols, compose, perch, pose, seats, shrink } from '../src/radio/seahorse.js';

test('the tail of a seahorse is a spiral that shrinks by the same factor with every turn', () => {
  const out = new Float32Array(cols * 4);
  for (const open of [0, 0.4, 1]) {
    pose(out, 0, { open });
    assert.ok(out.every(Number.isFinite));
    const turn = (cols - 96) / 2.75;
    for (const i of [100, 120, 150])
      assert.ok(Math.abs(bones[i + Math.round(turn)].back / bones[i].back - shrink) < 0.01);
  }
  // Rolled up it is a good deal lower.
  const high = (open) => {
    pose(out, 0, { open });
    return Math.max(...bones.map((_, i) => out[4 * i + 1]));
  };
  assert.ok(high(0) < 0.75 * high(1), high(0) + ' ' + high(1));
});

test('only the few whose snouts would end on the giant below have to lean', () => {
  const all = [];
  for (let k = 1; k < 10; k++) for (let c = 0; c < 14; c++) all.push(clearance(k, c));
  const leaning = all.filter((x) => x);
  assert.ok(leaning.length > 0 && leaning.length < 14, leaning.join(' '));
  assert.ok(all.every((x) => Math.abs(x) <= 0.26));
});

test('a little one sits on the outside of the coil, and places can be chained', () => {
  const out = new Float32Array(cols * 4);
  pose(out, 0, { open: 1 });
  const end = (cols - 1) * 4;
  let place = { mx: 1, my: 0, tx: 0, ty: 0, flip: 1 },
    size = 1;
  for (const k of [2, 5, 9, 3]) {
    const one = perch(out, 0, k);
    const [x, y] = apply(one, 0, 1),
      far = Math.hypot(x - out[end], y - out[end + 1]);
    assert.ok(far > Math.hypot(one.tx - out[end], one.ty - out[end + 1]), 'the head points away from the heart');
    const [a, b] = apply(place, ...apply(one, 0.3, 0.4));
    place = compose(place, one);
    const [c, d] = apply(place, 0.3, 0.4);
    assert.ok(Math.hypot(a - c, b - d) < 1e-12);
    size *= seats[k].size;
    assert.ok(Math.abs(Math.hypot(place.mx, place.my) - size) < 1e-12);
  }
});

test('Lava and Julia can alternate on the software renderer without sharing state', () => {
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
      cache: {},
      gradient: (x0, y0, x1, y1, ...tints) => {
        const g = c.createLinearGradient(x0, y0, x1, y1);
        tints.forEach((tint, i) => g.addColorStop(i / (tints.length - 1), tint));
        return g;
      },
    };
    const spiral = { ...row, a: field(), v: zero };
    for (let t = 0; t < 4; t++) {
      bubbles.design[6] = [-0.7, -0.1, 0.2, 0.65][t];
      for (const [scene, values] of [
        [lava, bubbles],
        [julia, spiral],
      ]) {
        c.clearRect(-288, -162, 576, 324);
        scene({ ...values, t, clock: t });
        const data = c.getImageData(0, 0, 576, 324).data;
        assert.ok(data.some((x, i) => i % 4 === 3 && x > 180));
      }
    }
  } finally {
    delete globalThis.document;
    delete globalThis.MIDWINTER_QA;
  }
});
