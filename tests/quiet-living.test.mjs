import { test } from 'node:test';
import assert from 'node:assert/strict';
import { silence } from '../src/audio.js';
import { random } from '../src/random.js';
import { Spectrum } from '../src/radio/meter.js';
import { Voyage, tour, ballast } from '../src/radio/chamber-tale.js';
import { Tale as Bloom, flock, each } from '../src/radio/calyx-tale.js';
import { Tale as Pond } from '../src/radio/pond-tale.js';
import { school } from '../src/radio/encounters.js';
import { Tale as Ball } from '../src/radio/moonbell-tale.js';
import { studio } from '../src/radio/stage.js';
import { mycelium } from '../src/radio/mycelium.js';
import { beat } from '../tools/music.mjs';
import { nextPhase, freedAt, landed, round, wallAt } from '../src/radio/wonders/tessera-story.js';
import { models } from './load.mjs';

const dt = 1 / 30;
const quiet = { justBeat: false, pulse: 0, level: 0 };
const hit = { justBeat: true, pulse: 1, level: 0.8 };

test('motion and background noise cannot start a performance, and rests between notes do not stop one', () => {
  const meter = new Spectrum();
  function play(level, ticks) {
    // Picture motion and air accents are deliberately high even with zero input.
    const air = { spectrum: { ...silence, level }, level: 0.9, accent: { body: 0.8 } };
    for (let i = 0; i < ticks; i++) meter.step(dt, air);
    return meter.activity;
  }
  assert.equal(play(0.009, 90), 0);
  assert.ok(play(0.2, 1) > 0 && meter.activity < 0.5);
  assert.equal(play(0.009, 60), 1);
  assert.equal(play(0, 14), 1);
  assert.equal(play(0.45, 2), 1);
  assert.ok(play(0, 25) > 0.5 && meter.activity < 1);
  assert.equal(play(0, 120), 0);
  assert.equal(play(0.009, 40), 0);
  assert.equal(play(0.05, 34), 1);
});

test('Mycelium unfolds in silence and keeps the overhead turn for a sustained phrase', (t) => {
  const w = mycelium(models, 887812267);
  t.after(() => w.dispose());
  let first, last;
  for (let i = 0; i <= 44 * 30; i++) {
    w.music = i < 34 * 30 ? silence : beat(i / 30);
    w.animate(i / 30, 16 / 9);
    if (i === 23 * 30) first = w.hero().turn;
    if (i === 33 * 30) last = w.hero().turn;
    if (i >= 23 * 30 && i < 34 * 30) assert.ok(w.uniforms.ground_.value > 0.7);
  }
  assert.ok(Math.abs(first - last) < 0.05);
  assert.ok(Math.abs(w.hero().turn - last) > 0.25);
});

test('Nautilus opens in silence and finishes a step if playback stops mid-dive', () => {
  const v = new Voyage(false);
  const play = (seconds, sound) => {
    for (let k = 0; k < seconds * 30; k++) v.step(dt, !!sound && k % 15 === 0, false, sound);
  };
  play(180, 0);
  assert.equal(v.act, 'open');
  assert.equal(v.open, 40);
  assert.equal(v.near, 0);
  play(4.4, 1);
  assert.ok(v.room > 0 && v.room < 1);
  play(40, 0);
  assert.equal(v.goal, 1);
  assert.ok(Math.abs(v.room - 1) < 0.0001);
  let left = false;
  for (let k = 0; k < 55 * 30; k++) {
    v.step(dt, k % 15 === 0, false, 1);
    if (v.act === 'leave') {
      assert.equal(v.goal, tour);
      left = true;
    }
    if (v.again) break;
  }
  assert.ok(left && v.again);
  assert.equal(v.act, 'sea');
  assert.equal(v.room, 0);
  assert.deepEqual(v.now, v.last);
});

test('a full shell settles after it fills, and reduced motion keeps the whole coil in view', () => {
  const full = Math.PI / 0.94;
  const start = ballast(full);
  const settled = ballast(full + 0.45 / 0.47);
  assert.ok(start.waterline > 0.2 && settled.heave < start.heave);
  assert.ok(ballast(3 * full).heave > 0 && ballast(3 * full).waterline < 0);
  const v = new Voyage(true);
  for (let i = 0; i < 90 * 30; i++) {
    v.step(dt, i % 15 === 0, false, 1);
    assert.equal(v.near, 0);
  }
});

test('Garden keeps two foragers and a visitor at rest and still opens all five rings on cue', () => {
  const garden = new Bloom(false, 4);
  let most = 0;
  for (let k = 0; k < 100 * 30; k++) {
    garden.step(dt, false, false, undefined, 0);
    most = Math.max(most, garden.t.filter((v) => v > 0.01).length);
  }
  assert.equal(most, 3);
  assert.ok(garden.rounds > 0);
  let full = false;
  for (let k = 0; k < 70 * 30; k++) {
    const cue = garden.act === 'fly' && garden.age < 8;
    garden.step(dt, k % 15 === 0, cue, undefined, 1);
    if (garden.up === each && garden.t.slice(0, flock).every((v) => v > 0.99)) full = true;
  }
  assert.ok(full);
});

test('the koi can form the sign indefinitely and finish a leap if the sound cuts out', () => {
  const pose = new Float32Array(12);
  const pond = new Pond(random(709), pose, school(pose), false);
  const advance = (activity, k) =>
    pond.step(dt, { air: activity && k % 15 === 0 ? hit : quiet, pose, activity, rare: false });
  let sign = 0;
  for (let k = 0; k < 60 * 30; k++) {
    advance(0, k);
    sign = Math.max(sign, pond.sign);
    assert.ok(['meet', 'wheel'].includes(pond.act));
  }
  assert.equal(sign, 1);
  assert.equal(pond.level, 0);
  for (let k = 0; k < 45 * 30 && pond.act !== 'fly'; k++) advance(1, k);
  assert.equal(pond.act, 'fly');
  for (let k = 0; k < 65 * 30; k++) advance(0, k);
  assert.equal(pond.level, 1);
  assert.ok(['meet', 'wheel'].includes(pond.act));
  assert.ok(pond.now.every(Number.isFinite));
});

test('Moonbell holds the jellyfish in quiet water and settles the camera during a rest in the waltz', () => {
  const w = studio(models, 709, 'moonbell');
  const ball = new Ball(w, models, 709);
  for (let i = 0; i < 8 * 30; i++) ball.step(dt, quiet);
  assert.equal(ball.name, 'jelly');
  w.musicActivity = 1;
  for (let i = 0; i < 21 * 30 && ball.name !== 'waltz'; i++) ball.step(dt, i % 15 ? quiet : hit);
  assert.equal(ball.name, 'waltz');
  w.musicActivity = 0;
  for (let i = 0; i < 43 * 30; i++) ball.step(dt, quiet);
  const angle = ball.view[0];
  for (let i = 0; i < 5 * 30; i++) ball.step(dt, quiet);
  assert.equal(ball.name, 'waltz');
  assert.ok(Math.abs(ball.view[0] - angle) < 0.01);
  assert.ok(ball.pairs.every((p) => p.spin < 0.2));
  assert.ok(ball.now.every(Number.isFinite));
  w.musicActivity = 1;
  ball.step(dt, hit);
  assert.equal(ball.name, 'ball');
  ball.chart.dispose();
  w.atlas?.dispose();
});

test('Tessera reaches a finished tile and never runs backwards when the room falls quiet', () => {
  let phase = 8.8;
  for (let i = 0; i < 120 * 30; i++) phase = nextPhase(phase, dt, 0);
  assert.ok(phase > landed && phase < round);
  assert.equal(freedAt(phase), 0);
  assert.equal(wallAt(phase).open, 0);
  assert.equal(nextPhase(phase, dt, 0), phase);
  const late = round - 0.1;
  assert.equal(nextPhase(late, dt, 0), late);
  assert.ok(nextPhase(phase, 0.5, 1) > round);
});
