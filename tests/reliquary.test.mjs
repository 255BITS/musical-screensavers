import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Carver, sphere } from '../src/radio/wonders/reliquary-net.js';
import { figures, FOV, names, Walk } from '../src/radio/wonders/reliquary-walk.js';

const record = JSON.parse(readFileSync('models/figures/reliquary-stone.json'));
const net = new Carver(readFileSync('models/figures/reliquary-stone.pgn'));

const stand = (seed) => {
  let s = seed;
  const rng = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const w = { foresight: { struck: 0, until: 99, signal: [0, 0, 0, 0] }, air: { level: 0.4 } };
  const cloud = { net, want() {} };
  return new Walk(w, cloud, { rng, calm: false, order: 0, materials: 4 });
};

test('the player carves what the training carved', () => {
  assert.equal(net.count, names.length);
  assert.deepEqual(record.names, names);
  const ball = sphere(record.particles);
  for (const { particle, figure, values } of record.reference) {
    const made = net.carve(figure, ball.subarray(4 * particle, 4 * particle + 3), new Float32Array(7));
    values.forEach((v, k) =>
      assert.ok(Math.abs(v - made[k]) < (k < 6 ? 2e-3 : 0.05), `${particle}: ${values} ${made}`),
    );
  }
});

test('its stone lies closer to the scans than as many bytes without a network', () => {
  const { network, plain_grid: plain } = record.check;
  assert.ok(network.off_the_stone < plain.off_the_stone);
  assert.ok(network.normal_degrees < plain.normal_degrees);
});

test('every head has air above it', () => {
  const walk = stand(5);
  names.forEach((name, i) => {
    if (!figures[name]) return;
    const { size, y, top } = walk.bounds(i);
    for (const close of [false, true]) {
      const { far, y: at } = walk.frame(i, close);
      const half = far * Math.tan((FOV * Math.PI) / 360);
      const head = Math.min(
        top,
        close && figures[name].near ? figures[name].near[1] + figures[name].near[2] : top,
      );
      assert.ok((at + half - (head - y) * size) / (2 * half) > 0.08, `${name} ${close}`);
    }
  });
});

test('the skull comes first, all others before any comes again, never two of a kind in a row', () => {
  for (const seed of [3, 7, 11]) {
    const walk = stand(seed),
      seen = [];
    for (let i = 0; i < 30 * 200; i++) {
      if (seen.at(-1) !== walk.shape) seen.push(walk.shape);
      walk.step(1 / 30, { x: 0, y: 0 });
    }
    assert.equal(names[seen[0]], 'deathhead');
    assert.equal(new Set(seen.slice(0, 7)).size, 7);
    assert.ok(seen.length > 12);
    const kin = seen.map((i) => figures[names[i]].kin);
    assert.ok(kin.every((k, i) => k !== kin[i - 1]));
  }
});
