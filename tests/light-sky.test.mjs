import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCanvas, DOMMatrix, Path2D } from '@napi-rs/canvas';
import { Vector3 } from 'three';
import { beat } from '../tools/music.mjs';
import { models } from './load.mjs';
import { silence } from '../src/audio.js';
import { random } from '../src/random.js';
import { visualCanvas } from '../src/radio/canvas.js';
import { mirage } from '../src/radio/mirage.js';
import { prism } from '../src/radio/prism.js';
import { toe } from '../src/radio/prism-bird.js';
import { bound, gallop } from '../src/radio/redshift-hare.js';
import { Play, exit, lane, spacing, wire } from '../src/radio/prism-play.js';
import { Strokes } from '../src/radio/stroke.js';
import { vault } from '../src/radio/vault.js';
import { Walk, names } from '../src/radio/wonders/reliquary-walk.js';

test('Redshift plants each paw at the speed of the passing landscape', () => {
  const touched = new Set();
  const dt = 1 / 300;
  let prev = gallop(0).legs;
  for (let i = 1; i <= 300; i++) {
    const legs = gallop(i * dt).legs;
    legs.forEach((leg, j) => {
      const a = prev[j].at(-1),
        b = leg.at(-1);
      if (a[1] > 0.12001 || b[1] > 0.12001) return;
      touched.add(j);
      assert.ok(Math.abs(a[2] - b[2] - bound * dt) < 1e-6);
    });
    prev = legs;
  }
  assert.equal(touched.size, 4);
});

test('Mirage keeps the ship and mast in frame throughout the flight around the ring', (t) => {
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => delete globalThis.matchMedia);
  const w = mirage(models, 887812267);
  t.after(() => w.dispose());
  const point = new Vector3(),
    keel = new Vector3(),
    mast = new Vector3(),
    moon = new Vector3();
  let previous;
  for (let i = 0; i <= 225; i++) {
    w.music = beat(i / 5);
    w.animate(i / 5, 16 / 9);
    const { camera, uniforms } = w;
    for (const y of [0, 3]) {
      point.set(0, y, 0).applyMatrix4(uniforms.ships.value[0]).project(camera);
      assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1);
    }
    // Check the apparent radius at the mast's depth. A moon crossing
    // behind the ship is fine. In front, it needs a clear line of sight.
    const ship = uniforms.ships.value[0],
      rock = uniforms.moonAt.value;
    keel.setFromMatrixPosition(ship).applyMatrix4(camera.matrixWorldInverse);
    moon.set(rock.x, rock.y, rock.z).applyMatrix4(camera.matrixWorldInverse);
    if (moon.z < 0 && moon.z > keel.z) {
      const ratio = keel.z / moon.z;
      mast.set(0, 3, 0).applyMatrix4(ship).applyMatrix4(camera.matrixWorldInverse).sub(keel);
      moon.multiplyScalar(ratio).sub(keel);
      const position = Math.max(0, Math.min(1, moon.dot(mast) / mast.lengthSq()));
      assert.ok(moon.addScaledVector(mast, -position).length() > rock.w * ratio + 0.5);
    }
    if (previous) assert.ok(previous.angleTo(camera.quaternion) < 0.13, 'camera turned too fast at ' + i / 5);
    previous = camera.quaternion.clone();
  }
});

test('Prism rays share an exit and take the weight of their own bird independently', () => {
  const play = new Play({ air: {}, rng: random(9), simulations: [] }, { value: { y: -1 } }, false);
  for (let i = 0; i < 7; i++) {
    const [x, y] = play.perch(i);
    assert.equal(lane(i, exit[0]), exit[1]);
    assert.ok(x >= wire);
    assert.equal(lane(i, x), y);
    if (i) assert.equal(lane(i - 1, x) - y, spacing);
  }
  for (let i = 0; i < 60; i++) play.bend(2, 1 / 60, 1);
  for (let i = 0; i < 10; i++) play.bend(3, 0.1, 1);
  assert.ok(Math.abs(play.load[2] + 0.105) < 0.001);
  assert.ok(Math.abs(play.load[3] - play.load[2]) < 0.001);
  for (let i = 0; i < 60; i++) play.bend(2, 1 / 60, 0);
  assert.ok(Math.abs(play.load[2]) < 0.001);
  assert.ok(play.load[3] < -0.1);
  assert.equal(play.load[4], 0);
});

test('a seated Prism bird keeps both feet around its ray as it turns its head', (t) => {
  const w = prism(models, 887812267);
  t.after(() => w.dispose());
  const u = w.uniforms;
  const checked = new Set();
  for (let i = 0; i <= 40 * 30; i++) {
    w.music = i < 34 * 30 ? silence : beat(i / 30);
    w.animate(i / 30, 16 / 9);
    for (let k = 0; k < 7; k++) {
      const ray = u.wireLoad.value[k], ahead = u.ahead.value[k];
      if (ray.y > -0.1 || ahead.w < 1 || u.beatOf.value[k].z < 1) continue;
      const pos = u.spot.value[k], back = u.above.value[k];
      // At rest the midpoint of the claws lies on the loaded string,
      // allowing for its tiny vibration on the last note.
      const y = pos.y + pos.w * (toe[0] * ahead.y + toe[1] * back.y);
      const z = pos.z + pos.w * (toe[0] * ahead.z + toe[1] * back.z);
      assert.ok(Math.abs(y - lane(k, ray.x) - ray.y) < 0.021);
      assert.ok(Math.abs(z + 0.12) < 0.001);
      checked.add(k);
    }
  }
  assert.equal(checked.size, 7);
});

test('Prism lands on the same frame on Canvas after a skipped paint or a pause', (t) => {
  Object.assign(globalThis, {
    MIDWINTER_QA: true,
    document: { createElement: () => createCanvas(1, 1) },
    DOMMatrix,
    Path2D,
    window: { testScene: 'prism', testMusic: beat },
  });
  t.after(() => {
    for (const key of ['window', 'document', 'DOMMatrix', 'Path2D', 'MIDWINTER_QA']) delete globalThis[key];
  });
  function frames(step) {
    const target = createCanvas(320, 180);
    const motion = { now: 0 };
    const stage = visualCanvas(target, models, 709, {
      motion,
      layer: createCanvas(320, 180).getContext('2d'),
      stroke: new Strokes(),
    });
    const captures = [];
    let tick = 0;
    for (const end of [0, 180, 360, 435, 570, 570, 720]) {
      do {
        tick = Math.min(end, tick + step);
        motion.now = tick / 30;
        stage.draw(motion.now, beat(motion.now));
      } while (tick < end);
      captures.push(target.toBuffer('image/png'));
    }
    return captures;
  }
  const every = frames(1);
  assert.ok(every[4].equals(every[5]), 'nothing advances on the paused frame');
  for (const step of [5, 33, 720]) {
    const sparse = frames(step);
    every.forEach((frame, i) => assert.ok(frame.equals(sparse[i]), 'pose ' + i + ' with stride ' + step));
  }
  assert.equal(new Set(every.map((frame) => frame.toString('base64'))).size, 6);
});

test('Reliquary holds a complete figure in silence, then finishes a musical change even through a rest', () => {
  const punch = new Float32Array(4);
  const w = {
    musicActivity: 0,
    meter: { response: { punch } },
    foresight: { struck: 0, until: 99, signal: [0, 0, 0, 0] },
    air: { level: 0 },
  };
  const cloud = { net: { reach: names.map(() => [-1, 1, -1, 1]) }, want() {} };
  const walk = new Walk(w, cloud, { rng: random(44), calm: false, order: 0, materials: 4 });
  const start = walk.shape;
  const step = () => walk.step(1 / 30, { x: 0, y: 0 });
  for (let i = 0; i < 900; i++) {
    step();
    assert.equal(walk.moving, false);
    assert.equal(walk.shape, start);
  }
  w.musicActivity = 1;
  step();
  assert.equal(walk.moving, false);
  punch[0] = 0.92;
  step();
  assert.equal(walk.moving, true);
  punch[0] = w.musicActivity = 0;
  for (let i = 0; i < 600; i++) step();
  assert.notEqual(walk.shape, start);
  assert.equal(walk.moving, false);
});

test('Vault opens, ripens and releases in order and its stalk stays attached through a gust', (t) => {
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => delete globalThis.matchMedia);
  const w = vault(models, 413);
  t.after(() => w.dispose());
  const { life, wake, clock_, stems, bed } = w.uniforms;
  w.animate(5, 16 / 9);
  assert.equal(life.value.x, 1);
  assert.ok(wake.value.w > 0 && wake.value.w < 2);
  assert.equal(clock_.value.y, 0);
  w.music = beat(0);
  let ripe, released, airborne, returned;
  for (let i = 6; i < 48; i++) {
    w.animate(i, 16 / 9);
    if (clock_.value.y > 0.95 && clock_.value.z === 0) ripe ??= i;
    if (clock_.value.z > 0) released ??= i;
    if (clock_.value.z > 4 && clock_.value.y > 0.9) airborne ??= i;
    if (airborne && life.value.x > 0.99) returned ??= i;
    const neck = stems.value[3];
    const [x, y, z] = bed.value.elements.slice(12, 15);
    assert.ok(Math.hypot(x - neck.x, y - neck.y, z - neck.z) < 0.5);
  }
  assert.ok(ripe < released && released < airborne && airborne < returned);
});

test('light and sky sketches can start in silence and receive the first phrase on Canvas', (t) => {
  globalThis.MIDWINTER_QA = true;
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  Object.assign(globalThis, { DOMMatrix, Path2D, window: {} });
  t.after(() => {
    for (const key of ['window', 'document', 'DOMMatrix', 'Path2D', 'MIDWINTER_QA']) delete globalThis[key];
  });
  const names = ['vault', 'helix', 'mosaic', 'redshift', 'stardust', 'loom', 'silks', 'opal', 'prism',
    'reliquary', 'mirage', 'pulsar', 'magnetar'];
  for (const name of names) {
    window.testScene = name;
    const motion = { now: 0 },
      layer = createCanvas(240, 135).getContext('2d'),
      stage = visualCanvas(createCanvas(240, 135), models, 904, { motion, layer, stroke: new Strokes() });
    const first = stage.draw(0, silence);
    assert.equal(first.scene, name);
    assert.ok(first.spectrum.every((x) => x === 0), name);
    motion.now = 0.12;
    const sounded = stage.draw(motion.now, beat(0));
    assert.ok(sounded.spectrum.some((x) => x > 0.1), name);
    assert.ok(Number.isFinite(sounded.level), name);
  }
});
