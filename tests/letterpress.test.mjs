import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { ParticleGAN } from '../src/transport/network.js';
import {
  edition,
  installAlphabet,
  letter,
  prepareType,
  symbol,
  typeset,
  wrapLines,
} from '../src/transport/press.js';
import { stamps } from '../src/transport/stamps.js';
import { handoff, lettering, write } from '../src/transport/ink.js';

const book = readFileSync('models/letterpress/alphabets.bin');
const reports = JSON.parse(readFileSync('models/letterpress/marks.json'));
const marks = ['play', 'pause', 'affection', 'saved', 'bin', 'brush'];
installAlphabet(new Uint8Array(book));

test('two complete alphabets, every control and the shaping brush are direct PGN1 exports', () => {
  const unique = new Set();
  const names = new Set();
  function check(bytes, name, points) {
    const info = reports[name];
    assert.equal(info.name, name);
    names.add(name);
    const digest = createHash('sha256').update(bytes).digest('hex');
    unique.add(digest);
    assert.equal(digest, info.sha256);
    assert.equal(info.recipe, 'unified_v20');
    assert.equal(info.particlegan, '03ab6ad137bbc519f9ebe3217d55690718a15888');
    assert.ok(info.gan_prior_shift > 0 && info.prior_sigma === 0);
    assert.equal(info.distinct, 2048);
    assert.equal(info.strata, 64);
    assert.equal(info.sampling, 'stratified');
    assert.ok(info.validation.some(([step]) => step === info.selected));
    assert.equal(info.validation.at(-1)[0], info.steps);
    assert.ok(!Object.keys(info).some((k) => k.includes('refine')));
    assert.ok(info.holdout_w1[1] < info.holdout_w1[0] * 0.14 && info.holdout_w1[1] <= 0.022, name);
    assert.ok(info.precision > 0.97 && info.coverage > 0.94, name);
    assert.ok(info.print_coverage > 0.96, 'rendered strokes in ' + name);
    const generator = new ParticleGAN(bytes);
    assert.equal(generator.count, 2048);
    assert.equal(generator.outputs, 2);
    assert.equal(points.length, 4096);
    for (const [key, xy] of Object.entries(info.reference)) {
      const result = new Float32Array(2);
      generator.run(generator.prior, Number(key) * 2, result, 0);
      for (let i = 0; i < 2; i++) {
        assert.ok(Math.abs(result[i] - xy[i]) < 2e-5, name);
        // 573 is the inverse of the cold-load permutation modulo 2048.
        const row = (Number(key) * 573) % 2048;
        assert.ok(Math.abs((points[2 * row + i] - 0.5) * 1.7 - xy[i]) < 2e-5, name);
      }
    }
  }
  for (const roman of [false, true])
    for (let i = 33; i <= 126; i++) {
      const mark = letter(String.fromCharCode(i), roman);
      const name = (roman ? 'roman' : 'grotesk') + i;
      assert.deepEqual(Array.from(mark.dims), Array.from(new Float32Array(reports[name].layout)));
      check(mark.raw, name, mark.xy);
    }
  assert.deepEqual(Object.keys(stamps), marks);
  for (const name of marks) check(Buffer.from(stamps[name], 'base64'), name, symbol(name));
  assert.equal(unique.size, 194);
  const all = Object.values(reports);
  const mean = (key) => all.reduce((sum, m) => sum + m[key], 0) / all.length;
  assert.ok(mean('coverage') > 0.98);
  assert.ok(mean('print_coverage') > 0.99);
  assert.deepEqual(names, new Set(Object.keys(reports)));
});

test('invalid archive never displaces a working alphabet or changes cached layout', () => {
  const before = edition();
  const a = letter('A', true);
  const invalid = Buffer.from(book);
  for (const i of [0, 4, 8, 8 + 24, 8 + 24 + 6]) {
    invalid[i] ^= 255;
    assert.throws(() => installAlphabet(invalid), /PGF1/);
    invalid[i] ^= 255;
  }
  invalid.writeFloatLE(NaN, book.byteLength - 4);
  assert.throws(() => installAlphabet(invalid), /PGF1/);
  assert.throws(() => installAlphabet(book.subarray(0, book.length - 4)), /PGF1/);
  assert.equal(edition(), before);
  assert.equal(letter('A', true), a);
  assert.equal(letter('é', true), null);
  assert.equal(letter('AA', false), null);
  assert.throws(() => symbol('__proto__'), /Unknown mark/);
});

test('time-sliced inference converges to the same prior without rasterizing ASCII', () => {
  const name = 'Red Heat / 7';
  const prior = typeset(name, true);
  installAlphabet(book.toString('base64'));
  let calls = 0;
  while (!prepareType(name, true, 0)) assert.ok(++calls < 500);
  assert.ok(calls > 50);
  assert.deepEqual(typeset(name, true), prior);
  assert.ok(prior.spans.every(({ mark }) => !mark.shaped));
});

test('the same learned points form a title, keep moving softly and disperse', () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const paint = lettering();
    const c = createCanvas(1024, 320).getContext('2d');
    const job = paint('Electric Reef', false, 52, 590, '#9efdc9');
    assert.ok(job.particles.length > 1500);
    const flow = Float32Array.from({ length: 72 }, (_, i) => Math.sin(0.31 * i));
    function ink(age, options = {}) {
      c.clearRect(0, 0, 1024, 320);
      write(c, job, 180, 221, 590, age, 1, { flow, ...options });
      const data = c.getImageData(0, 0, 1024, 320).data;
      let high = 0,
        settled = 0;
      for (let i = 3; i < data.length; i += 4)
        if (data[i] > 96) {
          if (i < 4 * 1024 * 170) high++;
          else settled++;
        }
      return { high, settled, hash: createHash('sha256').update(data).digest('hex') };
    }
    assert.equal(ink(0).settled, 0);
    assert.ok(ink(0.59).high > 100);
    assert.ok(ink(2).settled > 3500);
    assert.ok(ink(2).high < 3);
    assert.notEqual(ink(0.66).hash, ink(0.66, { flow: new Float32Array(72) }).hash);
    assert.notEqual(ink(2).hash, ink(3).hash);
    assert.equal(ink(1.5, { depart: true }).settled, 0);
    assert.equal(ink(0, { reduce: true }).hash, ink(3, { reduce: true }).hash);
    for (const sample of ['Café', 'إيقاع', '星空', 'e\u0301lan']) {
      const line = typeset(sample, true);
      assert.equal(line.spans.length, 1);
      assert.ok(line.spans[0].mark.shaped && line.spans[0].mark.xy.length);
      assert.ok(line.spans[0].mark.xy.every(Number.isFinite));
    }
  } finally {
    delete globalThis.document;
  }
});

test('engraving changes along the crossing while the title stays legible', () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const paint = lettering();
    const c = createCanvas(840, 255).getContext('2d');
    const title = 'Sound Waves';
    const from = paint(title, true, 55, 740, '#ff4010', 33, '#ffbe80');
    const to = paint(title, false, 55, 740, '#10d8ff', 33, '#74e2ff');
    const flow = Float32Array.from({ length: 72 }, (_, i) => 0.4 * Math.sin(0.31 * i));
    const outputs = [];
    for (let f = 0; f <= 40; f++) {
      const phase = f / 40;
      c.clearRect(0, 0, 840, 255);
      assert.ok(handoff(c, from, to, 70, 181, 740, 3, phase, flow, () => phase, 0.37, '#fdb6ff'));
      const rgba = c.getImageData(0, 0, 840, 255).data;
      let warm = 0,
        cool = 0,
        signed = 0,
        flying = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i + 3] < 112) continue;
        const x = (i / 4) % 840;
        if (i < 840 * 4 * 140) {
          flying++;
          continue;
        }
        if (rgba[i] > rgba[i + 2] + 30) {
          warm++;
          signed += x;
        } else if (rgba[i + 2] > rgba[i] + 30) {
          cool++;
          signed -= x;
        }
      }
      assert.ok(warm + cool > 2700, 'title vanished at phase ' + phase);
      outputs.push({ warm, cool, signed, flying });
    }
    assert.equal(outputs[0].cool, 0);
    assert.equal(outputs.at(-1).warm, 0);
    const middle = outputs[20];
    assert.ok(middle.warm > 800 && middle.cool > 800);
    assert.ok(middle.signed > 0, 'the new ink starts on the left');
    // The space between words can sit exactly under the front at halfway.
    // Verify travel over both words and no lingering spray at either end.
    assert.equal(outputs[0].flying + outputs.at(-1).flying, 0);
    for (const half of [outputs.slice(1, 20), outputs.slice(21, -1)])
      assert.ok(half.filter((row) => row.flying > 16).length >= 3, 'the strokes have no loose lights');
    const wide = title.repeat(12);
    const one = paint(wide, true, 55, 720, '#fff');
    const two = paint(wide, false, 55, 720, '#fff');
    assert.ok(one.pages.length > 3 && two.pages.length > 3);
    for (let i = 0; i < 9; i++) {
      assert.ok(handoff(c, one, two, 0, 160, 720, i * 13, 0.5, flow, () => 0.47, 0.23, '#f6efed'));
    }
  } finally {
    delete globalThis.document;
  }
});

test('the alert shows both ends of a long title before a choice is made', () => {
  const title = 'An Extremely Long Name for a Little Number About a Very Small Moon';
  const words = wrapLines(title, 22, 3);
  assert.equal(words.join(' '), title);
  assert.ok(words.every((row) => typeset(row, false).width <= 22));
  const full = wrapLines(title.repeat(4), 16, 3);
  assert.ok(full[0].startsWith('An Extremely'));
  assert.ok(full.at(-1).endsWith('Small Moon'));
  assert.ok(full.length === 3 && full.every((row) => typeset(row, false).width <= 16));
  assert.deepEqual(wrapLines('Electric Reef', 20, 3), ['Electric Reef']);
});

test('the cached exposure can wait across frames without changing a particle', () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const paint = lettering(),
      direct = lettering();
    const text = 'Water and Light';
    let ticks = 0;
    while (!paint.prepare(text, true, 55, 690, 33, 0)) assert.ok(++ticks < 200);
    assert.ok(ticks > 10);
    assert.ok(paint.prepare(text, true, 55, 690, 33, 0));
    const a = paint(text, true, 55, 690, '#ffcc88', 33);
    const b = direct(text, true, 55, 690, '#ffcc88', 33);
    assert.deepEqual(a.particles, b.particles);
    assert.deepEqual(a.runs, b.runs);
    assert.deepEqual(
      a.pages.map((p) => p.img.toBuffer('image/png')),
      b.pages.map((p) => p.img.toBuffer('image/png'))
    );
  } finally {
    delete globalThis.document;
  }
});

test('a long title reveals its end, including on a late scene change', () => {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  try {
    const paint = lettering(),
      width = 460;
    const text = 'A little night music and the silver light over the winding river';
    const a = paint(text, true, 55, width, '#9fffbc', 33),
      b = paint(text, false, 55, width, '#bcdfff', 33);
    const d = Math.max(a.full, b.full) - width;
    const edge = d / 39 + 4;
    const c = createCanvas(width, 130).getContext('2d');
    const flow = new Float32Array(72);
    function image(phase, age) {
      c.clearRect(0, 0, width, 130);
      if (phase === 0 || phase === 1) write(c, phase === 0 ? a : b, 0, 65, width, age, 1, { travel: d });
      else handoff(c, a, b, 0, 65, width, age, phase, flow, () => phase, 0, '#fff', d);
      const rgba = c.getImageData(0, 0, width, 130).data;
      let visible = 0;
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 128) visible++;
      assert.ok(visible > 1700, 'empty title at phase ' + phase + ' age ' + age);
      return rgba;
    }
    assert.ok(d > width);
    const start = image(0, 2 * edge);
    const end = image(0, 3 * edge);
    assert.notDeepEqual(start, end);
    assert.deepEqual(start, image(0, 4 * edge));
    let last = end;
    for (let i = 1; i <= 45; i++) {
      const current = image(i / 45, 3 * edge + i / 30);
      let delta = 0;
      for (let k = 3; k < last.length; k += 4) delta += Math.abs(current[k] - last[k]);
      assert.ok(delta / (width * 130) < 12, 'scroll jumped while switching fonts');
      last = current;
    }
  } finally {
    delete globalThis.document;
  }
});
