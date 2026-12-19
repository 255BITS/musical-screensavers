import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trainMotion } from '../src/track.js';
import { railway } from '../src/railway.js';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';

function air(t) {
  const { level, beat: pulse } = beat(t);
  return { level, pulse };
}

test('music eases into the train speed without frame-dependent travel or phase jumps', () => {
  const start = 8.109,
    duration = 31;
  const song = trainMotion(start, duration);
  const silent = trainMotion(start, duration);
  assert.equal(song.at(start), 0);
  let last = song.at(start);
  for (let n = 1; n <= 4096; n++) {
    const t = start + n / 120;
    const x = song.at(t);
    const speed = (x - last) * 120;
    assert.ok(speed > 1.02 && speed < 1.32);
    if (n % 4 === 0) {
      song.update(t, air(t));
      assert.ok(Math.abs(song.at(t) - x) < 1e-10);
    }
    last = x;
  }
  assert.ok(song.at(42.25) > silent.at(42.25) + 0.3);
  const delayed = trainMotion(start, duration);
  for (let n = 4; n <= 4096; n += 4) delayed.update(start + n / 120, air(start + n / 120));
  assert.ok(Math.abs(delayed.at(42.25) - song.at(42.25)) < 1e-10);
});

test('rounded browser time never repeats a train, wheel, headlight or snow position', () => {
  globalThis.MIDWINTER_QA = false;
  try {
    const w = railway(models, 713);
    const train = w.scene.getObjectByName('Midwinter Express');
    const wheels = [];
    train.traverse((o) => {
      if (o.name === 'Axle') wheels.push(o);
    });
    assert.equal(wheels.length, 15);
    const headlight = w.uniforms.localPos.value[0];
    const directions = new Set();
    let t = 0;
    for (const hz of [30, 60, 90, 120, 50, 24]) {
      const start = t;
      const duration = 30;
      w.begin(start, duration);
      w.animate(start, 16 / 9);
      const forward = Math.cos(train.rotation.y);
      directions.add(forward);
      const origin = train.position.x;
      let last = origin,
        lastFall = w.uniforms.drift.value.y,
        then = t;
      for (let i = 1; i <= hz * duration; i++) {
        t = start + Math.round((i * 10000) / hz) / 10000;
        w.animate(t, 16 / 9);
        const x = train.position.x;
        const velocity = (forward * (x - last)) / (t - then);
        assert.ok(velocity > 1.05 && velocity < 1.25, `${hz} Hz, frame ${i} at ${velocity}`);
        assert.ok(Math.abs(headlight.x - x - forward * 2.639) < 1e-8);
        for (const axle of wheels) {
          assert.ok(Math.abs(axle.rotation.z * axle.position.y + forward * (x - origin)) < 1e-8);
        }
        const fall = w.uniforms.drift.value.y;
        assert.ok(fall > lastFall && fall - lastFall < 1.3 * (t - then));
        lastFall = fall;
        last = x;
        then = t;
      }
      t += 0.0148;
    }
    assert.equal(directions.size, 2);
  } finally {
    delete globalThis.MIDWINTER_QA;
  }
});

test('fresh express samples repaint and reorder the same rolling stock between visits', () => {
  const w = railway(models, 713);
  const engine = w.scene.getObjectByName('Midwinter Express');
  const cars = ['cabin-1', 'cabin-2', 'presents-3', 'cabin-4'].map((name) => engine.getObjectByName(name));
  const firs = engine.getObjectByName('Firs'),
    parcels = engine.getObjectByName('Parcels');
  const meshes = () => {
    const ids = [];
    engine.traverse((o) => {
      if (o.isMesh) ids.push(o.uuid, o.geometry.uuid);
    });
    return ids.sort();
  };
  const initial = meshes();
  const hill = w.scene.getObjectByName('Village');
  const tower = w.uniforms.localPos.value[2];
  const localX = (tower.x - hill.position.x) / hill.scale.x;
  const outlook = engine.getObjectByName('Observation lantern');
  const roofs = new Set(),
    locations = new Set();
  const palette = new Set(),
    loads = new Set(),
    orders = new Set(),
    views = new Set(),
    timings = new Set();
  const before = models.nets.express.evaluations;
  for (let i = 0; i < 96; i++) {
    const last = w.consist;
    w.begin(i * 34, 31);
    const { finish, load, order, slot, style, pace, panorama } = w.consist;
    assert.notEqual(finish, last.finish);
    assert.notEqual(style, last.style);
    assert.deepEqual([...order].sort(), [1, 2, 3, 4]);
    assert.equal(order[slot], 3);
    assert.deepEqual(
      order.map((id) => cars[id - 1].position.x),
      [-6.995, -10.897, -14.8, -18.705]
    );
    assert.equal(firs.visible, load === 'firs');
    assert.equal(parcels.visible, load === 'parcels');
    assert.deepEqual(meshes(), initial);
    assert.ok(Math.abs((tower.x - hill.position.x) / hill.scale.x - localX) < 1e-10);
    assert.equal(outlook.parent, cars[panorama - 1]);
    locations.add(hill.position.x);
    roofs.add(panorama);
    palette.add(finish);
    loads.add(load);
    orders.add(order.join());
    views.add(style);
    timings.add(pace);
  }
  assert.equal(models.nets.express.evaluations - before, 96);
  assert.equal(palette.size, 5);
  assert.equal(orders.size, 8);
  assert.equal(views.size, 5);
  assert.equal(roofs.size, 3);
  assert.ok(locations.size > 90);
  assert.equal(loads.size, 2);
  assert.ok(timings.size > 90);
});

test('neural pace changes the trip continuously without drifting off the track', () => {
  const slow = trainMotion(4, 30, -1),
    fast = trainMotion(4, 30, 1);
  assert.ok(fast.at(19) - slow.at(19) > 0.27);
  assert.ok(Math.abs(fast.at(34) - slow.at(34)) < 1e-10);
  for (const train of [slow, fast])
    for (const t of [4.001, 10, 17, 28, 33.999, 34, 34.001]) {
      const speed = (train.at(t + 0.0001) - train.at(t - 0.0001)) / 0.0002;
      assert.ok(speed > 1 && speed < 1.29);
    }
});

test('the springs travel in formation order without moving a single axle off the rails', () => {
  globalThis.MIDWINTER_QA = false;
  try {
    const w = railway(models, 713);
    const engine = w.scene.getObjectByName('Midwinter Express');
    const cars = ['tender-0', 'cabin-1', 'cabin-2', 'presents-3', 'cabin-4'].map((name) =>
      engine.getObjectByName(name)
    );
    const axles = [];
    engine.traverse((o) => {
      if (o.name === 'Axle') axles.push(o);
    });
    const pose = (t) => {
      w.animate(t, 16 / 9);
      engine.updateMatrixWorld(true);
      return axles.map((a) => a.matrixWorld.elements.slice());
    };
    const rest = w.stroke;
    for (let j = 0; j < 6; j++) {
      const start = j * 34;
      w.begin(start, 31);
      const t = start + 1;
      const before = pose(t);
      w.stroke = { at: (lane, d) => 1 - d, part: (lane, d, seat) => (lane === 1 ? 1 - d : 0) };
      const during = pose(t);
      assert.equal(during.length, 15);
      assert.deepEqual(during, before);
      const bodies = [0, ...w.consist.order].map((i) => cars[i]);
      for (const [index, car] of bodies.entries()) {
        assert.ok(car.position.y < 0 && car.position.y > -0.07);
        if (index) assert.ok(car.position.y > bodies[index - 1].position.y);
        assert.ok(Math.abs(car.rotation.x) > 0);
      }
      w.stroke = rest;
      assert.deepEqual(pose(t), before);
      for (const car of bodies) assert.ok(car.position.y === 0 && car.rotation.x === 0);
    }
  } finally {
    delete globalThis.MIDWINTER_QA;
  }
});
