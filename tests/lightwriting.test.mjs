import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { readScene, sceneFeed } from '../src/transport/art.js';
import { PerspectiveCamera, Vector3 } from 'three';
import { sceneLight, shore } from '../src/transport/cue.js';
import {
  edgeInputs,
  exposureAt,
  cells,
  daylight,
  aperture,
  incident,
  meter,
} from '../src/transport/light.js';
import { passage } from '../src/transport/flight.js';
import { Exposure } from '../src/transport/exposure.js';
import { generator, lanes, nibs, vertices, phrasing } from '../src/transport/nibs.js';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { performanceForTitle, scoreLines } from '../src/transport/phrase.js';
import { drawLine } from '../src/transport/lightwriting.js';
import { holidayInk, letteringDust, scriptFor } from '../src/holiday-ink.js';
import { materials, pens, trails, cardPens } from '../src/transport/materials.js';
import { quills } from '../src/transport/quills.js';
import { quillSource } from '../tools/quills.mjs';
import { framing } from '../src/greetings.js';
import { deckSize, overlaps, stageSize, setting, followSource } from '../src/transport/setting.js';
import catalog from '../src/transitions/scenes.json' with { type: 'json' };

installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const script = new Float32Array(72);
const memory = Float32Array.from({ length: 16 }, (_, i) => Math.cos(i * 0.67));
const voice = new Float32Array(8);
const sound = {
  script,
  voice,
  memory,
  clock: 3,
  dt: 1 / 30,
  bass: 0.45,
  air: 0.21,
  flash: 0.64,
  level: 0.4,
  crossing: (x) => x,
};
const msg = (name) => ({ type: 'midwinter-scene', from: name, to: name, phase: 1 });
const stage = { ...stageSize(1280, 720, false), density: 1 };
const title = 'Blue Hour';

function lamps(x = 25, y = 5) {
  const samples = new Uint8Array(cells).fill(7);
  samples.set([255, 233, 120], (32 * y + x) * 3);
  return samples;
}

function takeFor(name = title) {
  const performer = performanceForTitle();
  const s = { title: name, playing: true, serial: 1 };
  prepareType(name, true, Infinity);
  let take;
  for (let i = 0; i < 150; i++) {
    take = performer.step(1 / 30, s, script, sound, stage.length, false, false);
    if (take?.enter === 1) return take;
  }
  throw Error('No entrance for ' + name);
}

test('the player and viewer decode every trained writing generator identically', () => {
  assert.deepEqual(new Set(Object.keys(materials)), new Set(Object.keys(catalog)));
  assert.equal(trails.length, 10);
  assert.deepEqual(Object.keys(quills), pens);
  assert.equal(quillSource(), readFileSync('src/transport/quills.js', 'utf8'));
  for (const name of pens) {
    const {
      condition_scale: scale,
      reference,
      condition,
    } = JSON.parse(readFileSync('models/' + name + '.json'));
    const pen = generator(name);
    const result = new Float32Array(8);
    assert.deepEqual(Buffer.from(quills[name][1], 'base64'), readFileSync('models/' + name + '.pgn'));
    assert.equal(pen.scale, scale);
    for (const [index, ref] of Object.entries(reference)) {
      pen.run(
        condition.map((x) => x / scale),
        Number(index),
        result
      );
      for (let i = 0; i < 8; i++)
        assert.ok(Math.abs(result[i] - Math.min(1, Math.max(-1, ref[i]))) < 0.00003, name);
    }
  }
});

test('Canvas and bottom-up WebGL readings agree and retain the energy of bright pinpoints', () => {
  const top = new Uint8Array(128 * 72 * 4),
    bottom = new Uint8Array(top.length);
  for (let i = 0; i < top.length; i += 4) top[i + 1] = 51;
  top[0] = 255;
  for (let j = 0; j < 72; j++) bottom.set(top.subarray(512 * j, 512 * (j + 1)), 512 * (71 - j));
  const readings = meter(top);
  assert.deepEqual(readings, meter(bottom, true));
  assert.deepEqual([...readings.slice(0, 6)], [64, 51, 0, 0, 51, 0]);
  for (const rgb of [lamps(), new Uint8Array(cells), new Uint8Array(cells).fill(255), readings]) {
    const light = daylight(rgb);
    for (const u of [0, 0.5, 1]) {
      const cell = aperture(light, u, u, 0.21, 0.08, 1.777);
      for (const x of [...incident(light, u, u), ...cell.values]) assert.ok(x >= -1 && x <= 1);
    }
  }
});

test('meter never blocks a cue or attaches a late sample to the wrong world', async () => {
  const meter = sceneLight();
  const old = lamps(2),
    current = lamps(20);
  let release;
  let reads = 0;
  function begin() {
    reads++;
    return new Promise((ready) => {
      release = ready;
    });
  }
  assert.equal(meter(begin, 5, 'keys', 1), null);
  assert.equal(meter(begin, 5.44, 'keys', 1), null);
  assert.equal(meter(begin, 5.51, 'dunes', 0.76), null);
  assert.equal(reads, 1);
  release(old);
  await Promise.resolve();
  assert.equal(
    meter(() => current, 5.62, 'dunes', 0.91),
    current
  );
  assert.equal(meter(begin, 5.72, 'dunes', 1), null);
  assert.equal(meter(begin, 6.2, 'manta', 0.2), null);
  assert.equal(
    meter(
      () => {
        throw Error('surface lost');
      },
      6.3,
      'manta',
      1
    ),
    null
  );
  assert.equal(
    meter(() => current, 0, 'manta', 1),
    current
  );
});

test('only bounded local meter, music and geometry arrays enter the host', () => {
  for (const bad of [null, {}, 'Red Heat', new Float32Array(16), new Uint8Array(51)]) {
    const frame = readScene({ ...msg('keys'), light: bad, memory: bad, caption: bad, veil: bad });
    assert.equal(frame.veil, null);
    assert.equal(frame.light, null);
    assert.equal(frame.memory, null);
    assert.equal(frame.caption, null);
  }
  const feed = sceneFeed(),
    light = lamps();
  feed.scene({ ...msg('keys'), light, memory: new Int8Array(16), caption: Uint8Array.of(134, 63, 76, 98) });
  const first = feed.sample();
  assert.equal(first.light.rgb, light);
  assert.equal(first.caption[1], 63 / 255);
  feed.scene(msg('keys'));
  assert.equal(feed.sample().light, first.light);
  feed.scene(msg('manta'));
  assert.equal(feed.sample().light, null);
});

test('every trail comes from the measured light and meets the exact letter at both limits', () => {
  const take = takeFor();
  const frame = readScene({ ...msg('medusa'), light: lamps() });
  const spot = setting(frame, stage, take, script);
  assert.ok(spot.source.x > 0.78 && spot.source.y < 0.32);
  const names = new Set();
  for (const name of trails) {
    const path = passage(spot, stage, memory, false, name);
    assert.equal(path.ribbon.length, 25 * lanes * 8);
    assert.ok(path.ribbon.every((x) => Number.isFinite(x) && Math.abs(x) <= 1));
    for (let k = 0; k < lanes; k++) {
      const sample = (t) => path(t, k, spot.source, 42, 92, 2.61, 0.51, 0.25);
      const start = sample(0);
      assert.equal(start.x, spot.source.x * 1280);
      assert.equal(start.y, spot.source.y * 720);
      const end = sample(1);
      assert.ok(Math.hypot(end.x - 42, end.y - 92) < 1e-8);
      const { x, y } = sample(0.473);
      names.add(x.toFixed(3) + ' ' + y.toFixed(3));
      const after = sample(0.473001);
      assert.ok(Math.hypot(x - after.x, y - after.y) < 0.01);
    }
    assert.notDeepEqual(
      path.ribbon,
      passage(
        spot,
        stage,
        memory.map((x) => -x),
        false,
        name
      ).ribbon
    );
    assert.notDeepEqual(path.ribbon, passage(spot, stage, memory, true, name).ribbon);
  }
  assert.equal(names.size, lanes * trails.length);
});

test('across the gallery, landing sites protect the controls and leave room for an incoming card', () => {
  const lines = scoreLines('Down by the Sea', stage.length, false);
  const take = { start: 8, figure: 2, line: lines[0] };
  for (const name of Object.keys(catalog)) {
    const frame = readScene({ ...msg(name), light: lamps() });
    if (materials[name][2] === 'card') frame.caption = [0.745, 0.435, 0.416, 0.5];
    const spot = setting(frame, stage, take, script);
    assert.equal(spot.start, materials[name][0]);
    assert.ok(spot.cx - spot.width * 0.5 >= 0 && spot.cx + spot.width * 0.5 <= stage.width);
    assert.ok(spot.cy - spot.height >= 0 && spot.cy + spot.height <= stage.height - 132);
    assert.equal(overlaps(frame.caption, spot.x, spot.y, spot.span, spot.ratio), 0, name);
    const {
      cx,
      cy,
      source: { x, y },
    } = spot;
    const other = readScene({ ...msg('hearth'), light: lamps(1, 9) });
    for (let i = 0; i < 120; i++) followSource(spot, other, 1 / 30);
    assert.equal(spot.cx, cx);
    assert.equal(spot.cy, cy);
    assert.ok(Math.hypot(spot.source.x - x, spot.source.y - y) < 0.12);
  }
});

test('portrait holiday cards make room for the real deck, a long lyric and the crest', () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [540, 550],
    [800, 900],
    [1200, 1440],
    [720, 1280],
  ]) {
    const { compact, inset, scale } = deckSize(w, h);
    const viewport = stageSize(w / scale, h / scale, compact);
    const { x, y, width, height } = framing(w / h, -1, inset);
    assert.ok(y - 0.47 * height > inset);
    const frame = readScene({ ...msg('woodchuck'), light: lamps() });
    frame.caption = [x, 1 - y, width, height];
    for (const line of scoreLines('Everything Is Changing All at Once', viewport.length, compact)) {
      const spot = setting(frame, viewport, { start: 3, figure: 1, line }, script);
      assert.ok(spot.cy + spot.height < (1 - inset) * viewport.height, w);
      assert.equal(overlaps(frame.caption, spot.x, spot.y, spot.span, spot.ratio), 0, w);
    }
  }
});

test('a full crossing leaves one title in place and lets the next material carry its exit', () => {
  const c = createCanvas(1280, 720).getContext('2d');
  const plate = new Exposure(createCanvas(1, 1));
  const take = takeFor();
  const frame = readScene({ ...msg('medusa'), light: lamps() });
  const spot = drawLine(c, take, stage, frame, sound, plate);
  const first = spot.contour.samples.slice();
  assert.ok(spot.tips.length > 1);
  assert.equal(spot.start, 'anemone');
  const dots = take.line.dots.slice();
  const change = readScene({ ...msg('medusa'), to: 'railway', phase: 0.78, light: lamps(1, 7) });
  const other = drawLine(
    c,
    take,
    stage,
    change,
    { ...sound, clock: 3.1, memory: memory.map((v) => -v) },
    plate,
    spot
  );
  assert.equal(spot, other);
  assert.notDeepEqual(spot.contour.samples, first);
  assert.ok(spot.contour.samples.every(Number.isFinite));
  assert.deepEqual(take.line.dots, dots);
  take.exit = 0.64;
  drawLine(c, take, stage, change, sound, plate, spot);
  assert.equal(spot.finish, 'argent');
  assert.notDeepEqual(spot.release.ribbon, spot.gather.ribbon);
});

test('a scene changing at the top of the screen reaches the name before the lower controls', () => {
  const veil = Uint8Array.from({ length: 640 }, (_, i) => (i < 256 ? 255 : 0));
  assert.equal(exposureAt(veil, 0, 0), 1);
  assert.equal(exposureAt(veil, 1, 1), 0);
  assert.ok(Math.abs(exposureAt(veil, 0.5, 0.4) - 0.5) < 1e-6);
  const cue = edgeInputs(veil, 0.3, 0.4, 0.41);
  assert.ok(cue[6] < -0.98);
  assert.equal(cue[5], 0);
  assert.equal(cue[8], 1);
  assert.ok(cue.every((x) => Math.abs(x) <= 1));
  const paper = createCanvas(1280, 720).getContext('2d');
  function draw(field) {
    const plate = new Exposure(createCanvas(1, 1));
    const take = takeFor();
    const frame = readScene({
      ...msg('medusa'),
      to: 'railway',
      phase: 0.5,
      veil: field,
      reveal: new Uint8Array(128),
    });
    const layout = setting(readScene(msg('medusa')), stage, take, script);
    const spot = (take.spot = { ...layout, line: take.line, stage, cy: 144, y: 0.2, pens: nibs(take.line) });
    spot.gather = passage(spot, stage, memory, false, spot.start);
    drawLine(paper, take, stage, frame, sound, plate);
    assert.ok(spot.ornaments.has('cinders'));
    return spot.contour;
  }
  const bright = draw(veil),
    dark = draw(new Uint8Array(640));
  assert.ok(bright.cover.every((x) => x > 0.85));
  assert.ok(dark.cover.every((x) => x < 0.15));
  assert.notDeepEqual(bright.samples, dark.samples);
  assert.notDeepEqual(bright.edge, dark.edge);
});

test('the waterline follows the camera and the painted horizon when the lens changes', () => {
  for (const [x, y, fov] of [
    [0, 0.52, 46],
    [0.25, 0.9, 40],
    [-0.28, 0.43, 78],
  ]) {
    const camera = new PerspectiveCamera(fov, 1.72, 0.01, 200);
    camera.lookAt(x, y, -6);
    camera.updateMatrixWorld();
    for (const world of ['polar', 'mirage', 'murmuration']) {
      const height = shore(world, camera);
      const ray = new Vector3(0, 1 - 2 * height, 0.5).unproject(camera);
      assert.ok(Math.abs(ray.y / Math.abs(ray.z) + (world === 'murmuration' ? 0.186 : 0)) < 1e-6);
    }
  }
  assert.equal(shore('koi'), 0);
  assert.equal(shore('pulsar'), null);
  assert.equal(readScene({ ...msg('mirage'), shore: Infinity }).shore, null);
  assert.equal(readScene({ ...msg('mirage'), shore: 9 }).shore, 1);
});

test('a title left high by a wave reflects on the water and leaves the sky clear', () => {
  const c = createCanvas(1280, 720).getContext('2d');
  const plate = new Exposure(createCanvas(1, 1));
  const take = takeFor('Starlight');
  const frame = readScene({ ...msg('mirage'), shore: 0.57 });
  const spot = (take.spot = {
    ...setting(frame, stage, take, script),
    line: take.line,
    stage,
    y: 0.2,
    cy: 144,
    pens: nibs(take.line),
  });
  spot.gather = passage(spot, stage, memory, false, spot.start);
  // Filaments and falling drops are free to cross the sky. Only the
  // reflected strips copied from the exposure belong below the waterline.
  const strips = [];
  const draw = c.drawImage.bind(c);
  c.drawImage = (surface, ...box) => {
    if (surface === plate.surface && box.length === 8 && box[3] < 8) strips.push(box[5]);
    draw(surface, ...box);
  };
  const sample = (y, n) => c.getImageData(0, y, 1280, n).data.some((k, i) => i % 4 === 3 && k > 5);
  drawLine(c, take, stage, frame, sound, plate);
  assert.ok(sample(90, 110));
  assert.ok(strips.length > 18 && strips.every((y) => y > 0.57 * 720 && y < 578));
  assert.ok(sample(411, 167));
  strips.length = 0;
  c.clearRect(0, 0, 1280, 720);
  drawLine(c, take, stage, { ...frame, shore: 0.68 }, sound, plate);
  assert.ok(strips.length > 18 && strips.every((y) => y >= 0.68 * 720));
  strips.length = 0;
  drawLine(c, take, stage, { ...frame, shore: 0.99 }, sound, plate);
  assert.equal(strips.length, 0, 'no reflection on top of the controls');
});

test('a reflected word joins the ripples on arrival at a lake and leaves with the lake', () => {
  const c = createCanvas(1280, 720).getContext('2d');
  const plate = new Exposure(createCanvas(1, 1));
  const take = takeFor();
  const dry = readScene(msg('medusa'));
  const spot = drawLine(c, take, stage, dry, sound, plate);
  assert.ok(!spot.water);
  const wet = readScene({ ...msg('medusa'), to: 'mirage', phase: 0.72, veil: new Uint8Array(640).fill(196) });
  drawLine(c, take, stage, wet, sound, plate);
  const a = spot.water.slice();
  assert.equal(a.length, 28 * 8);
  assert.ok(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  assert.ok(new Set(a).size > 200);
  drawLine(c, take, stage, wet, { ...sound, memory: memory.map((x) => -x) }, plate);
  assert.notDeepEqual(spot.water, a);
  const b = spot.water.slice();
  drawLine(c, take, stage, dry, { ...sound, clock: 5 }, plate);
  assert.deepEqual(spot.water, b);
});

test('fronds and surface impacts retain a hand while a change of sound reaches the tips', () => {
  const c = createCanvas(1280, 720).getContext('2d');
  const plate = new Exposure(createCanvas(1, 1));
  for (const [name, pen] of [
    ['medusa', 'silkweed'],
    ['mirage', 'dewfall'],
  ]) {
    const frame = readScene({ ...msg(name), shore: 0.57 });
    const take = takeFor('Water Music');
    const spot = drawLine(c, take, stage, frame, sound, plate);
    const motion = spot[pen];
    const before = motion.output.slice();
    assert.ok(before.some((n) => Math.abs(n) > 0.2));
    const anchors = spot.tips.map((o) => o.bottom);
    drawLine(c, take, stage, frame, { ...sound, clock: sound.clock + 0.0001 }, plate);
    assert.ok(before.every((n, i) => Math.abs(motion.output[i] - n) < 0.002));
    drawLine(c, take, stage, frame, { ...sound, memory: memory.map((x) => -x) }, plate);
    assert.ok(before.some((n, i) => Math.abs(motion.output[i] - n) > 0.05));
    assert.equal(spot[pen], motion);
    assert.deepEqual(
      spot.tips.map((o) => o.bottom),
      anchors
    );
    assert.ok(motion.arms.every(Number.isFinite));
    if (pen === 'silkweed') {
      for (let i = 1; i <= 16; i++) assert.ok(motion.arms[i * 6 + 1] > motion.arms[i * 6 - 5]);
    }
  }
});

test('the GPU uses more direct prior samples without moving the first glyph or redrawing the nib', () => {
  const { line } = takeFor();
  const strokes = nibs(line);
  const pen = generator('hairline');
  const before = pen.net.evaluations;
  const stream = vertices(line);
  assert.equal(before, pen.net.evaluations);
  assert.ok(stream.length / 12 > (1.5 * line.dots.length) / 4);
  assert.ok(stream.every(Number.isFinite));
  for (let n = 0; n < 180; n++) {
    assert.deepEqual(stream.slice(12 * n, 12 * n + 4), line.dots.slice(4 * n, 4 * n + 4));
    assert.deepEqual(stream.slice(12 * n + 4, 12 * n + 12), strokes.slice(8 * n, 8 * n + 8));
  }
  assert.deepEqual(vertices(line), stream);
});

test('the same steady music settles, treble and a new onset can still travel through the line', () => {
  const read = phrasing();
  const frame = { memory: new Int8Array(16).fill(-97) };
  const pick = () => read(frame, 1 / 30, false).voice.slice();
  for (let i = 0; i < 119; i++) pick();
  const low = pick();
  assert.ok(pick().every((v, i) => Math.abs(v - low[i]) < 1e-6));
  frame.memory[2] = frame.memory[6] = frame.memory[3] = frame.memory[15] = 117;
  const high = pick();
  assert.ok(Math.abs(high[6] - low[6]) > 0.07);
  assert.ok(high.every((v, i) => Math.abs(v - low[i]) < 0.87));
  assert.deepEqual(read(frame, 1 / 30, true).voice, new Float32Array(8));
});

test('calendar messages use a coherent musical field at the crest, capitals and script', () => {
  const scene = [
    'illumination',
    'railway',
    'wishes',
    'musicbox',
    'midnight',
    'woodchuck',
    'courtship',
    'equinox',
  ];
  assert.deepEqual(new Set(scene.map(scriptFor)), new Set(cardPens));
  const context = createCanvas(640, 420).getContext('2d');
  context.translate(320, 210);
  const points = Float32Array.from({ length: 3 * 576 }, (_, i) => (i * 0.41421356) % 1);
  const style = Float32Array.from({ length: 12 }, (_, i) => Math.cos(i / 3));
  const muted = { memory: { data: memory.map((x) => -x) }, sparkle: 0.18 };
  const loud = { memory: { data: memory }, sparkle: 0.8 };
  const trails = new Float32Array(8 * 576);
  for (const name of scene) {
    const pen = holidayInk(name, 3521);
    const a = pen.read(1, style, muted).slice();
    assert.deepEqual(a, pen.read(1, style, muted));
    assert.ok(a.every(Number.isFinite));
    assert.notDeepEqual(a, pen.read(1, style, loud));
    const tiny = pen.read(1.00001, style, muted);
    assert.ok(tiny.every((v, i) => Math.abs(v - a[i]) < 0.001));
    for (const [reveal, fade] of [
      [0.47, 1],
      [1.5, 0.5],
    ]) {
      context.clearRect(-320, -210, 640, 420);
      letteringDust(context, pen, 1, loud, style, points, trails, 430, 276, reveal, fade, '#fff');
      const pixels = context.getImageData(0, 0, 640, 420).data;
      assert.ok(
        pixels.some((v, i) => i % 4 === 3 && v > 32),
        name
      );
    }
  }
});
