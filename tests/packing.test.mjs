import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePairs, digits } from '../src/digits.js';
import { groupDecoder, magnitudeOrder, ordered } from '../src/weights.js';
import { encodePairs, packGroup, packModel, packPredictive } from '../tools/weights.mjs';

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

test('the reference alone fixes a stable order and both delta formats can share it', () => {
  const words = [
    0x80000000, 0x3fc00000, 0xffffffff, 0x00000001, 0x80000001, 0xbf800000, 0x3f900000, 0x7f800000,
  ];
  const base = Buffer.alloc(4 * words.length);
  const expected = Buffer.alloc(base.length);
  const low = Buffer.alloc(base.length);
  words.forEach((w, i) => {
    const v = words[words.length - 1 - i];
    base.writeUInt32LE(w, 4 * i);
    expected.writeUInt32LE(v, 4 * i);
    const d = ordered(v) - ordered(w);
    low.writeInt32LE((d << 1) ^ (d >> 31), 4 * i);
  });
  const order = magnitudeOrder(base);
  assert.deepEqual([...order], [0, 3, 4, 5, 6, 1, 7, 2]);
  const permutation = Buffer.alloc(base.length);
  order.forEach((at, i) => permutation.writeInt32LE(low.readInt32LE(4 * at), 4 * i));
  const decode = groupDecoder({
    base: packModel(base),
    old: ['base', packModel(low)],
    current: ['base', packModel(permutation), 9],
    unknown: ['base', packModel(low), 8],
  });
  for (const key of ['current', 'base', 'old', 'current']) {
    const copy = decode(key);
    assert.equal(Buffer.compare(copy, key === 'base' ? base : expected), 0);
    copy.fill(0);
  }
  assert.throws(() => decode('unknown'), /ordering/);
  assert.throws(() => magnitudeOrder(base.subarray(1)), /reference/);
});

test('predictive stream is exact at every exponent, prefix, signed zero and NaN payload', () => {
  const n = 1 << 15;
  const base = Buffer.alloc(n * 4),
    result = Buffer.alloc(n * 4);
  let s = 9783452;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    base.writeUInt32LE(s, 4 * i);
    result.writeUInt32LE(((i << 17) | (s & 131071)) >>> 0, 4 * i);
  }
  for (const bytes of [result, base, Buffer.alloc(n * 4), Buffer.alloc(n * 4, 255)]) {
    const payload = packPredictive(base, bytes);
    const load = groupDecoder({ a: packModel(base), b: ['a', payload, 10] });
    assert.deepEqual(Buffer.from(load('b')), bytes);
    const reject = (bad) =>
      assert.throws(
        () => groupDecoder({ a: packModel(base), b: ['a', encodePairs(bad), 10] })('b'),
        /weight stream/
      );
    const src = Buffer.from(decodePairs(payload));
    reject(src.subarray(0, 14));
    reject(src.subarray(0, -1));
    reject(Buffer.concat([src, Buffer.from([3])]));
    reject(src.fill(0, 4, 8));
  }
});

test('a shared predictor is a hint only, including a final partial group of four words', () => {
  const group = {};
  let s = 819919;
  const random = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return (s / 4294967296 - 0.5) * 2;
  };
  const n = 2 + 2 * 512 + 32 * (3 + 33) + 33 * 3;
  const center = Array.from({ length: n }, random);
  for (let j = 0; j < 27; j++) {
    const b = Buffer.alloc(n * 4);
    b.write('PGN1');
    b.writeUInt16LE(32, 4);
    b.writeUInt16LE(512, 6);
    for (let i = 2; i < n; i++) b.writeFloatLE(center[i] + 0.02 * random(), i * 4);
    group['sample' + j] = b;
  }
  const packed = JSON.parse(JSON.stringify(packGroup(group)));
  const selected = Object.keys(packed).filter((k) => packed[k][2] === 11);
  assert.ok(selected.length > 1);
  const key = packed[selected[0]][0];
  const decode = groupDecoder(packed);
  for (const k of [key, ...selected, key, ...Object.keys(group)]) {
    const bytes = decode(k);
    assert.deepEqual(Buffer.from(bytes), group[k]);
    bytes.fill(0);
  }
  const { raw, guide } = packed[key];
  const reject = (entry) => {
    const read = groupDecoder({ ...packed, [key]: entry });
    assert.throws(() => read(selected[0]), /weight hints/);
    assert.deepEqual(Buffer.from(read(key)), group[key]);
  };
  reject(raw);
  const codes = Buffer.from(decodePairs(guide));
  reject({ raw, guide: encodePairs(codes.subarray(0, -1)) });
  for (const [at, value] of [
    [0, 65535],
    [8, 0],
    [26, n - 1],
    [26, n + 1],
  ]) {
    const corrupt = Buffer.from(codes);
    corrupt.writeUInt16LE(value, at);
    reject({ raw, guide: encodePairs(corrupt) });
  }
  codes.writeFloatLE(NaN, 4);
  reject({ raw, guide: encodePairs(codes) });
});
