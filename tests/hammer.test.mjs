import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { phrase } from '../training/ear-training.mjs';
import { studyBank } from '../tools/hammer/performance.js';
import {
  fromFile,
  playRows,
  disagreements,
  listen,
  clicks,
  soundtrack,
  rate,
} from '../tools/hammer/music.js';

function voice(name) {
  const info = JSON.parse(readFileSync('models/' + name + '.json'));
  return { raw: readFileSync('models/' + name + '.pgn', 'base64'), scale: info.condition_scale };
}

test('a heard note can be claimed only once and the same performance gives the same strikes', () => {
  const source = phrase(studyBank + 3);
  const repeated = voice('hammer');
  const rows = playRows(source, 3, 'uneven', [repeated, repeated], listen(voice('felt')));
  assert.ok(rows[0].hit > 20);
  assert.deepEqual(rows[0], rows[1]);
  assert.deepEqual(disagreements(source, rows), []);
  assert.equal(rows[0].hit + rows[0].miss, source.ticks.length);
  assert.equal(rows[0].hit + rows[0].extra, rows[0].strikes.length);
  const notes = new Set();
  for (const { t, lane, note } of rows[0].strikes) {
    if (!note) continue;
    assert.equal(lane, note.lane);
    assert.ok(t >= note.at && t - note.at <= 0.120001);
    assert.ok(!notes.has(note));
    notes.add(note);
  }
  assert.ok(source.ticks.every((t) => !('done' in t)));
});

test('the disagreement key distinguishes wrong registers, late triggers and unscored music', () => {
  const source = { ticks: [{ lane: 1, at: 1 }] };
  const rows = [
    { notes: [{ done: true }], strikes: [{ lane: 1, t: 1.03, note: source.ticks[0] }] },
    { notes: [{ done: false }], strikes: [{ lane: 0, t: 1.03 }] },
  ];
  assert.deepEqual(disagreements(source, rows), [
    { t: 1, lane: 1, count: 1, matched: true },
    { t: 1.03, lane: 0, count: 1, matched: false },
  ]);
  const same = [{ strikes: [{ t: 0.75, lane: 0 }] }, { strikes: [{ t: 0.79, lane: 0 }] }];
  assert.deepEqual(disagreements({}, same), []);
  same[1].strikes[0].t = 0.91;
  assert.equal(disagreements({}, same).length, 2);
});

test('stereo files use the meter before adding any audible strike markers', () => {
  const source = phrase(studyBank + 4);
  const buffer = {
    numberOfChannels: 2,
    length: source.x.length,
    getChannelData(i) {
      return i ? source.x : new Float32Array(this.length);
    },
  };
  const clip = fromFile(buffer, 0.5);
  assert.ok(clip.x.every((v) => v === 0));
  assert.equal(clip.right.length, source.x.length - rate / 2);
  const tracks = playRows(clip, 0, 'steady', [voice('hammer')], listen(voice('felt')));
  assert.ok(tracks[0].strikes.length > 20);
  assert.ok(!('miss' in tracks[0]));
  const [left, right] = soundtrack(clip);
  assert.ok(left.every((v) => v === 0));
  assert.ok(right.some((v) => Math.abs(v) > 0.01));
  assert.ok(right.every((v) => Math.abs(v) <= 0.661));
  const sound = clicks(clip.x.length, [
    { t: 1, lane: 1 },
    { t: 13.49, lane: 2 },
  ]);
  assert.ok(sound.slice(0, rate).every((v) => v === 0));
  assert.ok(sound.slice(rate, rate + 0.02 * rate).some((v) => Math.abs(v) > 0.05));
  assert.ok(sound.slice(rate * 1.05, rate * 13).every((v) => v === 0));
  assert.deepEqual(clip.right, source.x.slice(rate / 2));
  assert.ok(clip.x.every((v) => v === 0));
});
