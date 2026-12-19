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
import { lettering, write } from '../src/transport/ink.js';

const book = readFileSync('models/letterpress/alphabets.bin');
const perRecord = 24 + 21264;
const originalLength = 8 + 188 * perRecord;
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
    assert.ok(['unified_v20', 'unified_v21'].includes(info.recipe));
    assert.equal(
      info.particlegan,
      info.recipe === 'unified_v21'
        ? 'da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8'
        : '03ab6ad137bbc519f9ebe3217d55690718a15888'
    );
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
    if (name.startsWith('roman')) {
      for (const em of [32, 48]) {
        const { min_grains, weakest } = info.ink[em];
        assert.ok(min_grains >= 5 && weakest >= 0.88, `missing stroke in ${name} at ${em}px`);
      }
    }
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
  const accents = Array.from({ length: 95 }, (_, i) => i + 161).filter((n) => n !== 173);
  for (const c of '‘’“”–—…‚„‹›•™№ŒœŠšŽžŸŁłČčĞğİıŞşŘřẞ') accents.push(c.codePointAt(0));
  assert.equal(accents.length, 128);
  for (const code of accents) {
    const mark = letter(String.fromCodePoint(code), true);
    assert.ok(mark && !mark.shaped, code);
    assert.equal(letter(String.fromCodePoint(code), false), null);
    const name = 'roman' + code;
    assert.deepEqual(Array.from(mark.dims), Array.from(new Float32Array(reports[name].layout)));
    check(mark.raw, name, mark.xy);
  }
  assert.deepEqual(Object.keys(stamps), marks);
  for (const name of marks) check(Buffer.from(stamps[name], 'base64'), name, symbol(name));
  assert.equal(unique.size, 322);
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
  for (const key of [33, 233, 0x10000 + 173, 0x10000 + 162, 0x20000 + 233]) {
    const wrong = Buffer.from(book);
    wrong.writeUInt32LE(key, originalLength);
    assert.throws(() => installAlphabet(wrong), /PGF2/);
  }
  invalid.writeFloatLE(NaN, book.byteLength - 4);
  assert.throws(() => installAlphabet(invalid), /PGF1/);
  assert.throws(() => installAlphabet(book.subarray(0, book.length - 4)), /PGF1/);
  assert.equal(edition(), before);
  assert.equal(letter('A', true), a);
  assert.ok(letter('é', true));
  assert.equal(letter('ę', true), null);
  assert.equal(letter('AA', false), null);
  assert.throws(() => symbol('__proto__'), /Unknown mark/);
});

test('PGF1 preserves the original layout and reads every retrained glyph without aliasing new letters', () => {
  assert.equal(book.subarray(0, 4).toString(), 'PGF2');
  assert.equal(book.readUInt32LE(4), 316);
  const legacy = Buffer.from(book.subarray(0, originalLength));
  legacy.write('PGF1');
  legacy.writeUInt32LE(188, 4);
  // Hash the 188 original codes, advances and bounding boxes from 1.12.
  // The PGN1 following each header now carries the winning fit for that glyph.
  const layout = createHash('sha256');
  for (let at = 8; at < originalLength; at += perRecord) layout.update(legacy.subarray(at, at + 24));
  assert.equal(layout.digest('hex'), 'b3d974a954f98d08b6880d15e6d2293880500811829843d43cdb342cad121974');
  const accent = letter('é', true).xy;
  const sans = letter('i', false).xy;
  assert.notDeepEqual(accent, sans);
  try {
    installAlphabet(legacy);
    assert.equal(letter('é', true), null);
    for (const roman of [true, false]) {
      for (let code = 33; code <= 126; code++) {
        const name = (roman ? 'roman' : 'grotesk') + code;
        const mark = letter(String.fromCharCode(code), roman);
        assert.equal(createHash('sha256').update(mark.raw).digest('hex'), reports[name].sha256, name);
        assert.deepEqual(mark.dims, new Float32Array(reports[name].layout), name);
      }
    }
    assert.deepEqual(letter('i', false).xy, sans);
  } finally {
    installAlphabet(new Uint8Array(book));
  }
  assert.deepEqual(letter('é', true).xy, accent);
  assert.deepEqual(letter('i', false).xy, sans);
});

test('composed and combining accents reach the same PGN1 without a font renderer', () => {
  const direct = typeset('Café — L’été “À bientôt”', true);
  const equivalent = typeset('Café — L’été “À bientôt”'.normalize('NFD'), true);
  assert.equal(direct.width, equivalent.width);
  for (const [i, span] of direct.spans.entries()) {
    assert.equal(span.mark, equivalent.spans[i].mark);
    assert.ok(!span.mark.shaped && span.mark.xy.length === 4096);
  }
});

test('time-sliced inference converges to the same prior for mixed Latin text', () => {
  const name = 'Red Heat / “Été” — 7';
  const prior = typeset(name, true);
  installAlphabet(book.toString('base64'));
  let calls = 0;
  while (!prepareType(name, true, 0)) assert.ok(++calls < 500);
  assert.ok(calls > 50);
  assert.deepEqual(typeset(name, true), prior);
  assert.ok(prior.spans.every(({ mark }) => !mark.shaped));
});

test('the same learned points form a notice, keep moving softly and disperse', () => {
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
    for (const sample of ['Słońce', 'إيقاع', '星空', 'e\u0328lan']) {
      const line = typeset(sample, true);
      assert.equal(line.spans.length, 1);
      assert.ok(line.spans[0].mark.shaped && line.spans[0].mark.xy.length);
      assert.ok(line.spans[0].mark.xy.every(Number.isFinite));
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
    assert.deepEqual(
      a.pages.map((p) => p.img.toBuffer('image/png')),
      b.pages.map((p) => p.img.toBuffer('image/png'))
    );
  } finally {
    delete globalThis.document;
  }
});
