import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode, homeFrame } from '../src/audio.js';

test('only the paired Bazzite viewer uses the local meter outside Steam', () => {
  const host = 'http://127.0.0.2:18757';
  const path = '/' + 'af'.repeat(24) + '/index.html';
  assert.ok(homeFrame(new URL(host + path), true));
  assert.equal(homeFrame(new URL(host + path), false), false);
  for (const url of [
    'file:///index.html',
    'http://127.0.0.1:18757' + path,
    'http://127.0.0.2:80' + path,
    'https://example.org' + path,
    host + '/index.html',
    host + '/short/index.html',
    host + path + '/other',
  ]) {
    assert.equal(homeFrame(new URL(url), true), false);
  }
});

test('discard old or malformed playback data and bound every control', () => {
  assert.equal(decode([118, 0, 0, 0, 0, 0, 0], 700), null);
  assert.equal(decode([700, 1, 2, NaN, 1, 1, 1], 700), null);
  assert.equal(decode([700, 1, 2, 3], 700), null);
  assert.equal(decode([700, 1, 2, 3, 4, 5, '6'], 700), null);
  assert.deepEqual(decode([579, 0, 0.3, 0.6, 1, 5, -1], 700), {
    bass: 0,
    mid: 0.3,
    high: 0.6,
    beat: 1,
    level: 1,
    edge: 0,
  });
});

test('the detailed meter has twelve distinct levels and rejects bad bytes', () => {
  const sample = [510, 0.1, 0.4, 0.7, 0.9, 0.6, 0.7, ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 128, 255]];
  const decoded = decode(sample, 513);
  assert.equal(decoded.detail.length, 12);
  assert.equal(decoded.detail[0], 0);
  assert.equal(decoded.detail[11], 1);
  assert.ok(Math.abs(decoded.detail[10] - 0.502) < 0.001);
  sample[14] = 256;
  assert.equal(decode(sample, 514), null);
  assert.equal(decode(sample.slice(0, 14), 515), null);
});
