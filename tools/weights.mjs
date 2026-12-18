import { constants, deflateRawSync } from 'node:zlib';

import { digits } from '../src/digits.js';
import { ordered } from '../src/weights.js';

export function encodePairs(bytes) {
  const out = Buffer.allocUnsafe(Math.ceil((bytes.length * 16) / 13));
  let word = 0,
    bits = 0,
    offset = 0;
  for (const byte of bytes) {
    word |= byte << bits;
    bits += 8;
    if (bits >= 13) {
      const code = word & 8191;
      out[offset++] = digits.charCodeAt(code % 91);
      out[offset++] = digits.charCodeAt(Math.floor(code / 91));
      word >>>= 13;
      bits -= 13;
    }
  }
  if (bits) out[offset++] = digits.charCodeAt(word % 91);
  if (bits > 6) out[offset++] = digits.charCodeAt(Math.floor(word / 91));
  if (offset !== out.length) throw Error('Unexpected encoded length');
  return out.toString('ascii');
}

// Group equal-significance bytes of adjacent floats before DEFLATE.
// The original header and weights round-trip exactly, including the prior.
export function packModel(bytes) {
  if (bytes.length % 4) throw Error('Expected a four-byte aligned model');
  const order = Buffer.allocUnsafe(bytes.length);
  const n = bytes.length / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) order[j * n + i] = bytes[i * 4 + j];
  // Short Huffman blocks separate near-random mantissas from the much
  // narrower exponent distribution. Reuse the same lossless viewer decoder.
  const packed = deflateRawSync(order, { strategy: constants.Z_HUFFMAN_ONLY, memLevel: 5 });
  return '~' + encodePairs(packed);
}

// Fits with a common initialization often have nearby, but distinct,
// weights. Find a representative in each size class by estimating the
// number of bits needed for differences at a sample of 32-bit words.
function anchor(group) {
  let best = Infinity,
    key;
  for (const [name, a] of group) {
    let cost = 0;
    for (const b of group.values()) {
      if (a === b) continue;
      for (let i = 0; i < a.length; i += 4 * 149) {
        const delta = ordered(a.readInt32LE(i)) - ordered(b.readInt32LE(i));
        cost += 32 - Math.clz32(Math.abs(delta));
      }
    }
    if (cost < best) {
      best = cost;
      key = name;
    }
  }
  return key;
}

export function packGroup(table) {
  const groups = new Map();
  const packed = {};
  for (const [key, bytes] of Object.entries(table)) {
    packed[key] = packModel(bytes);
    if (!groups.has(bytes.length)) groups.set(bytes.length, new Map());
    groups.get(bytes.length).set(key, bytes);
  }
  for (const group of groups.values()) {
    if (group.size < 2) continue;
    const key = anchor(group);
    const base = group.get(key);
    const diff = Buffer.allocUnsafe(base.length);
    for (const [name, bytes] of group) {
      if (name === key) continue;
      for (let i = 0; i < bytes.length; i += 4) {
        // Modular subtraction then zigzag encoding. Never subtract
        // floating-point weights, which could round away learned bits.
        const d = ordered(bytes.readInt32LE(i)) - ordered(base.readInt32LE(i));
        diff.writeInt32LE((d << 1) ^ (d >> 31), i);
      }
      const delta = [key, packModel(diff)];
      if (JSON.stringify(delta).length < packed[name].length) packed[name] = delta;
    }
  }
  return packed;
}
