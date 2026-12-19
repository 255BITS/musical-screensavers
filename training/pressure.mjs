// Hold each Tremolo performance together. All nine positions, the real
// meter clock and a reference from the player survive the round trip.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { models } from '../tests/load.mjs';
import { random } from '../src/random.js';
import { Overtones } from '../src/radio/overtones.js';
import { ringType } from '../src/transport/contour.js';
import { decode } from '../src/transport/press.js';
import { quills } from '../src/transport/quills.js';
import { displayTicks, phrase, record } from './attacks.mjs';

const holdout = process.argv.includes('--holdout');
const first = holdout ? 182300 : 182100;
const randomClock = random(first + 555);
const silence = new Uint8Array(108).fill(128).map((x, i) => (i % 4 === 0 ? 0 : x));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sources = Object.fromEntries(
  ['hammer', 'felt', 'drumhead', 'bowed', 'brushwire'].map((name) => [
    name,
    hash(readFileSync('models/' + name + '.pgn')),
  ])
);
const clips = [];
for (let index = 0; index < 48; index++) {
  const seed = first + index;
  const material = [-0.85, 0.08, 1][index % 3];
  const fps = [24, 30, 45, 60][index % 4];
  const { frames } = phrase(seed);
  const player = new Overtones(models.nets, seed + 84);
  const offset = (16 * index) % 384;
  const spot = { seed: offset + 384 * 2 - 517, hand: 1 };
  const state = {
    input: new Float32Array(16),
    response: new Float32Array(8),
    samples: new Float32Array(108),
  };
  const steps = [],
    active = [],
    signals = [],
    reference = [];
  for (const { k, t, dt } of displayTicks(frames.length, fps, randomClock(), randomClock)) {
    player.step(t, record(frames[k], true));
    const sound = player.readout();
    steps.push(dt);
    active.push(!!sound);
    signals.push(Buffer.from(sound ?? silence));
    // Track one of the 16 rows through the actual release filter.
    // A control must reproduce it before we trust a batch comparison.
    state.samples.fill(0);
    ringType(state, spot, sound, material, 1, dt);
    reference.push(Buffer.from((state.vibration?.shape.slice() ?? new Float32Array(72)).buffer));
  }
  const encode = (rows) => Buffer.concat(rows).toString('base64');
  clips.push({ fps, offset, material, steps, active, packets: encode(signals), pressure: encode(reference) });
}
const control = hash(decode(quills.tremolo[1]));
assert.equal(control, hash(readFileSync('models/tremolo.pgn')));
const archive = { split: holdout ? 'holdout' : 'valid', sources, control, clips };
writeFileSync(
  holdout ? 'build/pressure-test.json.gz' : 'build/pressure.json.gz',
  gzipSync(JSON.stringify(archive))
);
console.log(
  archive.split,
  clips.length,
  'performances',
  clips.reduce((n, c) => n + c.steps.length, 0),
  'frames'
);
