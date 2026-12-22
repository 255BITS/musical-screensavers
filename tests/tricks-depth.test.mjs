import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { tricks, trickNames } from '../src/transitions/tricks/index.js';
import { Landing } from '../src/transitions/tricks/landing.js';
import { panes } from '../src/transitions/tricks/anamorph.js';
import { build, solve } from '../src/transitions/tricks/cube.js';
import { creases, pose, sheetOf } from '../src/transitions/tricks/crane.js';

const area = (ring) =>
  ring.reduce((sum, p, i) => {
    const o = ring[(i + 1) % ring.length];
    return sum + (p[0] * o[1] - p[1] * o[0]) / 2;
  }, 0);

test('the panes tile the frame and make a butterfly with two equal wings', () => {
  for (const [ax, ay] of [
    [16 / 9, 1],
    [1, 16 / 9],
  ]) {
    const list = panes(ax, ay, 40.3);
    const covered = list.reduce((sum, { home }) => sum + area(home), 0);
    assert.ok(Math.abs(covered / (4 * ax * ay) - 1) < 1e-9, `${covered}`);
    for (const { home, wings } of list) {
      assert.ok(area(home) > 0);
      // Never turned over, so the old picture stays on the upper side.
      assert.ok(area(wings) > -1e-6);
    }
    for (const part of [1, 2]) {
      const [left, right] = [-1, 1].map((side) =>
        list
          .filter((pane) => pane.part === part && side * pane.wings[0][0] > 0)
          .reduce((sum, { wings }) => sum + area(wings), 0),
      );
      assert.ok(Math.abs(left / right - 1) < 1e-9);
    }
    assert.ok(list.some(({ part }) => part === 0));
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

test('the turns of the cube bring the whole new picture round, each piece in its place', () => {
  const solved = solve(T);
  const { page, sharp, normal, cubie } = build(T, solved).attributes;
  const at = new T.Vector3(),
    way = new T.Vector3();
  const see = (move) => {
    const count = [0, 0, 0];
    // Every side of a cubie has 36 corners in 6 rows. One inner one speaks for it.
    for (let i = 14; i < page.count; i += 36) {
      if (page.getZ(i) === 2) continue;
      const turn = solved.poses[move][cubie.getX(i)];
      at.fromBufferAttribute(sharp, i).applyQuaternion(turn);
      way.fromBufferAttribute(normal, i).applyQuaternion(turn);
      if (way.x + way.y + way.z < 0) continue;
      const kind = page.getZ(i);
      count[kind]++;
      if (kind !== (move ? 1 : 0)) continue;
      const home = way.z > 0.5 ? [at.x, at.y] : way.y > 0.5 ? [at.x, -at.z] : [-at.z, at.y];
      if (!move || move === solved.moved.length)
        assert.ok(Math.hypot(home[0] - page.getX(i), home[1] - page.getY(i)) < 1e-5);
    }
    return count.slice(0, 2);
  };
  assert.deepEqual(see(0), [27, 0]);
  assert.deepEqual(see(solved.moved.length), [0, 27]);
  // On the way it is mixed all the time.
  for (let i = 1; i < solved.moved.length; i++) assert.ok(Math.min(...see(i)) > 0);
});

test('the show has twelve tricks, and some for people who want less motion', () => {
  assert.equal(trickNames.length, 12);
  for (const name of trickNames) assert.equal(tricks[name].name, name);
  assert.deepEqual(
    trickNames.filter((name) => tricks[name].calm),
    ['alchemy', 'cube', 'knit', 'origami', 'tablecloth', 'zip'],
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
