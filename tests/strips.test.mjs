import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { paper } from '../src/pad.js';
import { sketches } from '../src/radio/sketches.js';

test('a single colour strip follows successive orbits and holds its endpoints through the caps', (t) => {
  let tiles = 0;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      tiles++;
      return createCanvas(1, 1);
    },
  };
  t.after(() => delete globalThis.document);
  const c = createCanvas(2460, 8).getContext('2d');
  const { gradient, strip } = paper(c);
  c.translate(1230, 0);
  c.imageSmoothingEnabled = false;
  const inks = ['#55d8fa', '#7376ff', '#ffe8be', '#ff6b4d'];
  const gas = strip(960, ...inks);
  const silk = strip(600, ...inks);
  for (const [j, r] of [152, 419, 891, 720].entries()) {
    const w = j === 3 ? 1104 : r + 3;
    c.fillStyle = (j === 3 ? silk : gas)(r);
    c.fillRect(-w, 2 * j, 2 * w, 1);
    c.fillStyle = gradient(-r, 0, r, 0, ...inks);
    c.fillRect(-w, 2 * j + 1, 2 * w, 1);
  }
  assert.equal(tiles, 2);
  for (let j = 0; j < 4; j++) {
    const [a, b] = [0, 1].map((dy) => c.getImageData(0, 2 * j + dy, 2460, 1).data);
    for (let i = 0; i < a.length; i++)
      assert.ok(Math.abs(a[i] - b[i]) <= 2, `Strip ${j} at byte ${i} has ${a[i]} and ${b[i]}`);
  }
});

test('the 174 silk threads keep their individual offsets while twelve bands hear a new stroke', () => {
  const colors = ['#4bffcc', '#567aff', '#f8ba53'];
  const design = new Float32Array(12);
  const field = (q) => Array.from({ length: 174 }, (_, i) => [0, Math.sin(q * i), 0, Math.cos(q * i)]);
  const a = field(0.9),
    b = field(0.7),
    d = field(1.3);
  const m = Float32Array.from(design, (_, i) => 0.2 + i * 0.05);
  const cache = {};
  let paints = 0;
  const strip = () => () => ++paints;
  const t = 2.456;
  for (const strength of [0, 0.81, 0]) {
    const curves = [];
    const c = {
      beginPath() {
        curves.push([]);
      },
      lineTo(x, y) {
        curves.at(-1).push([x, y]);
      },
      stroke() {},
    };
    const listen = (lane, path, seat) => strength * (0.36 + 0.12 * lane + 0.2 * path + 0.14 * seat);
    let calls = 0;
    const stroke = {
      part(...args) {
        calls++;
        return listen(...args);
      },
    };
    sketches.silks({ t, c, colors, cache, stroke, design, m, a, b, d, strip });
    assert.equal(curves.length, 174);
    assert.equal(paints, 1);
    assert.equal(calls, 3 * 12 * 184);
    for (const [i, row] of curves.entries()) {
      assert.equal(row.length, 184);
      const j = i % 12;
      for (const p of [0, 39, 92, 183]) {
        const [x, y] = row[p];
        assert.equal(x, -1100 + 12 * p);
        const path = x / 2200 + 0.5;
        const q =
          0.17 * listen(1, path, j / 12) + 0.0062 * x + 0.54 * t + (2 * Math.PI * j) / 12 + 0.26 * a[j][1];
        const r =
          129 +
          26 * listen(0, path, j / 12) +
          57 * Math.sin(0.0046 * x - 0.78 * t) +
          63 * m[j] +
          24 * b[j][3];
        const expected =
          r * Math.sin(q) +
          19 * listen(2, path, j / 12) * Math.cos(4 * q) +
          59 * Math.cos(0.008 * x - 0.44 * t) +
          d[i][1] * 83 * Math.sin(1.63 * q + 0.61 * d[j][0]);
        assert.ok(Math.abs(y - expected) < 1e-9);
      }
    }
  }
});
