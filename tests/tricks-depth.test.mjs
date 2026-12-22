import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector4 } from 'three';
import { tricks, trickNames } from '../src/transitions/tricks/index.js';
import { Landing } from '../src/transitions/tricks/landing.js';
import { Splinters } from '../src/transitions/tricks/anamorph.js';
import { creases, pose, sheetOf } from '../src/transitions/tricks/crane.js';

const area = (ring) =>
  ring.reduce((sum, p, i) => {
    const o = ring[(i + 1) % ring.length];
    return sum + (p[0] * o[1] - p[1] * o[0]) / 2;
  }, 0);

test('splinters tile the old frame from one end of the walk and the new one from the other', () => {
  for (const [ax, ay, tilt] of [
    [16 / 9, 1, 0.1],
    [1, 16 / 9, -0.2],
  ])
    for (const hand of [1, -1]) {
      const set = new Splinters(ax, ay, 40.3, hand, tilt);
      const { focal, half, pole, steep } = set;
      // Each row runs between two lines through the pole, so the whole ruled
      // area is a trapezium with this size.
      const whole = 4 * half * steep * pole;
      for (const side of [0, 1]) {
        const eye = set.eyes[side];
        const c = eye[2] / focal,
          s = eye[0] / focal;
        const seen = ([x, y, z]) => {
          const depth = focal - (x * s + z * c);
          assert.ok(depth > 0.1, 'in front of the camera');
          return [(focal * (x * c - z * s)) / depth, (focal * y) / depth];
        };
        let sum = 0;
        for (let i = 0; i < set.position.length; i += 9) {
          if (set.face[(i / 3) * 4 + 2] !== side) continue;
          sum += Math.abs(area([0, 3, 6].map((j) => seen(set.position.slice(i + j, i + j + 3)))));
        }
        assert.ok(Math.abs(sum / whole - 1) < 1e-6, `${sum} of ${whole}`);
      }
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

test('the show has twelve tricks, and some for people who want less motion', () => {
  assert.equal(trickNames.length, 12);
  for (const name of trickNames) assert.equal(tricks[name].name, name);
  assert.deepEqual(
    trickNames.filter((name) => tricks[name].calm),
    ['alchemy', 'knit', 'origami', 'relief', 'zip'],
  );
});

test('a trick lands once, on a beat, and leaves the new picture alone', () => {
  const run = (beat) => {
    const landing = new Landing(),
      chime = new Vector4();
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
