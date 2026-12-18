import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { installAlphabet, letter, prepareType } from '../src/transport/press.js';
import { generator } from '../src/transport/nibs.js';
import { instrument } from '../tools/voices.mjs';
import { duet } from '../tools/lab/instrument.js';

globalThis.document = { createElement: () => createCanvas(1, 1) };
installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));

test('the spectrum follows the learned point distribution even if the mark name stays the same', () => {
  prepareType('Moon', true, Infinity);
  const mark = letter('M', true);
  const voice = instrument({ mark });
  const xy = mark.xy.slice();
  for (let i = 0; i < xy.length; i += 2) xy[i] = 1 - xy[i];
  const reflected = instrument({ mark: { ...mark, xy } });
  for (const [k, [r, s]] of reflected.entries()) {
    assert.equal(r, voice[k][0]);
    assert.ok(Math.abs(s + voice[k][1]) < 1e-6);
  }
  assert.ok(voice.some(([, imag]) => Math.abs(imag) > 0.01));
});

function play(title, from = 'medusa', to = 'mirage', seed = 13122) {
  const clip = duet(title, 'Cœur de mer', from, to, seed);
  const bytes = Buffer.from(clip.sound.split(',')[1], 'base64');
  assert.equal(bytes.length, 44 + 3 * 24000 * 4);
  assert.equal(bytes.readUInt32LE(24), 24000);
  assert.equal(bytes.readUInt16LE(22), 2);
  let energy = 0,
    side = 0;
  for (let i = 44; i < bytes.length; i += 4) {
    const l = bytes.readInt16LE(i) / 32768,
      r = bytes.readInt16LE(i + 2) / 32768;
    energy += l * l + r * r;
    side += (l - r) ** 2;
  }
  assert.ok(Math.sqrt(energy / 144000) > 0.07 && Math.max(...clip.peaks) < 0.77);
  assert.ok(side > energy * 0.005);
  assert.equal(clip.levels.length, 211);
  assert.ok(clip.levels.every((row) => row.length === 18 && row.every(Number.isFinite)));
  return { bytes, clip };
}

test('an arrival and a departure make a three-second stereo answer with four seconds of history', () => {
  const count = () => generator('resonance').net.evaluations;
  const first = count();
  const song = play('Éclipse');
  assert.equal(count() - first, 91);
  assert.equal(song.clip.voices, 7);
  const same = play('Éclipse'.normalize('NFD'));
  assert.ok(song.bytes.equals(same.bytes));
  for (const other of [
    play('Eclipse'),
    play('Éclipse', 'mirage', 'medusa'),
    play('Éclipse', 'medusa', 'mirage', 9762),
  ]) {
    assert.ok(!song.bytes.equals(other.bytes));
    assert.ok(
      song.clip.levels
        .slice(120)
        .some((frame, i) => frame.some((n, k) => Math.abs(n - other.clip.levels[i + 120][k]) > 0.01))
    );
  }
  assert.equal(play('نجوم الليل').clip.voices, 1);
  assert.equal(play('\u200b').clip.sample, true);
});
