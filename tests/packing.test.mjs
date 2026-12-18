import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePairs, digits } from '../src/digits.js';
import { groupDecoder } from '../src/weights.js';
import { encodePairs, packGroup, packModel } from '../tools/weights.mjs';

test('model text survives JSON and script embedding for every tail size', () => {
  assert.equal(digits.length, 91);
  assert.equal(JSON.stringify(digits), '"' + digits + '"');
  assert.doesNotMatch(digits, /[<']/);
  for (const payload of [
    Buffer.alloc(259),
    Buffer.alloc(259, 255),
    Buffer.from(Array.from({ length: 259 }, (_, i) => i)),
  ]) {
    for (let n = 0; n <= payload.length; n++) {
      const slice = payload.subarray(0, n);
      const encoded = encodePairs(slice);
      assert.equal(encoded.length, Math.ceil((n * 16) / 13));
      assert.equal(Buffer.compare(slice, decodePairs(encoded)), 0);
    }
  }
  for (const bad of ['<', '\n', '~', '~~', 'ü', '  9', ' ']) assert.throws(() => decodePairs(bad));
});

test('the grouped codec round-trips all bits, even across signed zero and overflows', () => {
  const a = Buffer.alloc(32768);
  let s = 606973;
  for (let i = 0; i < a.length; i += 4) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    a.writeUInt32LE(s, i);
  }
  const b = Buffer.from(a);
  const edge = [0, 0xffffffff, 0x80000000, 1, 0x7fffffff, 0x80000001, 0x7f800000, 0xff800000, 0x7f801234];
  let offset = 0;
  for (const left of edge)
    for (const right of edge) {
      a.writeUInt32LE(left, offset);
      b.writeUInt32LE(right, offset);
      offset += 4;
    }
  const group = { a, b, single: a.subarray(4) };
  const encoded = JSON.parse(JSON.stringify(packGroup(group)));
  const decode = groupDecoder(encoded);
  const dependencies = Object.values(encoded).filter(Array.isArray);
  assert.equal(dependencies.length, 1);
  assert.equal(typeof encoded.single, 'string');
  for (const key of ['b', 'single', 'a', 'b', 'a']) {
    const bytes = decode(key);
    assert.equal(Buffer.compare(bytes, group[key]), 0, key);
    bytes.fill(0); // A caller cannot corrupt the next decode.
  }
  assert.throws(() => groupDecoder({ bad: ['bad', encoded.single] })('bad'), /reference/);
  assert.throws(() => groupDecoder({ base: encoded.single, bad: ['base', packModel(b)] })('bad'), /delta/);
});
