import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fly, unpackSwarm } from '../src/radio/wonders/reliquary-swarm.js';

test('the swarm that writes reliquary titles flies steadily about its place', () => {
  const net = unpackSwarm(new Uint8Array(readFileSync('models/reliquary-swarm.bin')));
  let states = Array.from({ length: 64 }, (_, i) => Array.from({ length: 6 }, (_, k) => Math.sin(7 * i + k)));
  for (let t = 0; t < 200; t++)
    states = states.map((s, i) => fly(net, s, net.prior.subarray(8 * ((i * 37 + t * 11) % 1024), 8 * ((i * 37 + t * 11) % 1024) + 8)));
  const spread = (k) => Math.sqrt(states.reduce((sum, s) => sum + s[k] ** 2, 0) / states.length);
  for (let k = 0; k < 3; k++) assert.ok(spread(k) > 0.2 && spread(k) < 2.5, 'offset ' + spread(k));
  assert.throws(() => unpackSwarm(new Uint8Array(40)), /Invalid SWRM/);
});
