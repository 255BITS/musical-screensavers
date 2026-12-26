import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { shots } from '../src/radio/wonders/domino-camera.js';
import { fall } from '../src/radio/wonders/domino-fall.js';
import { layRun, props, slam, solveRun } from '../src/radio/wonders/domino-run.js';

// A section through the middle of a domino, in the direction of travel.
// The shader rolls a stone about its front foot (domino-stage.js, placed).
function profile(d, hand) {
  const c = Math.cos(d.angle), s = Math.sin(d.angle);
  const thick = d.deep * d.size * fall.deep;
  const foot = hand * d.x + thick / 2;
  return [[0, 0], [0, d.h], [thick, d.h], [thick, 0]].map(([x, y]) => [
    foot - c * x + s * y, d.y + s * x + c * y,
  ]);
}

// Signed separating distance. A negative value means the two bodies overlap.
function gap(p, q) {
  let best = -Infinity;
  for (const shape of [p, q]) {
    for (let k = 0; k < 2; k++) {
      const dx = shape[k + 1][0] - shape[k][0], dy = shape[k + 1][1] - shape[k][1];
      const project = ([x, y]) => (x * dy - y * dx) / Math.hypot(dx, dy);
      const a = p.map(project), b = q.map(project);
      best = Math.max(best, Math.min(...a) - Math.max(...b), Math.min(...b) - Math.max(...a));
    }
  }
  return best;
}

for (const hand of [1, -1]) {
  test('book steps clear the covers and transfer the fall by contact, hand ' + hand, () => {
    const run = layRun(hand);
    let rises = 0, drops = 0;
    for (const d of run) {
      const up = Math.abs(d.e - props.books.rise) < 1e-6;
      const down = Math.abs(d.e + props.down.rise) < 1e-6;
      if (!up && !down && !d.column) continue;
      if (up) rises++;
      if (down) drops++;
      const q = run[d.next];
      const delta = q.when - d.when;
      const edge = props.books.x + props.books.deep * Math.round(d.y / props.books.rise);
      const book = [[edge, d.y], [edge, q.y], [edge + 3, q.y], [edge + 3, d.y]];
      for (let k = -32; k <= 128; k++) {
        solveRun(run, q.when + k * delta / 32);
        const current = profile(d, hand);
        const clearance = gap(current, profile(q, hand));
        assert.ok(clearance >= -1e-6, 'overlap at ' + d.x + ', sample ' + k + ', gap ' + clearance);
        if (k < 0) assert.ok(q.angle === 0 && clearance > 0);
        if (k === 0) assert.ok(Math.abs(clearance) < 1e-6, 'missed contact at ' + d.x);
        if (k > 0) assert.ok(q.angle > 0);
        if (up) assert.ok(gap(current, book) >= -1e-6, 'through book at ' + edge);
        assert.ok(current.every(([, y]) => y >= d.y - 1e-6), 'through the floor at ' + d.x);
      }
    }
    assert.equal(rises, 6);
    assert.equal(drops, 4);
  });

  test('the chase frames the full tower and stays on one side of the table, hand ' + hand, () => {
    const run = layRun(hand);
    const tower = run.find((d) => d.tower);
    const pose = new Float32Array(12);
    const rig = shots({ run, hand, still: false, trait: pose, pose: () => pose });
    const view = new PerspectiveCamera(37, 16 / 9, 0.5, 420);
    const game = { beats: { now: 0 }, strike: { away: () => false }, from: 0 };
    const path = [
      ['carpet', 11], ['above', 6], ['low', 5], ['toward', 9], ['above', 6],
      ['edge', 4], ['chase', slam], ['slam', 9], ['above', 7],
    ];
    let total = 0, peak = 0;
    const directions = [];
    const angle = (a, b) => (180 / Math.PI) * a.angleTo(b);
    // At 120 bpm, measure full travel and the sharpest quarter second.
    for (const [shot, length] of path) {
      game.now = { shot };
      game.beatsOf = length;
      for (let frame = 0; frame < 30 * length; frame++) {
        const beat = frame / 30;
        game.beats.now = game.from + beat;
        game.runBeat = shot === 'chase' ? beat : -1;
        game.slammed = shot === 'slam' ? beat / 2 : 99;
        rig.step(1 / 60, game);
        const { eye, at, fov } = rig.read(1);
        const direction = new Vector3(...at).sub(new Vector3(...eye)).normalize();
        assert.ok(eye[1] > 15 && eye[2] > at[2]);
        if (directions.length) total += angle(directions.at(-1), direction);
        if (directions.length >= 15) peak = Math.max(peak, angle(directions.shift(), direction));
        directions.push(direction);
        if (game.runBeat < 32) continue;
        solveRun(run, beat);
        view.fov = fov;
        view.position.set(...eye);
        view.lookAt(...at);
        view.updateProjectionMatrix();
        view.updateMatrixWorld();
        const foot = tower.z + 0.5 * fall.deep * tower.size;
        for (const y of [0, tower.h]) for (const side of [-1, 1]) {
          const edge = new Vector3(
            tower.x + side * 0.9 * fall.wide * tower.size, y * Math.cos(tower.angle), foot + y * Math.sin(tower.angle),
          ).project(view);
          assert.ok(Math.abs(edge.x) < 0.92 && Math.abs(edge.y) < 0.92, 'tower cropped on beat ' + beat);
        }
      }
      game.from += length;
    }
    assert.ok(peak < 6, 'abrupt pan of ' + peak + ' degrees');
    assert.ok(total < 110, 'travel of ' + total + ' degrees');
  });
}
