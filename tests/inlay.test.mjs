import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { Exposure } from '../src/transport/exposure.js';
import { materials, surfaces } from '../src/transport/materials.js';
import { generator } from '../src/transport/nibs.js';
import { columns, rows, inlay, dip } from '../src/transport/inlay.js';

const scene = (from, to = from, mix = 1) => ({ a: { name: from }, b: { name: to }, mix });
const spot = (seed = 8487) => ({ seed, features: new Float32Array(8), origin: { x: 0.325, y: 0.172 } });
const music = (clock = 2.3, bass = -0.32, dt = 1 / 30) => ({
  clock,
  dt,
  memory: Float32Array.from({ length: 16 }, (_, i) => (i === 4 ? bass : 0.45 * Math.sin(1.15 * i))),
});
const style = (key = 0, cover) => {
  const curve = new Float32Array(columns * 12);
  for (let k = 0; k < columns; k++) {
    curve[12 * k + 7] = key;
    curve[12 * k + 8] = Math.sin(k * 0.17);
    curve[12 * k + 9] = Math.cos(k * 0.43);
  }
  return { curve, cover };
};
const gap = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;

test('all six ink surfaces see the local light, moving hand and recorded spectrum', () => {
  assert.deepEqual(new Set(surfaces), new Set(['mica', 'nacre', 'kiln', 'brass', 'lacquer', 'dichroic']));
  const visited = new Set();
  for (const [name, [, , , surface]] of Object.entries(materials)) {
    const pen = generator(surface);
    const before = pen.net.evaluations;
    const role = scene(name);
    const x = inlay(spot(), role, music(), style());
    assert.equal(pen.net.evaluations - before, columns * rows, name);
    assert.equal(x.length, columns * rows * 8);
    assert.ok(
      x.every((v) => Math.abs(v) <= 1),
      name
    );
    if (visited.has(surface)) continue;
    visited.add(surface);
    assert.deepEqual(inlay(spot(), role, music(), style()), x);
    for (const [y, change] of [
      [inlay(spot(), role, music(2.3, 0.85), style()), 'bass'],
      [inlay(spot(), role, music(), style(1)), 'light'],
      [inlay(spot(4139), role, music(), style()), 'prior'],
      [inlay(spot(), role, music(3), style()), 'time'],
    ])
      assert.ok(gap(x, y) > 0.014, surface + ' ' + change);
  }
  assert.equal(visited.size, 6);
});

test('a passing mask can give different ends of the same word different surfaces', () => {
  const left = inlay(spot(), scene('medusa'), music(), style());
  const right = inlay(spot(), scene('eclipse'), music(), style());
  assert.ok(gap(left, right) > 0.18);
  const cover = Float32Array.from({ length: columns }, (_, i) => i / (columns - 1));
  for (const mix of [0, 0.000001, 0.5, 0.999999, 1]) {
    const v = inlay(spot(), scene('medusa', 'eclipse', mix), music(), style(0, cover));
    for (let k = 0; k < v.length; k++) {
      const j = Math.floor(k / 8) % columns;
      const hand = mix === 0.5 ? cover[j] : +(mix > 0.5);
      assert.ok(Math.abs(v[k] - left[k] * (1 - hand) - right[k] * hand) < 0.00002);
    }
  }
  const pen = generator('nacre').net;
  const before = pen.evaluations;
  const same = inlay(spot(), scene('medusa', 'octopus', 0.65), music(), style(0, cover));
  assert.equal(pen.evaluations - before, columns * rows);
  assert.deepEqual(same, left);
});

test('the stroke stays continuous across patches and a single bass impulse retains its attack', () => {
  for (const name of ['polar', 'keys', 'medusa', 'eclipse', 'julia', 'orrery']) {
    const picture = scene(name);
    const p = spot(),
      face = style();
    const initial = inlay(p, picture, music(4, -1), face).slice();
    const next = inlay(p, picture, music(4, 1, 1 / 60), face).slice();
    const target = inlay(spot(), picture, music(4, 1), face);
    const ratio = gap(initial, next) / gap(initial, target);
    assert.ok(ratio > 0.07 && ratio < 0.25, name + ' first frame response ' + ratio);
    for (let i = 0; i < 20; i++) inlay(p, picture, music(4, 1, 1 / 60), face);
    assert.ok(gap(p.inlay.current, target) < 0.1 * gap(initial, target), name);
    const ink = (u, v) => dip(p.inlay, u, v, 0, 0, 0.2, 0.3, 0.4, 0.5, 0.16).slice(0, 4);
    for (let j = 0; j < columns; j++) {
      const u = j / (columns - 1);
      for (let i = 0; i < rows; i++) {
        const v = ((i / (rows - 1)) * 2 - 1) / 2.13;
        const a = ink(u, v);
        assert.ok(a.every(Number.isFinite));
        assert.ok(a[0] >= 0 && a[0] <= 1 && a[1] >= 0 && a[1] <= 1);
        assert.ok(a[2] > 0.53 && a[2] < 1.25 && Math.abs(a[3]) < 0.34);
        assert.ok(gap(a, ink(Math.max(0, u - 1e-6), v + 1e-6)) < 0.00005);
        assert.ok(gap(a, ink(Math.min(1, u + 1e-6), v - 1e-6)) < 0.00005);
      }
    }
  }
});

test('a tilted pressure kernel retains every deposit inside its tight bounds', () => {
  const plate = new Exposure(createCanvas(1, 1));
  for (const scale of [0.75, 1, 1.5, 2]) {
    plate.begin(0, 0, 24, 16, scale);
    const { w, h, left, top } = plate;
    const expected = new Float32Array(w * h * 4);
    for (let n = 0; n < 72; n++) {
      const tx = Math.sin(n * 0.96),
        ty = Math.cos(1.3 * n);
      const x = left + ((n * 41.27) % w) / scale,
        y = top + ((n * 5.35) % h) / scale;
      const r = (n % 8) * 0.29;
      plate.grain(x, y, r, 0.71, tx, ty, 71, 133, 241);
      const radius = Math.max(1.13, r * scale);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const a = (i + 0.5 - (x - left) * scale) / radius,
            b = (j + 0.5 - (y - top) * scale) / radius;
          const fall = 1 - a * a - b * b + 0.24 * (tx * (a * a - b * b) + 2 * ty * a * b);
          if (fall <= 0) continue;
          const strength = 0.71 * fall * fall,
            k = (j * w + i) * 4;
          expected[k] += 71 * strength;
          expected[k + 1] += 133 * strength;
          expected[k + 2] += 241 * strength;
          expected[k + 3] += strength;
        }
    }
    assert.ok(plate.light.every((p, i) => Math.abs(p - expected[i]) < 1e-4));
    plate.begin(0, 0, 24, 16, scale);
    assert.ok(plate.light.every((x) => x === 0));
  }
});

test('batching a full release keeps each airborne grain with its ink and glint', () => {
  const plate = new Exposure(createCanvas(1, 1));
  for (const count of [1, 17, 131, 12695, 3]) {
    const deposits = [];
    plate.flights(count);
    for (let i = 0; i < count; i++) {
      plate.jet(i % 3, i, 7, 0.75, 0.32);
      if (i % 17 === 0) plate.jet(i % 3, i, 7, 1.4, 0.66);
    }
    const display = {
      save() {},
      restore() {},
      fillRect(x, y, w, h) {
        assert.equal(w, h);
        deposits.push([this.fillStyle, Math.round(x + w / 2), this.globalAlpha]);
      },
    };
    plate.scatter(display, { primary: 'a', secondary: 'b', white: 'c' });
    assert.equal(deposits.length, count + Math.ceil(count / 17));
    assert.ok(
      deposits.every(
        ([key, j, alpha]) => key === 'abc'[j % 3] && (alpha === 0.32 || (alpha === 0.66 && j % 17 === 0))
      )
    );
  }
});
