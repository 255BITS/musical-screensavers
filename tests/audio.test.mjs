import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode, homeFrame, monitor } from '../src/audio.js';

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

test('a 10 ms TV meter read still catches a one-frame attack at 30 fps', async (t) => {
  let now = 0,
    deliver;
  const times = [];
  globalThis.MIDWINTER_METER = false;
  globalThis.window = { parent: {} };
  globalThis.document = { hidden: false };
  globalThis.location = new URL('http://127.0.0.2:18757/' + 'af'.repeat(24) + '/index.html');
  t.after(() => {
    delete globalThis.MIDWINTER_METER;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.location;
  });
  t.mock.method(performance, 'now', () => now);
  t.mock.method(
    globalThis,
    'fetch',
    (url) =>
      new Promise((resolve) => {
        times.push([now, url]);
        deliver = (beat) =>
          resolve({
            ok: true,
            json: async () => [Date.now(), beat, 0, 0, beat, 0.35, beat, ...Array(12).fill(0)],
          });
      })
  );
  const listen = monitor({ musicOnly: true });
  async function answer(beat) {
    now += 10;
    deliver(beat);
    await new Promise((resolve) => setImmediate(resolve));
  }
  const step = 1000 / 30;
  const tick = (i) => {
    now = i * step;
    return listen(now);
  };
  assert.equal(tick(0).beat, 0);
  await answer(0);
  assert.equal(tick(1).beat, 0);
  await answer(1);
  assert.ok(tick(2).beat > 0.8);
  assert.deepEqual(
    times.map(([at]) => at),
    [0, step, 2 * step]
  );
  assert.ok(times.every(([, url]) => url.endsWith('&music=1')));
  // Do not queue requests behind a slow read. Once the next result
  // arrives, release the previous hit over the meter's 89 ms decay.
  const held = tick(3).beat;
  assert.equal(times.length, 3);
  await answer(0);
  assert.ok(Math.abs(tick(4).beat - held * Math.exp(-step / 89)) < 1e-6);
  assert.equal(times.length, 4);
  await answer(0);
  document.hidden = true;
  assert.ok(tick(5).beat < 0.5);
  assert.equal(times.length, 4);
});

test('the spare display tick fetches the next attack without exposing raw packets to the host', async (t) => {
  globalThis.MIDWINTER_METER = false;
  globalThis.window = { parent: {} };
  globalThis.document = { hidden: false };
  globalThis.location = new URL('http://127.0.0.2:18757/' + '12'.repeat(24) + '/index.html');
  t.after(() => {
    delete globalThis.MIDWINTER_METER;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.location;
  });
  let now = 0;
  const times = [];
  t.mock.method(performance, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async () => {
    times.push(now);
    const value = times.length === 2 ? 1 : 0;
    return { ok: true, json: async () => [Date.now(), value, 0, 0, value, 0.3, 0] };
  });
  const listen = monitor({ musicOnly: true });
  const frame = 1000 / 30;
  listen(now);
  await new Promise((resolve) => setImmediate(resolve));
  now = frame / 2;
  listen.prefetch(now, frame / 2);
  listen.prefetch(now, frame / 2);
  await new Promise((resolve) => setImmediate(resolve));
  now = frame;
  const sound = listen(now);
  assert.deepEqual(times, [0, frame / 2]);
  assert.equal(sound.packet.bass, 1);
  assert.ok(sound.bass > 0 && sound.bass < 1);
  assert.equal('packet' in structuredClone(sound), false);
  assert.equal('packet' in JSON.parse(JSON.stringify(sound)), false);
  document.hidden = true;
  now += 400;
  listen.prefetch(now, frame / 2);
  assert.equal(listen(now).packet.bass, 0);
  assert.equal(times.length, 2);
});
