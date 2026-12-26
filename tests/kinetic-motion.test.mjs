import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3, Vector4 } from 'three';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
import { loom } from '../src/radio/wonders/loom.js';
import { Drive } from '../src/radio/wonders/drive.js';
import { Knot } from '../src/radio/knot.js';
import { Wave, armOf, count } from '../src/radio/pendulum-wave.js';
import { Tale, bough } from '../src/radio/pendulum-tale.js';
import { Ride } from '../src/radio/turntable.js';
import { Cat } from '../src/radio/tesla-cat.js';
import { Play } from '../src/radio/tesla-play.js';
import { Wire } from '../src/radio/tesla-line.js';
import { Wax, cast, loose, stride } from '../src/radio/wax-troupe.js';
import { random } from '../src/random.js';

const silence = { level: 0, pulse: 0, justBeat: false };
const rhythm = (i) => ({ level: 0.4, pulse: 0.5, justBeat: i % 15 === 0 });

test('a paused Loom holds the same painted rows, then uploads the next cloth when time moves', (t) => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  globalThis.Path2D = Path2D;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Path2D;
  });
  const w = loom(models, 709);
  t.after(() => w.dispose());
  const { cartoon, loomAt } = w.uniforms;
  let uploads = 0;
  for (let i = 0; i < 12; i++) {
    const time = i / 8;
    w.music = beat(time);
    const before = cartoon.value.version;
    w.animate(time, 16 / 9);
    const version = cartoon.value.version;
    if (version > before) uploads++;
    const shown = loomAt.value.toArray();
    w.animate(time, 16 / 9);
    assert.equal(cartoon.value.version, version);
    assert.deepEqual(loomAt.value.toArray(), shown);
  }
  assert.ok(uploads >= 3);
});

const meter = () => ({
  activity: 0,
  drive: 0.4,
  values: new Float32Array(12).fill(0.3),
  attacks: new Float32Array(12),
  response: { mass: new Float32Array(4), punch: new Float32Array(4) },
});

test('the Tesla cat rests at its actual support and finishes a leap even if the music stops', () => {
  const wire = new Wire(2.95, 0.2);
  const play = new Play({
    wire, cat: new Cat(), omen: { value: { y: -1, z: 0 } }, rng: random(4), still: false, crown: -0.13,
  });
  const punch = new Float32Array(4);
  const { x } = play;
  for (let i = 0; i < 180; i++) play.step(1 / 30, silence, punch, 0);
  assert.equal(play.x, x);
  assert.equal(play.y, wire.rest(x));
  assert.equal(play.seen, 1);
  assert.ok(wire.rough < 0.01);
  let eye = false;
  for (let i = 0; i < 600 && !play.air; i++) {
    play.step(1 / 30, rhythm(i), punch, 1);
    if (play.moon > 0.9) eye = true;
  }
  assert.ok(eye && play.air);
  const launch = play.x;
  for (let i = 0; i < 150; i++) play.step(1 / 30, silence, punch, 0);
  assert.ok(!play.air && play.quiet && Math.abs(play.x - launch) > 5);
  assert.equal(play.y, play.ground(play.x));
});

test('wax convects in silence and the dragon strand separates before its centre floats up', () => {
  const design = new Float32Array(12);
  design[7] = 1;
  const wax = new Wax(design, Array.from({ length: loose }, () => new Float32Array(8)));
  const state = {
    punch: design, bands: design, view: design, rare: -1, calm: false, activity: 0,
    response: { wash: design, reverb: design, inflect: design, tideIn: design, tideOut: design },
  };
  for (let i = 0; i < 600; i++) wax.step(1 / 30, state);
  assert.equal(wax.shown, 0);
  assert.ok(wax.heat > 0 && wax.heat < 0.3);
  state.activity = 1;
  const reach = (age) => {
    for (let i = 0; i < 600 && (wax.act !== 'serpents' || wax.age < age); i++) wax.step(1 / 30, state);
    assert.equal(wax.act, 'serpents');
    assert.ok(wax.count <= cast - 5);
    assert.ok(wax.now.every(Number.isFinite));
  };
  const bead = stride * (cast - 1), strand = stride * (cast - 2);
  reach(10.8);
  const joined = wax.now[strand + 7];
  assert.ok(joined > 0);
  reach(12);
  assert.ok(wax.now[strand + 7] > 0 && wax.now[strand + 7] < joined);
  reach(13);
  assert.ok(wax.now[strand + 3] < 0 && wax.now[bead + 3] > 0.1);
  const low = wax.now[bead + 1];
  reach(17);
  assert.ok(wax.now[bead + 1] > low + 1);
  state.activity = 0;
  for (let i = 0; i < 90; i++) wax.step(1 / 30, state);
  assert.equal(wax.act, 'lamp');
});

test('the record has a groove-only passage, rises, coasts down and rests on the deck', () => {
  const w = {
    meter: meter(), musicActivity: 0, design: new Float32Array(12), simulations: [],
    foresight: { pause: [0, 0] },
  };
  const ride = new Ride(w);
  for (let k = 0; k < 900; k++) ride.step(1 / 30);
  assert.equal(ride.spin, 0);
  w.musicActivity = 1;
  for (let k = 0; k < 30 * 14; k++) ride.step(1 / 30);
  assert.equal(ride.speed, 3.49);
  assert.deepEqual(ride.stage(ride.age), [0, 0]);
  for (let k = 0; k < 30 * 10; k++) ride.step(1 / 30);
  assert.equal(ride.stage(ride.age)[0], 1);
  w.musicActivity = 0;
  const { spin } = ride;
  ride.step(1 / 30);
  assert.ok(ride.spin > spin);
  for (let k = 0; k < 30 * 4; k++) ride.step(1 / 30);
  assert.equal(ride.speed, 0);
  assert.deepEqual(ride.stage(ride.age), [0, 0]);
});

test('the label lifts cleanly and the full moon stays in frame through two cycles', () => {
  const camera = new PerspectiveCamera(39, 16 / 9, 0.1, 100);
  for (const sign of [-1, 1]) {
    const u = {};
    for (const name of ['cardAt', 'cardX', 'cardY', 'moon']) u[name] = { value: new Vector3() };
    for (const name of ['spring', 'platter', 'punch', 'opened']) u[name] = { value: new Vector4() };
    u.lamps = { value: 0 };
    const w = {
      meter: meter(), musicActivity: 1, design: new Float32Array(12).fill(sign),
      simulations: [], uniforms: u, time: 0, foresight: { pause: [0, 0], time: 0 },
      view(eye, at, fov) {
        camera.position.set(...eye);
        camera.lookAt(...at);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      },
    };
    const ride = new Ride(w, { value: new Vector4() }, () => {});
    const p = new Vector3(), previous = new Vector3();
    let rises = 0, up = false;
    for (let frame = 0; frame < 96 * 20; frame++) {
      w.time = w.foresight.time = frame / 20;
      ride.step(1 / 20);
      ride.show(1);
      const { y: sky, z: terrain } = u.platter.value;
      const x = u.cardX.value, y = u.cardY.value, center = u.cardAt.value;
      assert.ok(terrain <= sky);
      if (sky === 1 && !up) rises++;
      up = sky === 1;
      assert.ok(Math.abs(x.dot(y)) < 1e-8);
      assert.ok(Math.abs(y.length() - 1) < 1e-8);
      if (frame) assert.ok(previous.distanceTo(center) < 0.05);
      previous.copy(center);
      for (let i = 0; i < 8; i++) {
        const angle = Math.PI * i / 4, r = 1.26 + 0.16 * sky;
        p.copy(center).addScaledVector(x, r * Math.cos(angle)).addScaledVector(y, r * Math.sin(angle));
        assert.ok(p.y >= 0.614);
        p.project(camera);
        assert.ok(Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.97);
      }
    }
    assert.equal(rises, 2);
  }
});

test('a full pendulum wave precedes the story, and both strings of every bob retain length', () => {
  const design = new Float32Array(12);
  const wave = new Wave(design, false), tale = new Tale(design, false);
  const m = meter(), now = { push: new Float32Array(count), ranks: wave.ranks, wide: 1.4 };
  for (let i = 0; i < 30 * 50; i++) tale.perform(1 / 30, wave, m);
  assert.ok(tale.time < 3 && wave.reunions === 0);
  m.activity = 1;
  for (let i = 0; i < 30 * 90 && wave.reunions === 0; i++) {
    m.response.punch.fill(i % 15 === 0 ? 0.9 : 0);
    tale.perform(1 / 30, wave, m);
    wave.read(1, now);
    tale.read(1, now);
    assert.ok(tale.time < 3);
    tale.balls.forEach(({ at: [x, y, z] }, j) => {
      const [py, pz] = bough(x);
      const length = Math.hypot(armOf(wave.ranks[j] / (count - 1)), 0.135);
      for (const dx of [-0.135, 0.135]) {
        assert.ok(Math.abs(Math.hypot(dx, y - py, z - pz) - length) < 1e-8);
      }
    });
  }
  assert.ok(wave.reunions === 1);
  for (let i = 0; i < 60; i++) {
    m.response.punch.fill(i % 15 === 0 ? 0.9 : 0);
    tale.perform(1 / 30, wave, m);
  }
  assert.ok(tale.playing && tale.time > 3);
});

test('the trefoil bead slows uphill, accelerates downhill and crosses the closing seam without a jump', () => {
  const knot = new Knot();
  assert.equal(knot.stepWeight(0, 0.29, 1 / 30), 0);
  const speeds = [1, -1].map((sign) => {
    knot.build({ half: 3, open: 1, wire: 0, turn: (x, y, z) => [x, sign * y, sign * z] });
    knot.speed = 0.29;
    let phase = 0.999, prev;
    for (let k = 0; k < 30; k++) {
      const step = knot.stepWeight(phase, 0.29, 1 / 30);
      assert.ok(step > 0 && step < 0.001);
      if (prev) assert.ok(Math.abs(step - prev) < 0.0001);
      phase += step;
      prev = step;
    }
    assert.ok(phase > 1);
    return knot.speed;
  });
  assert.ok(speeds[0] < 0.2 && speeds[1] > 0.4);
});

test('a quiet zoetrope stays parked and its camera returns to the wide shot before any motor time skip', () => {
  const drive = new Drive(random(4), new Float32Array(16), false);
  const { angle } = drive;
  for (let i = 0; i < 30 * 15; i++) {
    drive.step(1 / 30, silence, false);
    assert.equal(drive.angle, angle);
    assert.equal(drive.flow, 0);
    assert.equal(drive.attention, 0);
  }
  for (let i = 0; i < 30 * 14; i++) drive.step(1 / 30, rhythm(i), false);
  assert.ok(drive.flow > 0 && drive.attention === 1);
  let skipped = false;
  for (let i = 0; i < 30 * 12; i++) {
    const { clock, attention } = drive;
    drive.step(1 / 30, silence, false);
    assert.ok(Math.abs(drive.attention - attention) < 1 / 60);
    if (drive.clock > clock + 0.1) {
      assert.equal(drive.attention, 0);
      skipped = true;
    }
  }
  assert.ok(skipped);
  assert.equal(drive.flow, 0);
});
