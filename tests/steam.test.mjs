import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { models } from './load.mjs';
import { Gaits } from '../src/radio/gaits.js';
import { random } from '../src/random.js';
import { herd, limbs } from '../src/steam-bones.js';
import { mover } from '../src/steam-stride.js';
import { railway } from '../src/railway.js';

globalThis.MIDWINTER_QA = false;
const runners = ['horse', 'stag', 'hare', 'elephant', 'mouse'];
const rate = 1 / 60;

// It walks for three seconds, then runs if it can.
function* outing(kind, seed, seconds = 12) {
  const move = mover(new Gaits(models.gaits, seed), kind);
  move.begin();
  for (let i = 0; i < seconds * 60; i++) {
    if (i === 180) move.run();
    const ground = move.step(rate) * rate,
      before = move.pose;
    move.advance(ground);
    yield { move, before, pose: move.pose, ground: ground / move.tall };
  }
}

test('a planted foot of a steam animal stays where it is in the sky', () => {
  for (const kind of runners)
    for (const seed of [1, 2, 3]) {
      let stood = 0,
        flown = 0;
      for (const { before, pose, ground } of outing(kind, seed)) {
        pose.legs.forEach((leg, i) => {
          if (!leg.down || !before.legs[i].down) return;
          stood++;
          assert.ok(Math.abs(leg.x - before.legs[i].x + ground) < 0.05 * ground + 1e-6, `${kind} ${seed}`);
        });
        flown += pose.legs.every((leg) => !leg.down);
      }
      assert.ok(stood > 200, `${kind} stands`);
      // Those that leap leave the ground; an elephant and a trotting mouse never do.
      assert.equal(flown > 0, ['horse', 'stag', 'hare'].includes(kind), `${kind} flies`);
    }
});

test('no part of a steam animal jumps, and what is still does not step', () => {
  for (const kind of runners) {
    for (const { before, pose, ground } of outing(kind, 4)) {
      assert.ok(Math.abs(pose.rise - before.rise) < 0.09, `${kind} rises by ${pose.rise - before.rise}`);
      pose.legs.forEach((leg, i) =>
        assert.ok(Math.hypot(leg.x - before.legs[i].x, leg.y - before.legs[i].y) < 0.03 + 6 * ground, kind),
      );
    }
    const move = mover(new Gaits(models.gaits, 4), kind);
    move.begin();
    const { legs } = move.pose;
    move.advance(0);
    move.pose.legs.forEach((leg, i) => assert.ok(Math.abs(leg.x - legs[i].x) < 1e-6));
  }
});

test('the whale rocks and works as the tagged whales did, stroke by stroke', () => {
  const { record } = models.gaits.whale;
  assert.deepEqual(record.channels, ['pitch', 'effort', 'seconds']);
  const move = mover(new Gaits(models.gaits, 3), 'whale');
  move.begin();
  let least = 9,
    most = -9,
    slow = 9,
    fast = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const speed = move.step(rate),
      { pitch } = move.pose;
    [least, most] = [Math.min(least, pitch), Math.max(most, pitch)];
    if (i > 180) [slow, fast] = [Math.min(slow, speed), Math.max(fast, speed)];
  }
  assert.ok(most - least > 0.15 && most - least < 1);
  assert.ok(slow > 0.4 && fast > 1.1 * slow, 'it surges and glides');
});

test('every steam animal fits its bones, and one that is struck becomes a mouse', () => {
  const animal = herd(random(5), new Gaits(models.gaits, 5)),
    seen = new Set();
  let t = 0;
  for (let k = 0; k < 6; k++) {
    animal.begin(t);
    for (const end = t + 6; t < end; t += rate) {
      const ground = animal.step(t, false, rate, -1) * rate,
        { line, girth, kind } = animal.pose(t, ground);
      seen.add(kind);
      assert.equal(line.length, 4 * limbs);
      assert.ok(line.every((v) => Math.abs(v) < 6) && girth.every(Number.isFinite), kind);
    }
  }
  assert.deepEqual([...seen].sort(), ['elephant', 'hare', 'horse', 'stag', 'whale']);
  animal.strike(t, 0, 0);
  for (let i = 0; i < 150; i++, t += rate) animal.pose(t, animal.step(t, false, rate) * rate);
  assert.equal(animal.state.kind, 'mouse');
});

test('one that is to halt lands first, steps short and stands on four feet', () => {
  for (const kind of runners)
    for (const at of [90, 210, 260, 330, 415]) {
      const move = mover(new Gaits(models.gaits, 6), kind);
      move.begin();
      let x = 0,
        goal = Infinity,
        flown = false;
      for (let i = 0; i < at + 420; i++) {
        if (i === 120) move.run();
        if (i === at) goal = x + 1.2 * move.halt() + 0.3;
        const ground = move.step(rate, goal - x) * rate;
        x += ground;
        const { legs } = move.advance(ground);
        if (ground === 0) flown ||= legs.some((leg) => leg.y > 0.3);
      }
      const what = `${kind} told at ${at}`,
        { legs } = move.pose;
      assert.equal(move.speed < 0.02, true, `${what} still goes`);
      assert.ok(Math.abs(x - goal) < 1.3 * move.tall, `${what} stands ${x - goal} off`);
      assert.ok(!flown, `${what} hung in the air`);
      for (const { x, y } of legs)
        assert.ok(y < 0.01 && Math.abs(x) < 0.56, `${what} has a foot at ${x}, ${y}`);
    }
});

test('no leg of a steam animal is drawn much longer than it stands', () => {
  for (const kind of ['horse', 'stag', 'hare', 'elephant'])
    for (const { move, pose } of outing(kind, 2)) {
      const high = {
        horse: [0.736, 0.69],
        stag: [0.77, 0.735],
        hare: [0.79, 0.71],
        elephant: [0.664, 0.664],
      };
      pose.legs.forEach((leg, i) => {
        const [, , long] = move.stretch(Math.abs(leg.x), i, pose);
        assert.ok(long <= 1.25 * high[kind][i % 2] + 1e-9);
        const [up] = move.stretch(0, i, pose),
          far = Math.hypot((i % 2 ? 0.8 : 0.9) * leg.x, up - leg.y);
        assert.ok(far < long + 0.12, `${kind} leg ${i} ${far} of ${long}`);
      });
    }
});

// In silence one animal rises with the steam and crosses under its own power.
test('no steam animal over the railway is moved against the way it runs', () => {
  const right = new T.Vector3(),
    at = new T.Vector3();
  let crossed = 0;
  for (let seed = 700; seed < 724; seed++) {
    const w = railway(models, seed, false);
    w.begin(0, 30);
    assert.equal(w.uniforms.omen, undefined);
    const animals = [];
    w.scene.traverse((o) => o.name === 'Steam animal' && animals.push({ mesh: o, last: null, back: 0 }));
    assert.equal(animals.length, 2);
    for (let i = 0; i < 30 * 21; i++) {
      w.animate(i / 30, 16 / 9);
      assert.ok(w.camera.position.z < 24, 'the camera stays at the bridge');
      w.camera.updateMatrixWorld();
      right.setFromMatrixColumn(w.camera.matrixWorld, 0);
      for (const one of animals) {
        const { place, way, form } = one.mesh.material.uniforms;
        if (!one.mesh.visible || form.value < 0.5) {
          one.last = null;
          one.back = 0;
          continue;
        }
        at.copy(place.value);
        if (one.last) {
          const on = (way.value * (at.dot(right) - one.last.dot(right))) / place.value.w;
          one.back = Math.max(0, one.back - on);
          assert.ok(one.back < 0.05, `seed ${seed}: ${one.back} sizes back at ${i / 30}`);
          crossed += on;
        }
        one.last = at.clone();
      }
    }
  }
  assert.ok(crossed > 24 * 8, 'they do get on');
});

test('the tail of the mouse bends and does not break', () => {
  const animal = herd(random(3), new Gaits(models.gaits, 3));
  animal.begin(0);
  let last = 0,
    ran = 0;
  for (let t = 0; t < 14; t += rate) {
    if (t > 3 && !last) animal.strike((last = t));
    const ground = animal.step(t, t > 7, rate, 0) * rate,
      s = animal.pose(t, ground);
    if (animal.state.kind !== 'mouse' || s.form < 0.95) continue;
    ran += ground;
    // Its last six bones; what is left over is short.
    const bones = Array.from({ length: limbs }, (_, i) => [...s.line.subarray(4 * i, 4 * i + 4)]);
    const long = ([ax, ay, bx, by]) => Math.hypot(bx - ax, by - ay);
    while (long(bones.at(-1)) < 0.02) bones.pop();
    const tail = bones.slice(-6).flat();
    for (let i = 4; i < 24; i += 4) {
      const turn = (j) => Math.atan2(tail[j + 3] - tail[j + 1], tail[j + 2] - tail[j]);
      const bend = Math.abs(((turn(i) - turn(i - 4) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      assert.ok(bend < 0.45, `bent by ${bend} at ${t}`);
    }
  }
  assert.ok(ran > 1, 'it runs');
});
