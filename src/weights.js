import { inflateSync } from 'three/addons/libs/fflate.module.js';

import { decodePairs } from './digits.js';

function base64(encoded) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded);
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Only unpack the models used in this visit. Keep support for direct
// uncompressed inputs used by the offline evaluation tools.
export function unpackModel(encoded) {
  if (!encoded.startsWith('~') && !encoded.startsWith('!')) return base64(encoded);
  const order = inflateSync((encoded[0] === '~' ? decodePairs : base64)(encoded.slice(1)));
  if (order.length % 4) throw Error('Invalid packed model');
  const bytes = new Uint8Array(order.length);
  const n = bytes.length / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) bytes[i * 4 + j] = order[j * n + i];
  return bytes;
}

// Integer keys for IEEE 754 words. Reverse the magnitude bits below
// zero so nearby values have nearby keys, even across zero. Applying the
// same operation twice returns the *exact* bits, including signed zero.
export function ordered(word) {
  return word ^ ((word >> 31) & 0x7fffffff);
}

// Given a reference, use only its exponent and leading fraction bit
// to visit nearby magnitudes consecutively. Relative changes in small
// weights tend to be larger. Stable counting sort makes the same order
// available at both ends without storing or transmitting a permutation.
export function magnitudeOrder(bytes) {
  if (bytes.length % 4) throw Error('Invalid weight reference');
  const n = bytes.length / 4;
  const offsets = new Uint32Array(513);
  const order = new Uint32Array(n);
  const bucket = (i) => ((bytes[4 * i + 3] & 127) << 2) | (bytes[4 * i + 2] >> 6);
  for (let i = 0; i < n; i++) offsets[bucket(i) + 1]++;
  for (let i = 1; i < offsets.length; i++) offsets[i] += offsets[i - 1];
  for (let i = 0; i < n; i++) order[offsets[bucket(i)]++] = i;
  return order;
}

// Predict only the sign, exponent and first six fraction bits of a
// weight. The remaining seventeen bits are always carried verbatim.
// The signed ordering above lets us use one monotone table even around
// zero. Give each prefix at least one slot so *any* word can be encoded.
const total = 1 << 22,
  size = 1 << 15,
  floor = 1 << 23;
let limits;
export function boundary(k, center, scale) {
  if (!limits) {
    limits = new Float32Array(size + 1);
    const bits = new Int32Array(limits.buffer);
    for (let j = 0; j < size; j++) {
      bits[j] = ordered((j ^ 16384) << 17);
      if (!Number.isFinite(limits[j])) limits[j] = j < 16384 ? -Infinity : Infinity;
    }
    limits[size] = Infinity;
  }
  const d = (limits[k] - center) / scale;
  const t = Math.abs(d);
  // Approximate a heavy-tailed CDF. Both ends use exactly the same
  // arithmetic. Avoid platform-dependent transcendental functions.
  const tail = 1 / (2 + t * (1.52 + t * (1.31 + t * 0.52)));
  return k + Math.floor((total - size) * (d > 0 ? 1 - tail : tail));
}

// Byte-normalized range asymmetric numeral system (rANS). Reverse the
// encoder's stack, first a predicted prefix, then an unmodelled suffix.
// The two scales describe the latent table and the dense layers.
function reconstruct(base, payload) {
  const src = decodePairs(payload);
  if (src.length < 16) throw Error('Truncated weight stream');
  const view = new DataView(src.buffer, src.byteOffset, src.length);
  const ref = new DataView(base.buffer, base.byteOffset, base.byteLength);
  const data = new DataView(new ArrayBuffer(base.length));
  const pivot = view.getUint32(0, true),
    latent = view.getFloat32(4, true),
    dense = view.getFloat32(8, true);
  let state = view.getUint32(12, true),
    pos = src.length;
  if (
    pivot > base.length ||
    pivot % 4 ||
    !(latent > 0 && dense > 0) ||
    !Number.isFinite(latent + dense) ||
    state < floor ||
    state >= floor * 256
  )
    throw Error('Invalid weight stream');
  const read = () => {
    while (state < floor) {
      if (pos <= 16) throw Error('Truncated weight stream');
      state = 256 * state + src[--pos];
    }
  };
  for (let i = 0; i < base.length; i += 4) {
    const v = ref.getFloat32(i, true);
    const center = Number.isFinite(v) ? v : 0;
    const scale = i < pivot ? latent : dense;
    const slot = state & (total - 1);
    let low = 0,
      high = size,
      left = 0,
      right = total;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      const f = boundary(mid, center, scale);
      if (f <= slot) {
        low = mid;
        left = f;
      } else {
        high = mid;
        right = f;
      }
    }
    state = (state >>> 22) * (right - left) + slot - left;
    read();
    const suffix = state & 131071;
    state >>>= 17;
    read();
    data.setInt32(i, ordered(((low ^ 16384) << 17) | suffix), true);
  }
  if (pos !== 16 || state !== floor) throw Error('Invalid weight stream end');
  return new Uint8Array(data.buffer);
}

// A delta has one standalone reference from the same size class. No
// reference chains, and no need to load every model on the first frame.
export function groupDecoder(table) {
  const anchors = new Map();
  return (name) => {
    const entry = table[name];
    if (typeof entry === 'string') return unpackModel(entry);
    const [key, payload, mode] = entry;
    if (typeof table[key] !== 'string') throw Error('Invalid weight reference');
    if (!(entry.length === 2 || (entry.length === 3 && (mode === 9 || mode === 10))))
      throw Error('Invalid weight ordering');
    if (!anchors.has(key)) anchors.set(key, { base: unpackModel(table[key]) });
    const anchor = anchors.get(key);
    const { base } = anchor;
    if (mode === 10) return reconstruct(base, payload);
    const bytes = unpackModel(payload);
    if (base.length !== bytes.length || bytes.length % 4) throw Error('Invalid weight delta');
    const ref = new DataView(base.buffer, base.byteOffset, base.length);
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const order = mode === 9 ? (anchor.order ??= magnitudeOrder(base)) : null;
    const result = order ? new DataView(new ArrayBuffer(bytes.length)) : data;
    for (let i = 0; i < bytes.length; i += 4) {
      const at = order ? 4 * order[i / 4] : i;
      const code = data.getInt32(i, true);
      const delta = (code >>> 1) ^ -(code & 1);
      const value = ordered(ref.getInt32(at, true)) + delta;
      result.setInt32(at, ordered(value), true);
    }
    return new Uint8Array(result.buffer, result.byteOffset, result.byteLength);
  };
}
