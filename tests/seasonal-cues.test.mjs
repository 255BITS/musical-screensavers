import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { models } from './load.mjs';
import { beat } from '../tools/music.mjs';
import { calendar, newYearShow } from '../src/holidays/calendar.js';
import { calendarCanvas } from '../src/holidays/canvas.js';
import { paperSleigh } from '../src/holidays/paper-sleigh.js';
import { scissors } from '../src/holidays/cutouts.js';
import { midnight } from '../src/holidays/midnight.js';
import { courtship } from '../src/holidays/courtship.js';
import { equinox } from '../src/holidays/equinox.js';
import { year } from '../src/holidays/equinox-year.js';
import { woodchuck } from '../src/holidays/woodchuck.js';
import { musicbox } from '../src/holidays/musicbox.js';
import { wind } from '../src/holidays/winding.js';
import { hearth } from '../src/hearth.js';
import { illumination } from '../src/illumination.js';
import { railway } from '../src/railway.js';
import { wishes } from '../src/wishes.js';
import { winterVerse } from '../src/verses.js';

process.env.TZ = 'America/Denver';
globalThis.MIDWINTER_QA = true;
globalThis.window = {};
globalThis.document = { createElement: () => createCanvas(1, 1) };
globalThis.Path2D = Path2D;
globalThis.innerWidth = 320;
globalThis.innerHeight = 180;
globalThis.devicePixelRatio = 1;
globalThis.matchMedia = () => ({ matches: false });

// Set the civil clock independently of simulation time, just as in the
// theater. These tests exercise the fixed-step scenes with no renderer.
function visit(make, date = new Date(2026, 11, 12), music = null) {
  window.testMusic = music;
  const w = make(models, 709, true, calendar(date));
  w.date = date;
  w.take.begin(0);
  w.begin?.(0, 40);
  w.animate(0, 16 / 9);
  return w;
}

function first(w, match) {
  let found;
  w.scene.traverse((o) => {
    if (!found && match(o)) found = o;
  });
  assert.ok(found);
  return found;
}

test('an offscreen January warmup is discarded on wake and never replays', () => {
  const show = newYearShow(2027);
  const january = (seconds) => new Date(2027, 0, 1, 0, 0, seconds);
  assert.equal(show(new Date(2026, 11, 31, 23, 59, 59), 0), null);
  assert.equal(show(january(0), 0), 0);
  assert.equal(show(january(19), 0.1), null);
  assert.equal(show(january(20), 20), null);
  assert.equal(show(january(0), 99), null);
  assert.equal(newYearShow(2027)(january(5), 0), null);
  assert.equal(newYearShow(2027)(january(4), 7.8), 0);
  assert.equal(newYearShow(2027)(new Date(2028, 0, 1), 0), null);
});

test('the skyline stays grounded between dates and counts only the last local minute', () => {
  const w = visit(midnight, new Date(2026, 11, 28, 16), beat);
  const still = () => {
    assert.equal(w.uniforms.face.value.x, 0);
    assert.ok(w.uniforms.burstAt.value.every((f) => f.w === 0));
  };
  w.animate(3, 16 / 9);
  assert.equal(w.titleState.words, '4 days until New Year');
  for (const t of [10, 19, 28, 44]) {
    w.animate(t, 16 / 9);
    assert.equal(w.titleState.fade, 0);
    assert.equal(w.countdown, null);
    still();
  }
  for (const [t, second, count] of [[45, -1, null], [46, 0, 60], [47, 53, 7], [48, 59, 1]]) {
    w.date = new Date(2026, 11, 31, 23, 59, second);
    w.holiday = calendar(w.date);
    w.animate(t, 16 / 9);
    assert.equal(w.countdown, count);
    if (count) assert.equal(w.titleState.words, 'Midnight in ' + count + (count === 1 ? ' second' : ' seconds'));
    else assert.equal(w.titleState.words, '1 day until New Year');
    still();
  }
  w.dispose?.();
});

test('year-change fireworks leave the quay and clock tower in place and end once', () => {
  const w = visit(midnight, new Date(2027, 0, 1));
  const block = first(w, (o) => o.material?.uniforms?.page).parent;
  const clock = w.hero().at;
  const pose = () => {
    block.updateWorldMatrix(true, false);
    return block.matrixWorld.toArray();
  };
  const start = pose();
  for (const t of [3, 8, 15, 26, 57, 80]) {
    w.date = new Date(2027, 0, 1, 0, 0, t);
    w.animate(t, 16 / 9);
    assert.deepEqual(pose(), start);
    assert.equal(w.titleState.words, 'Happy New Year');
    assert.equal(w.countdown, null);
    if (t === 3) assert.ok(w.uniforms.burstAt.value.some((f) => f.w > 0));
    if (t === 15) assert.equal(w.uniforms.face.value.x, 12);
    if (t >= 26) {
      assert.equal(w.uniforms.face.value.x, 0);
      assert.ok(w.uniforms.burstAt.value.every((f) => f.w === 0));
      assert.deepEqual(w.hero().at, clock);
    }
  }
  w.dispose?.();
});

test('a wake or a fresh launch at noon on January 1 never sets off fireworks', () => {
  const noon = new Date(2027, 0, 1, 12);
  for (const date of [new Date(2027, 0, 1), noon]) {
    const w = visit(midnight, date, beat);
    w.animate(3, 16 / 9);
    const shells = first(w, (o) => o.material?.uniforms?.shell).material.uniforms.shell.value;
    assert.equal(shells.some((p) => p.w >= 0), date !== noon);
    w.date = noon;
    for (const t of [4, 19, 40]) {
      w.animate(t, 16 / 9);
      assert.ok(w.uniforms.burstAt.value.every((f) => f.w === 0));
      assert.ok(shells.every((p) => p.w < 0));
      assert.equal(w.uniforms.face.value.x, 0);
    }
    w.dispose?.();
  }
});

test('Canvas follows local midnight, including a skipped minute and a late start', (t) => {
  const at = (seconds) => +new Date(2027, 0, 1, 0, 0, seconds);
  t.mock.timers.enable({ apis: ['Date'], now: at(-61) });
  window.testMusic = null;
  const draw = calendarCanvas(createCanvas(320, 180), models, 709);
  for (const [tick, seconds, countdown] of [[0, -61, null], [1, -60, 60], [2, -1, 1], [3, 0, null], [7, 4, null]]) {
    t.mock.timers.setTime(at(seconds));
    const state = draw.draw(tick);
    assert.equal(state.countdown, countdown);
    if (seconds >= 0) assert.deepEqual(state.title, { heading: 'Happy', script: 'New Year' });
  }
  t.mock.timers.setTime(at(12 * 3600));
  const late = calendarCanvas(createCanvas(320, 180), models, 709);
  for (const tick of [0, 4, 22]) {
    const state = late.draw(tick);
    assert.equal(state.edition, 'midnight-day-2027');
    assert.equal(state.countdown, null);
  }
});

test('the paper sleigh returns only on a new accent after the lake clears', () => {
  const sleigh = paperSleigh();
  const c = createCanvas(720, 300).getContext('2d');
  c.translate(360, 130);
  const pad = scissors(c);
  const visible = (at, fresh = false) => {
    const air = { swell: 0, accent: { fresh } };
    c.clearRect(-360, -130, 720, 300);
    sleigh.step(at, air);
    sleigh.team(pad, at, air, true);
    return c.getImageData(0, 0, 720, 300).data.some((v) => v > 0);
  };
  sleigh.begin(0);
  assert.equal(visible(2), true);
  assert.equal(visible(45), false);
  assert.equal(visible(50), false);
  assert.equal(visible(51, true), true);
});

test('the tree holds in silence and the miniature deer join on music', () => {
  const w = visit(illumination);
  const leaf = first(w, (o) => o.material?.uniforms?.leaf).material.uniforms.leaf.value;
  w.animate(28, 16 / 9);
  assert.ok(leaf[0].w > 0);
  assert.ok(leaf.slice(1).every((v) => v.w === 0));
  window.testMusic = beat;
  w.animate(31, 16 / 9);
  assert.ok(leaf.slice(1).some((v) => v.w > 0));
  w.dispose?.();
});

test('the hearth waits for a cue and steam stops at the waterline', () => {
  const w = visit(hearth);
  const steam = first(w, (o) => o.material?.uniforms?.plumeTint);
  for (const t of [4, 8, 12, 26, 40]) {
    w.animate(t, 16 / 9);
    assert.equal(w.dreamState.depth, 0);
    assert.equal(w.dreamState.out, 0);
    assert.equal(steam.visible, true);
  }
  w.take.begin(40);
  w.begin(40, 40);
  window.testMusic = beat;
  w.animate(43, 16 / 9);
  assert.equal(w.dreamState.out, 0);
  w.animate(52, 16 / 9);
  assert.equal(w.dreamState.depth, 1);
  assert.ok(w.dreamState.out > 0);
  assert.equal(steam.visible, false);
  w.animate(78, 16 / 9);
  assert.equal(w.dreamState.depth, 0);
  assert.equal(steam.visible, true);
  w.dispose?.();
});

test('the shadow waits for a beat before its flower blooms, without a close-up', () => {
  const w = visit(woodchuck, new Date(2027, 1, 2));
  const plant = first(w, (o) => o.material?.uniforms?.plant).material.uniforms.plant.value;
  for (const t of [10, 16, 22, 28, 44]) {
    w.animate(t, 16 / 9);
    assert.equal(plant.x, 0);
    assert.ok(w.camera.position.z > 6);
    assert.equal(w.titleState.fade, 0);
  }
  window.testMusic = beat;
  w.animate(52, 16 / 9);
  assert.equal(plant.y, 1);
  w.animate(62, 16 / 9);
  assert.ok(w.camera.position.z > 6);
  w.dispose?.();
});

test('the pair of courting swans are alone until music calls the cygnets', () => {
  const w = visit(courtship, new Date(2027, 1, 14));
  const birds = first(w, (o) => o.material?.uniforms?.birds).material.uniforms.birds.value;
  w.animate(29, 16 / 9);
  assert.ok(birds[1].z > 0.99);
  assert.ok(birds.slice(2).every((bird) => bird.z === 0));
  assert.equal(w.titleState.fade, 0);
  window.testMusic = beat;
  w.animate(36, 16 / 9);
  assert.ok(birds[2].z > 0);
  w.dispose?.();
});

test('the carousel holds one rider inside the globe until music winds it up', () => {
  const w = visit(musicbox, new Date(2026, 11, 25));
  const herd = first(w, (o) => o.geometry?.attributes?.coat);
  for (const t of [3, 12, 28, 44]) {
    w.animate(t, 16 / 9);
    assert.equal(herd.count, 1);
    assert.ok(w.camera.position.z > 39);
  }
  window.testMusic = beat;
  w.animate(50, 16 / 9);
  assert.ok(herd.count > 1);
  w.animate(74, 16 / 9);
  assert.ok(w.camera.position.z < 20);
  window.testMusic = null;
  w.animate(114, 16 / 9);
  assert.ok(w.camera.position.z > 39);
  assert.equal(herd.count, 1);
  w.dispose?.();
});

test('a short sound cannot send the carousel through the glass', () => {
  const tick = (age, level, fresh, ready) =>
    wind(age, 0.1, { level, accent: { fresh } }, 2, 10, ready);
  let age = tick(0, 1, true);
  assert.equal(age, 0.1);
  assert.equal(tick(age, 0, false), 0);
  for (let i = 0; i < 30; i++) age = tick(age, 1, false);
  assert.equal(age, 2);
  assert.equal(tick(age, 1, true, false), 2);
  assert.ok(tick(age, 1, true) > 2);
});

test('the mill still turns the seasons in silence, reserving the full wheel for music', () => {
  for (const music of [false, true]) {
    const w = { uniforms: {} };
    const mill = year(w, null, { special: true, forced: false });
    const seasons = new Set();
    let wheel = false;
    for (let i = 0; i < 30 * 200; i++) {
      mill.step(1 / 30, { level: Number(music), accent: { fresh: music && i % 15 === 0 } });
      mill.follow(0, 0, -i / 30, 16 / 9);
      seasons.add(mill.season);
      wheel ||= mill.wheel;
    }
    assert.equal(seasons.size, 4);
    assert.equal(wheel, music);
  }
});

test('a quiet lake gets one pass, with another flight waiting for an accent', () => {
  const w = visit(wishes);
  const lap = first(w, (o) => o.material?.uniforms?.lap).material.uniforms.lap.value;
  w.animate(58, 16 / 9);
  assert.equal(lap.w, 0);
  window.testMusic = beat;
  for (let i = 1; i < 61; i++) w.animate(58 + i / 30, 16 / 9);
  assert.equal(lap.w, 1);
  assert.ok(lap.x < 6);
  w.dispose?.();
});

test('both winter inscriptions retain the handwriting cue and leave time for the scene', () => {
  for (const name of ['wishes', 'railway']) {
    const verse = winterVerse(name);
    const hand = new Float32Array(12);
    const { opensAt, endsAt, writingAt } = verse.read(0, 0, 31, hand);
    assert.ok(opensAt > 14);
    assert.ok(endsAt - opensAt < 8);
    assert.ok(writingAt > opensAt && writingAt < endsAt);
    assert.equal(verse.read(30, 30, 31, hand).cover, 0);
  }
});

test('the sign, lanterns and clouds hold their place on a second draw at the same time', () => {
  for (const [make, date] of [
    [woodchuck, new Date(2027, 1, 2)],
    [courtship, new Date(2027, 1, 14)],
    [equinox, new Date(2027, 2, 20)],
  ]) {
    const w = visit(make, date, beat);
    const draw = (t) => {
      w.animate(t, 16 / 9);
      return [
        w.letterBox.toArray(),
        w.uniforms.letters?.value.toArray(),
        w.uniforms.wording?.value,
        w.camera.position.toArray(),
        w.camera.quaternion.toArray(),
      ];
    };
    for (const t of [w.titleState.writingAt, 4]) assert.deepEqual(draw(t), draw(t));
    w.dispose?.();
  }
});

test('the riverside view stays quiet and the globe camera turns smoothly through the pane', () => {
  for (const [make, date, music, limit] of [
    [railway, new Date(2026, 11, 12), null, 45],
    [musicbox, new Date(2026, 11, 25), beat, 135],
  ]) {
    const w = visit(make, date, music);
    const before = w.camera.quaternion.clone();
    let total = 0;
    for (let i = 1; i <= 45 * 15; i++) {
      w.animate(i / 15, 16 / 9);
      const turn = (before.angleTo(w.camera.quaternion) * 180) / Math.PI;
      assert.ok(turn < 3.5, 'camera jumped at ' + i / 15);
      total += turn;
      before.copy(w.camera.quaternion);
    }
    assert.ok(total < limit, 'camera turned ' + total + ' degrees');
    w.dispose?.();
  }
});
