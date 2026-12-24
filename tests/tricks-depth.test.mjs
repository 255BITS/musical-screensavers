import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { shelved, tricks, trickNames } from '../src/transitions/tricks/index.js';
import { Landing } from '../src/transitions/tricks/landing.js';
import { bounce, edge, eyeAt, setting } from '../src/transitions/tricks/anamorph.js';
import { pose as toss } from '../src/transitions/tricks/coin.js';
import { creases, pose, sheetOf } from '../src/transitions/tricks/crane.js';

const area = (ring) =>
  ring.reduce((sum, p, i) => {
    const o = ring[(i + 1) % ring.length];
    return sum + (p[0] * o[1] - p[1] * o[0]) / 2;
  }, 0);

test('the smear on the table holds the whole picture, and the drum is tall enough to show it', () => {
  for (const [ax, ay] of [
    [16 / 9, 1],
    [21 / 9, 1],
    [4 / 3, 1],
    [1, 16 / 9],
  ]) {
    const { eye, r, tall, window } = setting(ax, ay);
    for (let j = -10; j <= 10; j++)
      for (let i = -10; i <= 10; i++) {
        const x = window[0] + (window[2] * ax * i) / 10,
          y = window[1] + (window[2] * ay * j) / 10;
        const { hit, table } = bounce(eye, x, y, r);
        assert.ok(hit[1] < tall - 0.075 * r, `${ax} ${i} ${j}: over the rim`);
        assert.ok(hit[1] > 0, `${ax} ${i} ${j}: under the table`);
        assert.ok(Math.hypot(...table) < edge, `${ax} ${i} ${j}: off the disc`);
      }
  }
});

test('the first look straight down shows the old picture as it was', () => {
  const { at, back, right, over, focal } = eyeAt(Math.PI / 2, 0, 0, 1);
  for (const [x, y] of [
    [1.7, 0.9],
    [-0.4, 0.2],
  ]) {
    const d = [0, 1, 2].map((k) => right[k] * x + over[k] * y - back[k] * focal),
      t = -at[1] / d[1];
    assert.ok(Math.hypot(at[0] + d[0] * t - x, at[2] + d[2] * t + y) < 1e-9);
  }
});

const corners = (list, i) => [0, 1, 2].map((j) => Array.from(list.slice(9 * i + 3 * j, 9 * i + 3 * j + 3)));
const still = { lift: 0.3, bend: -0.1 };

test('the crane is folded from the whole sheet and opens flat again', () => {
  for (const long of [16 / 9, 4 / 3, 21 / 9])
    for (const hand of [1, -1]) {
      const model = sheetOf(long, hand);
      const flat = pose(model, { hem: 0, fold: 0, ...still }, new Float64Array(model.triangles.length * 9));
      let paper = 0,
        shown = 0;
      model.triangles.forEach((parts, i) => {
        const home = parts.map((part) => part.home),
          now = corners(flat, i);
        paper += Math.abs(area(home));
        // Every facet with its own side up, so that none lies on another.
        shown += area(now) * Math.sign(area(home));
        now.forEach(([x, y, z], j) => {
          assert.ok(Math.hypot(x - home[j][0], y - home[j][1], z) < 1e-9, 'at home');
        });
      });
      assert.ok(Math.abs(paper - 4 * long) < 1e-6, `${paper} of ${4 * long}`);
      assert.ok(Math.abs(shown - 4 * long) < 1e-6);
    }
});

test('no fold tears the paper', () => {
  for (const [hem, fold] of [
    [0.4, 0],
    [1, 0],
    [1, 0.3],
    [1, 0.7],
    [1, 1],
  ]) {
    const model = sheetOf(16 / 9, 1);
    const now = pose(model, { hem, fold, ...still }, new Float64Array(model.triangles.length * 9));
    const seen = new Map();
    model.triangles.forEach((parts, i) => {
      const places = corners(now, i);
      parts.forEach(({ home, margin }, j) => {
        assert.ok(places[j].every(Number.isFinite));
        const key = [margin, ...home.map((v) => Math.round(v * 1e6))].join();
        const other = seen.get(key);
        // A margin floats a hair above the square, on this side or that of a crease.
        if (other)
          assert.ok(Math.hypot(...places[j].map((v, k) => v - other[k])) < (margin ? 0.0145 : 1e-9), key);
        else seen.set(key, places[j]);
      });
    });
  }
});

test('the bird has a neck, a tail and two equal wings of true length', () => {
  const { points } = creases();
  const tips = points.filter(({ home }) => Math.abs(home[0]) === 1 && Math.abs(home[1]) === 1);
  const [head, left, tail, right] = tips.map((tip) => tip.bird);
  assert.ok(head[0] > 0.8 && tail[0] < -0.8 && head[1] > 0.3 && tail[1] > 0.3);
  assert.deepEqual([left[0], left[1], -left[2]], right);
  // From the root of a wing to its tip is the edge of the square.
  assert.ok(Math.abs(Math.hypot(...left) - 1) < 0.08);
});

test('the coin never cuts into the table, jumps nowhere, and ends upright with the new side up', () => {
  const at = new T.Matrix4(),
    step = new T.Matrix4();
  const turned = (q, flick) => {
    const p = toss(q, flick);
    at.makeRotationY(p.way).multiply(step.makeRotationX(p.lean));
    at.multiply(step.makeRotationZ(p.turn)).multiply(step.makeRotationY(p.own));
    return { ...p, m: at.clone() };
  };
  for (const flick of [0.235, 0.25, 0.265]) {
    let last = turned(0, flick);
    for (let i = 1; i <= 8000; i++) {
      const now = turned(i / 8000, flick);
      const up = Math.abs(now.m.elements[5]);
      assert.ok(now.y >= Math.sqrt(Math.max(0, 1 - up * up)) + 0.07 * up - 1e-3, `${i}`);
      // Only the last snap is sudden, and it is small.
      const leap = Math.max(...now.m.elements.map((v, k) => Math.abs(v - last.m.elements[k])));
      assert.ok(leap < 0.13 && Math.abs(now.y - last.y) < 0.12, `${i} ${leap}`);
      last = now;
    }
    // The old side is up at first, the new one at last, both the right way round.
    const [a, b] = [0, 1].map((q) => turned(q, flick).m.elements);
    for (const [e, way] of [
      [a, -1],
      [b, 1],
    ])
      assert.ok(Math.hypot(e[0] - way, e[5] - way, e[10] - 1) < 1e-9);
  }
});

test('the show has eight tricks, some for people who want less motion, and four that rest', () => {
  assert.equal(trickNames.length, 8);
  assert.deepEqual(shelved, ['coin', 'knit', 'mosaic', 'tablecloth']);
  for (const name of shelved) assert.ok(!trickNames.includes(name) && tricks[name].make, name);
  for (const name of Object.keys(tricks)) assert.equal(tricks[name].name, name);
  assert.deepEqual(
    trickNames.filter((name) => tricks[name].calm),
    ['alchemy', 'origami', 'zip'],
  );
});

test('a trick lands once, on a beat, and leaves the new picture alone', () => {
  const run = (beat) => {
    const landing = new Landing(),
      chime = new T.Vector4();
    const strikes = [];
    let before = 0;
    for (let i = 0; i <= 300; i++) {
      const age = i / 60,
        pass = { q: i / 300, age, duration: 5, sound: [0, 0, 0, beat(age)] };
      landing.listen(pass, i === 0, chime);
      if (chime.w > 0 && !before) strikes.push(age);
      before = chime.w;
      if (pass.q < 0.84 || pass.q === 1) assert.equal(chime.w, 0);
    }
    return strikes;
  };
  const on = run((t) => Math.exp(-9 * (t % 0.5)));
  assert.equal(on.length, 1);
  assert.ok(on[0] % 0.5 < 0.05, `${on[0]}`);
  assert.equal(run(() => 0).length, 1);
});
