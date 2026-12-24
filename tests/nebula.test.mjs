import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { features, Nebula, side } from '../src/nebula.js';

const body = await readFile(new URL('../models/dark/nebula.bin', import.meta.url));
const { reference, ...record } = JSON.parse(
  await readFile(new URL('../models/dark/nebula.json', import.meta.url), 'utf8'),
);
const net = new Nebula(new Uint8Array(body));
function painted(latent) {
  const work = net.paint(latent);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

test('the nebula in the browser is the one that was trained', () => {
  assert.equal(net.n, record.count);
  const planes = painted(net.between(reference.row, reference.row, 0));
  assert.equal(planes.length, side * side * features);
  const size = side * side;
  reference.planes.forEach((value, i) => {
    const at = 9973 * i,
      k = Math.floor(at / size);
    const byte = planes[(k >> 2) * 4 * size + 4 * (at % size) + (k & 3)];
    assert.ok(Math.abs(byte / 127.5 - 1 - value) < 0.012, `${i}: ${byte / 127.5 - 1} ${value}`);
  });
});

test('the nebula goes on where it ends', () => {
  const planes = painted(net.between(3, 90, 0.5));
  // A step over the edge is no larger than a step anywhere else.
  let edge = 0,
    inside = 0;
  for (let k = 0; k < 6; k++)
    for (let y = 0; y < side; y++) {
      const at = (x) => planes[(k * side * side + y * side + x) * 4];
      edge += Math.abs(at(0) - at(side - 1));
      for (let x = 1; x < side; x++) inside += Math.abs(at(x) - at(x - 1)) / (side - 1);
    }
  assert.ok(edge < 1.6 * inside, `${edge} ${inside}`);
});

test('a broken nebula is refused', () => {
  assert.throws(() => new Nebula(new Uint8Array(body.subarray(0, body.length - 1))), /Invalid NEB1/);
});
