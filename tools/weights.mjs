import { constants, deflateRawSync } from 'node:zlib';

import { digits } from '../src/digits.js';
import { boundary, guided, magnitudeOrder, ordered } from '../src/weights.js';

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
export function packModel(bytes, strategy = constants.Z_HUFFMAN_ONLY) {
  if (bytes.length % 4) throw Error('Expected a four-byte aligned model');
  const order = Buffer.allocUnsafe(bytes.length);
  const n = bytes.length / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) order[j * n + i] = bytes[i * 4 + j];
  // Short Huffman blocks separate near-random mantissas from the much
  // narrower exponent distribution. Reuse the same lossless viewer decoder.
  const packed = deflateRawSync(order, { strategy, memLevel: 5 });
  return '~' + encodePairs(packed);
}

// Fits with a common initialization often have nearby, but distinct,
// weights. Find a representative in each size class by estimating the
// number of bits needed for differences at a sample of 32-bit words.
// The prior and the small output layer can favour different references.
// A stride of seven visits every column of 32- and 48-wide rows while
// still sampling the short layers, with no extra work in the player.
function anchor(group) {
  let best = Infinity,
    key;
  for (const [name, a] of group) {
    let cost = 0;
    for (const b of group.values()) {
      if (a === b) continue;
      for (let i = 0; i < a.length; i += 4 * 7) {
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

// Estimate a scale for one portion of a predictor from a sparse sample.
// This never changes the data. An inaccurate scale only costs more bytes.
function scaleFor(base, bytes, from, to) {
  const sample = [];
  const distances = [];
  for (let i = from; i < to; i += 28) {
    const v = base.readFloatLE(i),
      w = bytes.readFloatLE(i);
    if (!Number.isFinite(v) || !Number.isFinite(w)) continue;
    distances.push(Math.abs(v - w));
    sample.push([v, (ordered(bytes.readInt32LE(i)) >>> 17) ^ 16384]);
  }
  distances.sort((a, b) => a - b);
  const median = distances[distances.length >>> 1] || 0.0002;
  let best = Infinity,
    scale = 1;
  for (const factor of [0.8, 1.05, 1.2, 1.34, 1.5, 1.7, 1.95, 2.35, 3.8, 6.3]) {
    const s = Math.fround(Math.min(1e38, Math.max(0.0002, median * factor)));
    let cost = 0;
    for (const [v, k] of sample) cost -= Math.log2(boundary(k + 1, v, s) - boundary(k, v, s));
    if (cost < best) {
      best = cost;
      scale = s;
    }
  }
  return scale;
}

// Suffix then prefix, in reverse word order. Keep state below 2^31 and
// use integer operations throughout the coder (see src/weights.js).
export function packPredictive(base, bytes) {
  if (base.length !== bytes.length || base.length % 4) throw Error('Expected aligned weight pair');
  const mark = base.length >= 8 && base.readUInt32BE(0) === 0x50474e31;
  const count = base.length < 12 ? 0 : base.readUInt16LE(6);
  const latent = mark ? 2 : count ? base.readUInt16LE(8) : 0;
  const pivot = Math.min(bytes.length, 4 * ((mark ? 2 : 3) + latent * count));
  const a = scaleFor(base, bytes, 0, pivot);
  const b = scaleFor(base, bytes, pivot, bytes.length);
  const out = Buffer.allocUnsafe(16 + (5 * bytes.length) / 4);
  out.writeUInt32LE(pivot);
  out.writeFloatLE(a, 4);
  out.writeFloatLE(b, 8);
  let pos = 16,
    state = 1 << 23;
  for (let i = bytes.length - 4; i >= 0; i -= 4) {
    const v = base.readFloatLE(i);
    const center = Number.isFinite(v) ? v : 0;
    const scale = i < pivot ? a : b;
    const word = ordered(bytes.readInt32LE(i));
    const k = (word >>> 17) ^ 16384;
    const start = boundary(k, center, scale);
    const frequency = boundary(k + 1, center, scale) - start;
    while (state >= 1 << 14) {
      out[pos++] = state & 255;
      state >>>= 8;
    }
    state = (state << 17) | (word & 131071);
    while (state >= 512 * frequency) {
      out[pos++] = state & 255;
      state >>>= 8;
    }
    state = Math.floor(state / frequency) * (1 << 22) + (state % frequency) + start;
  }
  out.writeUInt32LE(state, 12);
  return encodePairs(out.subarray(0, pos));
}

// The best standalone reference may still be a few updates away
// from a typical model. Estimate a small correction to the centre
// used by the entropy coder. It costs two bits per word once per
// group. Encode it only when the total including this cost is smaller.
function guideGroup(group, key, packed) {
  const base = group.get(key);
  const n = base.length >>> 2;
  if (group.size < 8 || n < 4 || n > 65535) return;
  const mark = base.readUInt32BE(0) === 0x50474e31;
  const header = mark ? 2 : 3;
  const width = base.readUInt16LE(4);
  const count = base.readUInt16LE(6);
  const z = mark ? 2 : base.readUInt16LE(8);
  const inputs = z + (base.readUInt32BE(0) === 0x50474e33 ? 16 : 0);
  const prior = header + count * z;
  const first = prior + width * (inputs + 1);
  const second = first + width * (width + 1);
  if (!count || !width || !z || second >= n) return;
  const breaks = [header, prior, first, second, n];
  const book = Buffer.alloc(32 + Math.ceil(n / 4));
  const column = new Float64Array(group.size);
  const offsets = new Float64Array(n);
  for (let i = header; i < n; i++) {
    let j = 0;
    for (const bytes of group.values()) column[j++] = bytes.readFloatLE(4 * i);
    column.sort();
    offsets[i] = (column[j >>> 1] + column[(j - 1) >>> 1]) * 0.5 - base.readFloatLE(4 * i);
    if (!Number.isFinite(offsets[i])) return;
  }
  for (let layer = 0; layer < 4; layer++) {
    const start = breaks[layer],
      stop = breaks[layer + 1];
    const shifts = offsets.slice(start, stop).map(Math.abs).sort();
    const scale = Math.fround(0.75 * shifts[shifts.length >>> 1]);
    if (!Number.isFinite(scale)) return;
    book.writeUInt16LE(start, layer * 8);
    book.writeUInt16LE(stop, layer * 8 + 2);
    book.writeFloatLE(scale, layer * 8 + 4);
    if (!scale) continue;
    for (let i = start; i < stop; i++) {
      const code = Math.max(0, Math.min(3, Math.round(1.5 + (0.5 * offsets[i]) / scale)));
      book[32 + (i >>> 2)] |= code << (2 * (i & 3));
    }
  }
  const guide = encodePairs(book);
  const ref = Buffer.from(guided(base, guide));
  const changes = { [key]: { raw: packed[key], guide } };
  let saved = JSON.stringify(packed[key]).length - JSON.stringify(changes[key]).length;
  for (const [name, bytes] of group) {
    if (name === key) continue;
    const delta = [key, packPredictive(ref, bytes), 11];
    const gain = JSON.stringify(packed[name]).length - JSON.stringify(delta).length;
    if (gain > 0) {
      saved += gain;
      changes[name] = delta;
    }
  }
  if (saved > 0) Object.assign(packed, changes);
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
    const order = magnitudeOrder(base);
    const sorted = Buffer.allocUnsafe(base.length);
    for (const [name, bytes] of group) {
      if (name === key) continue;
      for (let i = 0; i < bytes.length; i += 4) {
        // Modular subtraction then zigzag encoding. Never subtract
        // floating-point weights, which could round away learned bits.
        const d = ordered(bytes.readInt32LE(i)) - ordered(base.readInt32LE(i));
        diff.writeInt32LE((d << 1) ^ (d >> 31), i);
      }
      // The high bytes often contain a long run of zeros when
      // consecutive references have the same order of magnitude.
      for (let i = 0; i < order.length; i++) sorted.writeInt32LE(diff.readInt32LE(4 * order[i]), 4 * i);
      const simple = packModel(diff);
      const grouped = packModel(sorted, constants.Z_RLE);
      const predictive = packPredictive(base, bytes);
      const deflated = grouped.length + 2 < simple.length ? [key, grouped, 9] : [key, simple];
      const delta = predictive.length + 3 < deflated[1].length ? [key, predictive, 10] : deflated;
      if (JSON.stringify(delta).length < packed[name].length) packed[name] = delta;
    }
    guideGroup(group, key, packed);
  }
  return packed;
}
