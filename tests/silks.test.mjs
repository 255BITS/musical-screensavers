import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finish } from '../src/gradual.js';
import { figures, moves, orders } from '../src/radio/silks-cast.js';
import { act, apart, flight, hurried, leads, leave, reach } from '../src/radio/silks-path.js';

const cast = Object.fromEntries(Object.entries(figures).map(([name, make]) => [name, finish(make())]));
const gap = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));

test('every figure is one unbroken ribbon that stays on the stage', () => {
  for (const [name, { path, radius, high }] of Object.entries(cast)) {
    assert.ok([radius, high].every(Number.isFinite));
    path.at.forEach((p, i) => {
      assert.ok([...p, ...path.wide[i], ...path.kind[i], ...path.dye[i]].every(Number.isFinite), name);
      assert.ok(Math.hypot(...p) < 7 && p[1] > -0.2, `${name} leaves the stage at ${i}: ${p}`);
      assert.ok(Math.hypot(...path.wide[i]) < 0.4, `${name} is too wide at ${i}`);
      if (i) assert.ok(gap(p, path.at[i - 1]) < 0.7, `${name} is torn at ${i}`);
    });
    for (let t = 0; t < 20; t += 0.7) {
      const { pose, joints } = moves(name, cast[name], t, { beat: 0.5 });
      for (const m of [pose, ...joints]) assert.ok(m.elements.every(Number.isFinite), name);
    }
  }
});

test('the ribbon runs from one figure into the next without a tear', () => {
  for (const order of [...orders, ['cat', 'pegasus', 'dancer'], ['butterfly', 'pegasus', 'cat']])
    order.forEach((name, k) => {
      const from = cast[name],
        to = cast[order[(k + 1) % order.length]],
        path = flight(from, to);
      assert.equal(path.size, leads);
      assert.ok(gap([path.at[0][0] + apart, path.at[0][1], path.at[0][2]], from.end) < 1e-9);
      assert.ok(gap(path.at.at(-1), to.start) < 1e-6);
      for (let i = 1; i < leads; i++) {
        assert.ok(gap(path.at[i], path.at[i - 1]) < 0.3);
        assert.ok(path.at[i][1] > 0);
      }
    });
});

test('both ends only ever move on, and the old figure is gone before the new one is left', () => {
  for (const { path } of Object.values(cast)) {
    const all = leads + path.size - 1;
    let was = [0, 0, 0];
    for (let t = 0; t <= act.early; t += 0.05) {
      const now = [...reach(t, path.size), leave(t, path.size)];
      now.forEach((x, i) => assert.ok(x >= was[i] - 1e-9 && x <= all + 1.01));
      assert.ok(now[0] <= now[1]);
      was = now;
    }
    assert.ok(Math.abs(was[1] - all) < 1e-6 && was[2] >= all);
    // Until its end has come through, the ribbon hangs on what it has left.
    assert.equal(reach(6.2, path.size)[0], 0);
  }
});

test('the end hurries over a face and is nowhere late', () => {
  for (const [name, figure] of Object.entries(cast)) {
    const { path, quick } = figure;
    assert.equal(!!quick, ['dancer', 'horse', 'cat'].includes(name));
    assert.ok(Math.abs(hurried(path.size, figure) - path.size) < 1e-6 && hurried(-5, figure) === -5);
    let was = 0,
      inside = 0;
    for (let i = 0; i <= 1000; i++) {
      const x = hurried((path.size * i) / 1000, figure);
      assert.ok(x >= was && x <= path.size + 1e-6);
      if (quick && x > quick[0] && x < quick[1]) inside++;
      was = x;
    }
    assert.ok(inside < 120, name + ' ' + inside);
  }
});
