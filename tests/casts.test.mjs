import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import cards from '../src/transitions/scenes.json' with { type: 'json' };
import { readScene } from '../src/transport/art.js';
import { casts } from '../src/transport/cast/casts.js';
import { face, graftBody, installFaces, installGrafts, openArchive } from '../src/transport/cast/archive.js';
import { castFor, freePath, paginate, perchPath } from '../src/transport/cast/engine.js';
import { compose, em, grains, strokes, units } from '../src/transport/cast/field.js';
import { Graft, context, graft, strands, weave } from '../src/transport/cast/graft.js';

const scenes = Object.keys(cards);
const faces = new Uint8Array(readFileSync('models/faces/faces.bin'));
const grafts = new Uint8Array(readFileSync('models/grafts/grafts.bin'));
globalThis.document ??= { createElement: () => createCanvas(8, 8) };

test('all 65 scenes write titles in their own hand', () => {
  const archive = openArchive(faces, 'FAC1');
  const seen = new Map();
  for (const name of scenes) {
    const cast = castFor(name);
    assert.ok(casts[name]?.body, name + ' has no material of its own');
    assert.ok(archive.has(cast.face), name + ' names a missing typeface');
    for (const hook of ['pose', 'body']) {
      const code = (cast[hook] ?? '').replace(/\s+/g, '');
      if (!code) continue;
      const digest = createHash('sha256').update(code).digest('hex');
      assert.equal(seen.get(hook + digest), undefined, name + ' copies the ' + hook + ' of ' + seen.get(hook + digest));
      seen.set(hook + digest, name);
    }
    for (const key of ['rise', 'hold', 'fall']) assert.ok(cast[key] > 0.4 && cast[key] < 2.5, name + ' ' + key);
    assert.ok(cast.motes >= 0 && cast.motes <= 9000, name + ' motes');
  }
  assert.deepEqual(Object.keys(casts).sort(), scenes.slice().sort());
});

test('typefaces cover accented Latin, and other scripts fall back', () => {
  assert.equal(face('tube', 'Any'), false);
  installFaces(faces);
  const parsed = [];
  globalThis.FontFace = class {
    constructor(name, body) {
      parsed.push([name, body.byteLength]);
    }
    load = () => new Promise(() => {});
  };
  for (const key of openArchive(faces, 'FAC1').keys()) {
    // Undefined means that the browser has started to parse the font.
    assert.equal(face(key, 'Mañana, Émile & Zoë’s Größe (No. 7)'), undefined, key);
    assert.equal(face(key, '夜の雪'), false, key);
    assert.equal(face(key, 'שלום'), false, key);
  }
  assert.equal(parsed.length, 31);
});

test('one graft belongs to each scene, and damaged archives are refused', () => {
  installGrafts(grafts);
  const digests = new Set();
  for (const name of scenes) {
    const body = graftBody(name);
    assert.ok(body, name);
    const net = new Graft(body);
    assert.ok(net.n >= 256 && net.m === 64, name);
    digests.add(createHash('sha256').update(body).digest('hex'));
  }
  assert.equal(digests.size, scenes.length);
  const body = graftBody('koi').slice();
  assert.throws(() => new Graft(body.subarray(0, body.length - 4)), /length/);
  const broken = body.slice();
  new DataView(broken.buffer).setFloat32(24, NaN, true);
  assert.throws(() => new Graft(broken), /weights/);
  for (const [key, value] of [
    ['../koi', { at: 0, size: 4 }],
    ['koi', { at: 0, size: 1e9 }],
    ['koi', { at: -4, size: 4 }],
    ['koi', { at: 0, size: 0 }],
  ]) {
    const index = Buffer.from(JSON.stringify({ [key]: value }).padEnd(80));
    const head = Buffer.from('GRF1\0\0\0\0');
    head.writeUInt32LE(index.length, 4);
    assert.throws(() => openArchive(new Uint8Array(Buffer.concat([head, index, Buffer.alloc(16)])), 'GRF1'));
  }
  assert.throws(() => openArchive(grafts, 'FAC1'), /Invalid/);
  assert.throws(() => openArchive(grafts.subarray(0, 40), 'GRF1'), /Invalid/);
});

test('the browser weighs the patterns exactly as training did', () => {
  installGrafts(grafts);
  const records = JSON.parse(readFileSync('models/grafts/grafts.json', 'utf8'));
  assert.deepEqual(Object.keys(records).sort(), scenes.slice().sort());
  for (const name of scenes) {
    const record = records[name],
      net = new Graft(graftBody(name));
    assert.equal(createHash('sha256').update(graftBody(name)).digest('hex'), record.sha256, name);
    assert.deepEqual([record.recipe, record.out_dim, record.count], ['unified_v21', net.m, net.n]);
    // The cue made a difference to strands from arrangements it never saw.
    assert.ok(record.holdout.w1 < record.holdout.shuffled_w1, name);
    assert.ok(record.holdout.variation > 0.8 && record.holdout.variation < 1.25, name);
    const cue = Float32Array.from(record.condition, (v) => v / record.condition_scale);
    const out = new Float32Array(net.m);
    for (const [row, expected] of Object.entries(record.reference)) {
      net.run(+row, +row, 0, cue, out, 0);
      for (const [k, v] of expected.entries()) assert.ok(Math.abs(out[k] - v) < 2e-4, `${name} ${row} ${k}`);
    }
  }
});

test('a crisp graft tells close lights apart and refuses damage', () => {
  installGrafts(grafts);
  for (const [name, columns] of [
    ['silks', 16],
    ['eclipse', 8],
    ['polar', 8],
    ['domino', 8],
  ]) {
    const body = graftBody(name).slice(),
      net = new Graft(body);
    assert.deepEqual([net.fields, net.columns, net.rows, net.tiles.length], [55, columns, 3 * columns, 660 * columns ** 2]);
    // The guess that picks readable strands follows the light of the strand.
    const out = new Float32Array(net.m);
    const lights = Array.from({ length: 64 }, (_, i) => net.run(i, i, 0, context(new Uint8Array(1728).fill(40 + 3 * i)), out, 0));
    assert.ok(lights.every((v) => v > -0.2 && v < 1.2), name);
    assert.ok(Math.max(...lights) - Math.min(...lights) > 0.1, name);
    assert.throws(() => new Graft(body.subarray(0, body.length - 4)), /length/);
    const view = new DataView(body.buffer);
    view.setUint16(18, 2, true);
    assert.throws(() => new Graft(body), /Invalid PGN7 graft/);
    view.setUint16(18, net.fine, true);
    view.setFloat32(24, NaN, true);
    assert.throws(() => new Graft(body), /weights/);
  }
});

test('living strands repeat for a seed, keep moving and follow the light', () => {
  installGrafts(grafts);
  const rgb = Uint8Array.from({ length: 1728 }, (_, i) => [30, 90, 140][i % 3] + (i % 40));
  const warm = Uint8Array.from({ length: 1728 }, (_, i) => [220, 120, 40][i % 3] - (i % 40));
  for (const name of ['koi', 'metropolis', 'vitrail', 'silks', 'eclipse', 'polar', 'domino']) {
    const net = graft(name);
    const one = weave(net, 5),
      two = weave(net, 5);
    one.step(0, context(rgb), true);
    two.step(0, context(rgb), true);
    assert.deepEqual(one.codes, two.codes);
    assert.equal(one.codes.length, strands * net.m);
    assert.ok(one.codes.every((v) => Number.isFinite(v) && Math.abs(v) < 40));
    // Strands differ from one another.
    const row = (w, k) => w.codes.subarray(k * net.m, (k + 1) * net.m);
    const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
    assert.ok(apart(row(one, 0), row(one, 7)) > 0.05, name);
    // No strand jumps between two frames, and over seconds they do change.
    let largest = 0;
    const first = one.codes.slice();
    for (let i = 0; i < 30 * 12; i++) {
      const before = one.codes.slice();
      one.step(1 / 30, context(rgb));
      for (let k = 0; k < strands; k++)
        largest = Math.max(largest, apart(row(one, k), before.subarray(k * net.m, (k + 1) * net.m)));
    }
    const change = apart(one.codes, first);
    assert.ok(change > 0.05, name + ' stands still');
    assert.ok(largest < 0.5, name + ' jumps by ' + largest);
    two.step(0, context(warm), true);
    assert.ok(apart(two.codes, first) > 0.01, name + ' ignores its cues');
  }
});

test('a letter knows its edge, its middle and the way the pen went', () => {
  const plate = strokes('l', em + 'px sans-serif', 20);
  const { w, h, data, total } = plate;
  let inside = 0,
    left = 0,
    right = 0;
  for (let i = 0; i < w * h; i++) {
    const [d, n, s] = data.subarray(4 * i, 4 * i + 3);
    assert.ok(Number.isFinite(d) && Math.abs(n) <= 2);
    if (d <= 0) continue;
    inside++;
    if (n < -0.3) left++;
    if (n > 0.3) right++;
    assert.ok(s >= -0.2 && s <= total + 0.2);
  }
  assert.ok(inside > 100);
  assert.ok(left > inside * 0.1 && right > inside * 0.1, 'both sides of the stroke');
  assert.ok(total > 0.5 && total < 1.4, 'an l is about one stroke of its height: ' + total);
  // Thinning erases small round marks. They must keep a middle.
  for (const mark of ['.', ':', '…', '·', 'i', '"', "'", ',', '!', '-'])
    for (const type of ['serif', 'sans-serif', 'monospace']) {
      const small = strokes(mark, `700 ${em}px ${type}`, 30);
      assert.ok(small.bones.length > 0 && small.data.every(Number.isFinite), mark + ' in ' + type);
    }
  // Blank glyphs must not divide by nothing.
  assert.equal(strokes(' ', em + 'px sans-serif', 20).total, 0);
});

test('a page keeps every letter apart and spreads its grains over the ink', () => {
  const page = { rows: ['Night', 'Drive'], font: em + 'px sans-serif', tracking: 0, align: 0.5 };
  const cache = new Map();
  let turns = 0;
  // A spent deadline still finishes one letter a call.
  while (!compose(page, cache, 0)) turns++;
  assert.ok(turns >= 8 && turns <= 10);
  assert.equal(page.marks.length, 10);
  const { table, w, h } = page.field;
  const boxes = page.marks.map((m, i) => [m.left, m.top, page.field.plates[i].w, page.field.plates[i].h]);
  for (const [i, a] of boxes.entries()) {
    assert.ok(a[0] + a[2] <= w && a[1] + a[3] <= h);
    for (const b of boxes.slice(i + 1))
      assert.ok(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] !== b[1], 'letters share texels');
  }
  assert.ok(table[2] > table[4 * 5 + 2], 'the first row is above the second');
  const motes = grains(page, 1200);
  assert.equal(motes.length, 9600);
  assert.ok(motes.every(Number.isFinite));
});

test('long titles break into balanced pages and keep all of their words', () => {
  assert.deepEqual(paginate('Rush'), [['Rush']]);
  assert.deepEqual(paginate('Moonlight on the Winter River'), [['Moonlight on', 'the Winter River']]);
  for (const text of [
    'An Extremely Long Name for a Song That Never Seems to End at All (Live in Reykjavík)',
    'Supercalifragilisticexpialidocious Again',
    'שלום עולם',
    '夜の雪',
  ]) {
    const pages = paginate(text);
    assert.equal(pages.flat().join(' '), text);
    assert.ok(pages.every((rows) => rows.length <= 2));
  }
  assert.deepEqual(paginate('   '), []);
  assert.deepEqual(units('ab शहर'), ['a', 'b', ' ', 'शहर']);
});

test('titles lie on a perch without stretching, and fit inside it', () => {
  const stage = { width: 1280, height: 720 };
  const perch = new Float32Array(68);
  for (let i = 0; i < 17; i++) {
    const u = i / 16;
    // An edge that recedes: letters shrink towards the right.
    perch.set([0.1 + 0.8 * u, 0.6 - 0.1 * u, 0, -0.16 * (1 - 0.5 * u)], 4 * i);
  }
  for (const width of [2, 9]) {
    const path = new Float32Array(132);
    const scale = perchPath(perch, width, 0.95, stage, 0.5, path);
    assert.ok(scale > 0 && scale <= 0.95);
    let last = -Infinity;
    for (let i = 0; i <= 32; i++) {
      const [x, y] = path.subarray(4 * i);
      assert.ok(x > last && x >= 0.09 * 1280 && x <= 0.91 * 1280 && y > 0.45 * 720 && y < 0.65 * 720);
      last = x;
    }
    // A step along the line has the same length in local letter heights.
    const pace = Array.from({ length: 32 }, (_, i) => {
      const [x, y, lean, rise] = path.subarray(4 * i);
      return Math.hypot(path[4 * i + 4] - x, path[4 * i + 5] - y) / Math.hypot(lean, rise);
    });
    assert.ok(Math.max(...pace) / Math.min(...pace) < 1.2, 'stretched by ' + Math.max(...pace) / Math.min(...pace));
  }
  const free = freePath({ em: 100, cx: 640, cy: 300, tilt: 0, arc: 0 }, 6, new Float32Array(132));
  assert.ok(Math.abs(free[0] - 340) < 0.01 && Math.abs(free[128] - 940) < 0.01);
});

test('the player accepts a perch only in its exact shape', () => {
  const message = { type: 'midwinter-scene', from: 'keys', to: 'koi', phase: 0.4 };
  assert.ok(readScene({ ...message, perch: new Int16Array(68) }).perch);
  for (const bad of [new Int16Array(67), new Float32Array(68), Array(68).fill(0), 'x', { length: 68 }, null]) {
    assert.equal(readScene({ ...message, perch: bad }).perch, null);
    assert.equal(readScene({ ...message, perchBefore: bad }).perchBefore, null);
  }
});
