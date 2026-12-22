import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { readScene } from '../src/transport/art.js';
import { cells } from '../src/transport/light.js';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { scoreLines, cloud } from '../src/transport/phrase.js';
import { setting, stageSize } from '../src/transport/setting.js';
import { proposal, releaseInk, peel } from '../src/transport/release.js';
import { gestures, materials, movements, displacement, releases } from '../src/transport/materials.js';
import {
  massOf,
  movement,
  move,
  sceneAt,
  project,
  loadCue,
  tension,
  tensionAt,
  echoLine,
} from '../src/transport/inertia.js';
import { exchange, neighbours, bind, graze } from '../src/transport/links.js';
import { reaction, pressure } from '../src/transport/wake.js';
import { generator } from '../src/transport/nibs.js';
import { Exposure } from '../src/transport/exposure.js';
import { drawLine, pigments, palette } from '../src/transport/lightwriting.js';
import { engraving, divisions, pickupCue } from '../src/transport/groove.js';
import { refraction } from '../src/refraction.js';

installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const script = Float32Array.from({ length: 72 }, (_, i) => 0.47 * Math.cos(0.23 * i));
const sound = {
  script,
  voice: new Float32Array(8),
  memory: Float32Array.from({ length: 16 }, (_, i) => 0.6 * Math.sin(0.8 * i)),
  dt: 1 / 30,
  clock: 4.38,
  level: 0.61,
  air: 0.4,
  bass: 0.55,
  flash: 0.43,
  crossing: (x) => x,
};
const paint = { primary: '#7bdcff', secondary: '#ffe7c1', white: '#fff' };
const c = createCanvas(1280, 720).getContext('2d');
const stage = { ...stageSize(1280, 720, false), density: 1 };
const lamp = new Uint8Array(cells).fill(9);
lamp.set([160, 230, 251], (32 * 7 + 13) * 3);
const scene = (name, extra = {}) =>
  readScene({ type: 'midwinter-scene', from: name, to: name, phase: 1, light: lamp, shore: 0.63, ...extra });
function build(name, title = 'Cœur de mer', display = stage) {
  prepareType(title, true, Infinity);
  const [line] = scoreLines(title, display.length, display.compact);
  cloud(line);
  const take = { line, figure: 1, start: 12, enter: 0, exit: 0, wave: 0, amount: 1 };
  const frame = scene(name);
  const spot = { ...setting(frame, display, take, script), stage: display, line };
  return { spot, take, frame };
}

function centre(motion) {
  let total = 0,
    x = 0,
    y = 0;
  for (let i = 0; i < motion.mass.length; i++) {
    const w = motion.mass[i].mass + 0.42;
    x += w * motion.pose[i * 16 + 8];
    y += w * motion.pose[i * 16 + 9];
    total += w;
  }
  return [x / total, y / total];
}

test('all 65 combinations reach their own two body networks, response and coloured wake', () => {
  assert.deepEqual(Object.keys(gestures), Object.keys(materials));
  const combinations = Object.values(gestures).map(([a, b]) => a + ' ' + b);
  assert.equal(new Set(combinations).size, 65);
  for (const k of [0, 1, 2])
    assert.equal(new Set(Object.values(gestures).map((r) => r[k])).size, k === 2 ? 6 : 12);
  assert.equal(new Set(Object.values(displacement)).size, 6);
  assert.equal(new Set(Object.values(releases)).size, 6);
  assert.equal(movements.length, 55);
  const start = new Map(movements.map((n) => [n, generator(n).net.evaluations]));
  for (const [name, entry] of Object.entries(gestures)) {
    const { spot, take, frame } = build(name);
    const { height: em } = spot;
    const dots = take.line.dots.slice();
    assert.ok(pigments(spot, frame, sound).first.every(Number.isFinite));
    for (const out of [false, true]) {
      const m = movement(spot, frame, sound, take, out, name);
      assert.equal(m.pen, generator(entry[+out]));
      assert.equal(m.port, entry[3]);
      for (const t of [0, 0.05, 0.21, 0.43, 0.55, 0.73, 0.91, 0.995]) {
        take.enter = out ? 1 : t;
        take.exit = out ? t : 0;
        move(spot, m, sound, frame, take);
        const [x, y] = centre(m);
        for (const step of [neighbours, bind]) {
          step(m, em);
          const [u, v] = centre(m);
          assert.ok(Math.hypot(x - u, y - v) < 0.00018, name);
        }
        project(m, spot);
        if (out) {
          releaseInk(m, spot);
          project(m, spot);
          assert.equal(m.release.pen, generator(releases[entry[2]]));
          assert.ok(m.release.field.every(Number.isFinite));
        }
        assert.ok(m.pose.every(Number.isFinite));
        const light = graze(m, frame.light, stage, sound.dt);
        assert.ok(light.every(Number.isFinite));
        const lens = reaction(c, spot, m, paint, sound, take, 1);
        if (t === 0.55) {
          assert.equal(lens.length, 16);
          assert.ok(lens[3] > 0 && lens[11] > 0, name);
          assert.ok(take.pluck.signal.some((x) => x !== 0));
          assert.equal(m.response.pen, generator(entry[2]));
        }
        if (!t) assert.equal(lens, null);
      }
    }
    assert.deepEqual(take.line.dots, dots);
    const wire = tension()(0.4, 1 / 60, frame, sound.memory, false, true);
    engraving()(8, sound.memory, wire, 0.3, true, 1 / 60, frame);
  }
  for (const [name, before] of start) assert.ok(generator(name).net.evaluations > before, name);
});

test('the proposed ink and the light underneath it steer contrast without feeding back into placement', () => {
  const luma = ([r, g, b]) => 0.25 * r + 0.59 * g + 0.16 * b;
  const swatch = (name, color) => {
    const light = new Uint8Array(cells);
    for (let i = 0; i < cells; i += 3) light.set(color, i);
    return scene(name, { light });
  };
  for (const [name, rgb] of [
    ['hearth', [165, 23, 9]],
    ['railway', [168, 22, 10]],
    ['medusa', [22, 102, 210]],
  ]) {
    const { spot } = build(name);
    spot.source.rgb = rgb;
    const before = { ...spot };
    const frame = swatch(name, rgb);
    const [raw] = palette(spot, frame, sound);
    const { first } = pigments(spot, frame, sound);
    assert.ok(luma(first) > luma(raw) + 39, name);
    assert.ok(Math.max(...first) - Math.min(...first) > 36, name);
    assert.deepEqual({ ...spot, gesso: undefined }, { ...before, gesso: undefined });
    const gray = swatch(name, [156, 140, 160]);
    const steady = pigments({ ...before }, gray, sound);
    assert.ok(steady.rim > before.shade + 0.36);
    const change = pigments(spot, gray, sound);
    assert.ok(change.rim < steady.rim);
    assert.ok(change.rim > before.shade);
    for (let j = 0; j < 80; j++) pigments(spot, gray, sound);
    assert.ok(Math.abs(pigments(spot, gray, sound).rim - steady.rim) < 0.00006);
    assert.equal(spot.shade, before.shade);
    const unlit = scene(name, { light: null });
    assert.deepEqual(pigments(spot, unlit, sound).first, palette(spot, unlit, sound)[0]);
  }
});

test('weights and pivots come from the actual grains and words stop at a space', () => {
  const { take } = build('manta', 'iWi W.!');
  const marks = massOf(take.line);
  assert.deepEqual(
    marks.map((m) => m.word),
    [0, 0, 0, 1, 1, 1]
  );
  assert.ok(marks[1].mass > marks[0].mass && marks[3].mass > marks[4].mass);
  let j = 0;
  for (const mark of marks) {
    let x = 0,
      y = 0,
      n = 0;
    for (; j < mark.end; j += 4) {
      n++;
      x += take.line.dots[j];
      y += take.line.dots[j + 1];
    }
    assert.equal(x / n, mark.x);
    assert.equal(y / n, mark.y);
  }
  assert.equal(j, take.line.dots.length);
  assert.equal(massOf(take.line), marks);
});

test('the wipe at the word chooses a new exit without re-laying the title', () => {
  const veil = new Uint8Array(64 * 10);
  const { take, spot } = build('medusa');
  const f = scene('medusa', { to: 'railway', phase: 0.71, veil });
  assert.equal(sceneAt(spot, f), 'medusa');
  const plate = new Exposure(createCanvas(1, 1));
  take.enter = 0.45;
  const home = drawLine(c, take, stage, f, sound, plate);
  assert.equal(home.arrival.key, 'mantle');
  veil.fill(255);
  f.mix = 0.3;
  assert.equal(sceneAt(spot, f), 'railway');
  take.enter = 1;
  assert.equal(drawLine(c, take, stage, f, sound, plate), home);
  assert.equal(take.lens, null);
  assert.equal(take.pluck, null);
  take.exit = 0.54;
  assert.equal(drawLine(c, take, stage, f, sound, plate), home);
  assert.equal(home.departure.key, 'slipstream');
  assert.equal(home.arrival.key, 'mantle');
  assert.ok(take.lens[3] && take.lens[11]);
  take.reduced = true;
  drawLine(c, take, stage, f, sound, plate);
  assert.equal(take.lens, null);
  assert.equal(take.pluck, null);
});

test('interrupting a moving word keeps its prior, source and landing and clears both ripples', () => {
  const { take, frame } = build('koi', 'Éclipse');
  const plate = new Exposure(createCanvas(1, 1));
  take.enter = 0.48;
  const spot = drawLine(c, take, stage, frame, sound, plate);
  const { arrival } = spot;
  const lens = take.lens.slice();
  assert.ok(lens[3] > 0 && lens[11] > 0);
  take.cut = 1;
  for (const exit of [0, 0.32, 0.71, 0.94, 1]) {
    take.exit = exit;
    drawLine(c, take, stage, frame, { ...sound, dt: 0 }, plate);
    assert.equal(spot.arrival, arrival);
    assert.equal(spot.departure, undefined);
    if (exit === 0) assert.deepEqual(take.lens, lens);
  }
  assert.equal(take.lens, null);
  assert.equal(take.pluck, null);
});

test('a large hit affects the flight without re-rolling it or shifting the reading pose', () => {
  const { take, frame, spot } = build('koi', 'Between Tides');
  const fly = (stimulus) => {
    const m = movement(spot, frame, sound, take, false, 'koi');
    const current = { ...sound, memory: new Float32Array(16).fill(stimulus) };
    const pose = [];
    for (take.enter = 0.24; take.enter < 1; take.enter += 0.025) {
      move(spot, m, current, frame, take);
      exchange(m, spot.height);
      project(m, spot);
      const load = loadCue(m, spot.height, current.dt);
      assert.ok(load.cue.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.0001));
      pose.push(m.pose.slice());
    }
    return { pose, row: m.row, anchors: m.anchors };
  };
  const rest = fly(-0.72),
    loud = fly(0.84);
  assert.deepEqual(fly(-0.72), rest);
  assert.equal(rest.row, loud.row);
  assert.deepEqual(rest.anchors, loud.anchors);
  assert.notDeepEqual(rest.pose[7], loud.pose[7]);
  assert.deepEqual(rest.pose.at(-1), loud.pose.at(-1));
});

test('only the audible part of a gesture can lift the departing type', () => {
  for (const name of ['turntable', 'eclipse']) {
    const { take, frame, spot } = build(name, 'Spiral');
    take.enter = 1;
    const memory = new Float32Array(16);
    memory.fill(-1, 0, 12);
    const rest = { ...sound, memory };
    const loud = { ...sound, memory: new Float32Array(16).fill(0.8) };
    const m = movement(spot, frame, rest, take, true, name);
    const response = () =>
      Array.from(
        m.pose.filter((_, i) => i % 16 >= 14),
        Math.abs
      );
    const anchor = m.anchors.map((a) => a.delay);
    take.exit = 0.5;
    move(spot, m, rest, frame, take);
    assert.ok(response().every((v) => v === 0));
    move(spot, m, loud, frame, take);
    const v = response();
    assert.ok(v.every((d) => d <= 1) && v.some((d) => d > 0.01));
    assert.deepEqual(
      m.anchors.map((a) => a.delay),
      anchor
    );
    for (const end of [0, 1]) {
      take.exit = end;
      move(spot, m, loud, frame, take);
      assert.ok(response().every((d) => d === 0));
    }
  }
});

test('the delayed wave reaches both ends in real time and loses all energy after the tail', () => {
  const wire = new Float32Array(25 * 8);
  for (const fps of [30, 60, 120]) {
    const echo = echoLine();
    const trace = [];
    const pluck = { x: 0.5, row: 19, signal: new Float32Array(8).fill(0.7) };
    for (let i = 0; i < fps * 1.25; i++) {
      const signal = echo(wire, 1 / fps, i <= fps * 0.2 ? pluck : null);
      trace.push([tensionAt(signal, 0, 0), tensionAt(signal, 0.5, 0), tensionAt(signal, 1, 0)]);
    }
    const far = trace.findIndex((s) => s[0] > 0) / fps;
    const near = trace.findIndex((s) => s[1] > 0) / fps;
    assert.ok(Math.abs(near - 0.044) <= 1 / fps && Math.abs(far - 0.394) <= 1 / fps);
    assert.ok(trace.every(([l, , r]) => l === r));
    assert.deepEqual(trace.at(-1), [0, 0, 0]);
    assert.ok(trace[Math.floor(fps * 0.5)][0] > 0);
    assert.equal(echo(wire, 1 / fps, null), wire);
    assert.equal(echo(null), null);
  }
});

test('the string has a continuous seam and freezes on pause or reduced motion', () => {
  const frame = scene('railway');
  const a = tension(),
    b = tension();
  const regular = a(0, sound.dt, frame, sound.memory, false, true).slice();
  const wrapped = b(1 / 0.192, sound.dt, frame, sound.memory, false, true);
  assert.ok(regular.every((v, i) => Math.abs(v - wrapped[i]) < 1e-6));
  assert.deepEqual(a(1.6, sound.dt, frame, sound.memory, false, false), regular);
  assert.equal(a(1.7, sound.dt, frame, sound.memory, true, true), null);
  assert.equal(a.reset(), null);
  assert.notDeepEqual(a(1.8, sound.dt, frame, sound.memory, false, true), regular);
  assert.equal(tensionAt(null, 0.7, 0), 0);
  assert.equal(tensionAt(regular, 1, 1), regular[193]);
});

test('both pressure packets are bounded, transient and contain only optical measurements', () => {
  const lens = refraction();
  const payload = new Uint8Array(16).fill(255);
  payload.set(pressure(0.2, 0.25, 0.18, 0.7, 0.57, 0.17, 0, 0.47));
  const inputs = [
    null,
    {},
    Array(16).fill(1),
    new Uint8Array(17),
    new Uint8Array(22).subarray(4, 20),
    new Uint8Array(8),
    new Int8Array(16),
    new Float32Array(16),
  ];
  for (const data of inputs) assert.equal(lens.accept(data, 0), false);
  assert.equal(lens.accept(payload, 30), true);
  payload.fill(0);
  const vectors = Array.from({ length: 4 }, () => ({
    set(...values) {
      this.value = values;
    },
  }));
  function peek(t) {
    lens.read(...vectors, t);
    return vectors.map((v) => v.value);
  }
  const [a, b, d, e] = peek(60);
  assert.ok(Math.abs(a[1] - 0.75) < 0.003);
  assert.ok(a[3] < 0.0083 && d[3] <= 0.0083001);
  assert.ok(d[2] <= 0.460001 && e[2] <= 1);
  assert.equal(a[0], Math.fround(0.2));
  assert.ok(Math.abs(b[1] + 0.17) < 0.01);
  assert.equal(lens.accept([], 150), false);
  assert.ok(peek(180)[0][3] < a[3]);
  assert.equal(peek(265)[0][3], 0);
  assert.equal(peek(265)[2][3], 0);
  assert.equal(lens.accept(payload, 266), true);
  assert.equal(peek(267)[0][3], 0);
});

test('the wire remembers real strikes through a scene change, never fills a seek and clears on track changes', () => {
  const line = engraving();
  const wire = new Float32Array(25 * 8);
  const silent = new Float32Array(16).fill(-1);
  const tick = (x, memory = sound.memory, playing = true, id = 51) =>
    line(id, memory, wire, x, playing, 1 / 30);
  const active = (cuts) => cuts.filter(Boolean);
  assert.equal(tick(null), null);
  assert.equal(active(tick(0.12, null)).length, 0);
  assert.equal(active(tick(0.18, silent)).length, 0);
  const first = tick(0.2);
  assert.equal(first.length, divisions);
  const i = Math.floor(0.2 * divisions);
  const q = first[i].ink.slice(),
    r = first[i].response.slice();
  assert.equal(first[i].x, 0.2);
  assert.ok(q.every(Number.isFinite));
  assert.equal(active(tick(0.36, sound.memory, false)).length, 1);
  const second = tick(0.69);
  assert.equal(active(second).length, 2);
  wire.fill(0.89);
  tick(0.71, sound.memory, false);
  assert.deepEqual(second[i].response, r);
  const third = tick(0.71);
  assert.equal(active(third).length, 3);
  assert.deepEqual(third[i].ink, q);
  assert.notDeepEqual(third[i].response, r);
  assert.deepEqual(
    active(third).map((cut) => cut.x),
    [0.2, 0.69, 0.71]
  );
  assert.deepEqual(
    active(tick(0.33)).map((cut) => cut.x),
    [0.2, 0.33]
  );
  assert.deepEqual(
    active(tick(0.45, sound.memory, true, 32)).map((cut) => cut.x),
    [0.45]
  );
  assert.equal(line(32, sound.memory, null, 0.5, true, 1 / 30), null);
  assert.deepEqual(active(first), []);
  assert.deepEqual(
    active(tick(1)).map((cut) => cut.x),
    [1]
  );
  line.clear();
  assert.deepEqual(active(first), []);
});

test('a generated impression records bass and treble separately, even for the same hand', () => {
  const averages = [0, 2].map((band) => {
    const values = new Float32Array(8);
    const memory = new Float32Array(16).fill(-0.75, 0, 12);
    for (const j of [0, 4, 8]) memory[j + band] = 0.29;
    const sample = new Float32Array(8);
    for (let i = 0; i < 36; i++) {
      generator('stylus').run(memory, i, sample);
      for (let j = 0; j < 8; j++) values[j] += sample[j] / 36;
    }
    return values;
  });
  const [bass, treble] = averages;
  assert.ok(bass[0] > treble[0] + 0.53);
  assert.ok(treble[1] > bass[1] + 0.53);
  const wire = new Float32Array(25 * 8).fill(1.2);
  const cue = pickupCue(new Float32Array(16), bass, wire, 0.35);
  assert.deepEqual(cue.subarray(0, 8), bass);
  assert.ok(cue.subarray(8).every((v) => v === 1));
});

test('a Canvas lens moves the actual picture locally, never the caption, and expires on its own', () => {
  const lens = refraction(),
    w = 512,
    h = 320;
  const surface = createCanvas(w, h);
  const ctx = surface.getContext('2d');
  const packet = new Uint8Array(16);
  packet.set(pressure(0.37, 0.36, 0.22, 1, 0.69, 0.2, 0.16, 0.93));
  packet.set(pressure(0.68, 0.66, 0.19, 1, 0.77, -0.14, 0.55, 0.88), 8);
  assert.ok(lens.accept(packet, 0));
  const original = globalThis.document;
  try {
    globalThis.document = {
      createElement: (tag) => {
        assert.equal(tag, 'canvas');
        return createCanvas(1, 1);
      },
    };
    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, w, h);
    for (let x = 2; x < w; x += 5) {
      ctx.fillStyle = x % 2 ? '#ff6baa' : '#70efeb';
      ctx.fillRect(x, 0, 2, h);
    }
    const pixels = () => ctx.getImageData(0, 0, w, h);
    const before = pixels();
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    lens.paint(ctx, { x: 0.37, y: 0.64, width: 0.39, height: 0.43 }, 38);
    assert.equal(ctx.getTransform().a, 2);
    const after = pixels().data;
    let changed = 0;
    for (let k = 0; k < after.length; k += 4) {
      if (after[k] === before.data[k]) continue;
      const x = (k / 4) % w,
        y = Math.floor(k / (4 * w));
      assert.ok(
        x > 0.37 * w + 0.19 * w ||
          y > 0.36 * h + 0.215 * h ||
          x < 0.37 * w - 0.19 * w ||
          y < 0.36 * h - 0.215 * h
      );
      assert.ok(Math.hypot(x - 0.68 * w, y - 0.66 * h) < 88);
      changed++;
    }
    assert.ok(changed > 300);
    lens.paint(ctx, null, 256);
    assert.deepEqual(pixels().data, after);
    assert.ok(lens.accept(packet, 260));
    lens.paint(ctx, null, 299);
    const unmasked = pixels().data;
    assert.ok(unmasked.some((v, k) => k < 4 * w * 141 && v !== after[k]));
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
});

test('a wipe hands each old note to the next material where its own edge passes, with no seed or time jump', () => {
  const line = engraving();
  const wire = new Float32Array(25 * 8).fill(0.6);
  const frame = scene('medusa', { to: 'vitrail', phase: 0.5 });
  const draw = (x, sweep) => line(1, sound.memory, wire, x, true, 1 / 30, frame, sweep);
  draw(0.21, () => 0);
  const dots = draw(0.68, () => 0);
  const [a, b] = dots.filter(Boolean);
  const first = a.response.slice(),
    second = b.response.slice();
  const ink = a.ink.slice();
  draw(0.68, (k) => +(k < 0.4));
  assert.ok(a.facet > 0 && a.facet < 0.35);
  assert.equal(b.facet, 0);
  assert.notDeepEqual(a.response, first);
  assert.deepEqual(b.response, second);
  for (let i = 0; i < 50; i++) draw(0.68, (k) => +(k < 0.4));
  assert.ok(a.facet > 0.999);
  assert.equal(b.facet, 0);
  assert.equal(a.x, 0.21);
  assert.deepEqual(a.ink, ink);
  draw(0.68, () => 1);
  assert.ok(b.facet > 0 && b.facet < 0.35);
  assert.notDeepEqual(b.response, second);
});

test('a release reads the displacement of each stroke in its own local frame', () => {
  function sample(x, y, dx, dy, em = 50) {
    const pose = new Float32Array(32);
    pose[16] = x;
    pose[17] = y;
    pose[18] = 0.63;
    pose[24] = x + dx;
    pose[25] = y + dy;
    return proposal(
      {
        pose,
        mass: [{}, { mass: 0.33 }],
        anchors: [{}, { u: 0.4 }],
        hand: -1,
        heading: 0.22,
        cue: new Float32Array(16),
      },
      1,
      em,
      new Float32Array(16)
    );
  }
  const rest = sample(183, 612, 0, 0);
  const drag = sample(183, 612, 24, -9);
  assert.ok(rest[13] === 0 && rest[14] === 0);
  assert.equal(drag[13], Math.fround(Math.tanh(-24 / 110)));
  assert.equal(drag[14], Math.fround(Math.tanh(-9 / 110)));
  assert.deepEqual(drag, sample(903, 123, 24, -9));
  assert.deepEqual(drag, sample(800, 430, 48, -18, 100));
  assert.equal(drag[13], sample(0, 0, 24, 0)[13]);
  assert.equal(drag[14], sample(0, 0, 0, -9)[14]);
});

test('departures keep a letter-sized body while a moving edge releases its own grains', () => {
  for (const name of ['koi', 'medusa', 'eclipse', 'hearth', 'prism', 'garden']) {
    for (const title of ['g', 'Moonrise']) {
      const { spot, frame, take } = build(name, title);
      const m = movement(spot, frame, sound, take, true, name);
      const row = m.row;
      const grain = {},
        attr = new Float32Array(8);
      let early,
        mid = false,
        late;
      for (let i = 0; i <= 40; i++) {
        take.enter = 1;
        take.exit = i / 40;
        move(spot, m, sound, frame, take);
        neighbours(m, spot.height);
        bind(m, spot.height);
        project(m, spot);
        releaseInk(m, spot);
        project(m, spot);
        assert.equal(m.row, row);
        const {
          pose: z,
          release: { field: q },
        } = m;
        for (let k = 0; k < m.mass.length; k++) {
          const j = 16 * k;
          const area = z[j + 4] * z[j + 7] - z[j + 5] * z[j + 6];
          assert.ok(area > 0.88 && area < 1.13, name);
          assert.ok(Math.hypot(z[j + 8] - z[j], z[j + 9] - z[j + 1]) < 2.65 * spot.height);
          const a = 8 * k;
          const front = (distance) =>
            peel(grain, q, a, q[a] * distance, q[a + 1] * distance, 0, 0, 0.5, 0.5, attr, 0.5, z[j + 2]);
          if (!i) {
            early = front(0.28).transmission;
            assert.equal(z[j], z[j + 8]);
            assert.equal(z[j + 1], z[j + 9]);
            assert.equal(front(0.28).bond, 1);
          }
          if (front(0.28).bond < 0.1 && front(-0.28).bond > 0.9) mid = true;
          if (i === 40) late = front(-0.28).transmission;
        }
      }
      assert.equal(early, 1);
      assert.equal(mid, true);
      assert.equal(late, 0);
    }
  }
});
